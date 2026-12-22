import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AuthResponse, Meal, Nutrients, Profile } from '@symbiose/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createMockAi } from '@symbiose/core/ai/mock';
import type { Ai, MealAnalysis, MealAnalysisInput } from '@symbiose/core/ai/types';
import { createApp } from './app';
import { openDb } from './db';
import type { Config } from './env';
import { PhotoStore } from './services/photos';

/** The sentence about a meal cites its numbers: once they change it is hidden, then written again. */

const dir = mkdtempSync(join(tmpdir(), 'symbiose-words-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const cake: Nutrients = { kcal: 400, protein: 5, carbs: 50, sugar: 30, addedSugar: 25, fat: 20, satFat: 8, fiber: 2, sodium: 200 };
const inputs: MealAnalysisInput[] = [];
let wait: Promise<void> | null = null;
let failing = false;

const ai: Ai = {
  ...createMockAi(),
  async analyzeMeal(input): Promise<MealAnalysis> {
    inputs.push(input);
    await wait;
    if (failing) throw new Error('unreachable');
    const words = { isFood: true, title: 'Gâteau', mealType: 'snack' as const, verdict: 'ok' as const, tips: [], clarification: null };
    if (input.assessOnly) return { ...words, title: 'Autre nom', items: [], headline: `≈${input.meal!.courses[0]!.nutrients.addedSugar} g de sucres ajoutés.` };
    return { ...words, items: [{ name: 'Gâteau', emoji: '🍰', portion: '1 part', grams: 100, confidence: 0.8, per100g: cake }], headline: '≈25 g de sucres ajoutés.', tips: ['Une part plus petite.'] };
  },
};

const config: Config = { port: 0, dataDir: dir, publicUrl: null, jwtSecret: 'test-secret', allowSignup: true, anthropicApiKey: null, anthropicWorkspaceId: null, aiModel: 'fake', aiMock: false, corsOrigins: ['*'] };
const db = openDb(':memory:');
const app = createApp({ db, ai, photos: new PhotoStore(db, dir), config, fetch: (async () => new Response('{}', { status: 404 })) as typeof fetch });
const profile: Profile = { name: 'Lou', sex: 'female', birthYear: 1995, heightCm: 170, weightKg: 65, activityLevel: 'light', locale: 'fr', timezone: 'Europe/Paris' };

describe('the words about a meal', () => {
  let token = '';
  let meal: Meal;
  const send = async (method: string, path: string, body?: string) => app.request(path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body });
  const request = async <T = Meal,>(method: string, path: string, body?: unknown) => {
    const res = await send(method, path, body === undefined ? undefined : JSON.stringify(body));
    return { status: res.status, body: (await res.json()) as T };
  };
  const portion = (grams: number) => request('PATCH', `/api/meals/${meal.id}`, { items: [{ ...meal.items[0]!, grams }] });
  const assess = () => request('POST', `/api/meals/${meal.id}/assess`);

  beforeAll(async () => {
    const res = await app.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'words@example.com', password: 'password123' }) });
    token = ((await res.json()) as AuthResponse).token;
    await request('PUT', '/api/me/profile', profile);
  });

  beforeEach(async () => {
    wait = null;
    failing = false;
    meal = (await request('POST', '/api/meals', { eatenAt: '2026-10-31T16:00:00+01:00', localDate: '2026-10-31', text: 'du gâteau' })).body;
    inputs.length = 0;
  });

  it('are outdated by another portion, then written again without the photo', async () => {
    const half = (await portion(50)).body;
    expect(half.insight?.outdated).toBe(true);
    const judged = await assess();
    expect(judged.status).toBe(200);
    expect(judged.body.insight).toMatchObject({ headline: '≈13 g de sucres ajoutés.', tips: [] });
    expect(judged.body.insight?.outdated).toBeUndefined();
    // Only the words change: not the name they may have given it.
    expect(judged.body.title).toBe('Gâteau');
    expect(judged.body.totals).toEqual(half.totals);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ assessOnly: true, photos: [] });
  });

  it('hold when the change is too small to notice, and nothing is asked', async () => {
    expect((await portion(103)).body.insight).toMatchObject({ headline: '≈25 g de sucres ajoutés.' });
    expect((await assess()).body.insight?.headline).toBe('≈25 g de sucres ajoutés.');
    expect((await request('PATCH', `/api/meals/${meal.id}`, { favorite: true })).body.insight?.outdated).toBeUndefined();
    expect(inputs).toHaveLength(0);
  });

  it('are not written for a meal that changed again meanwhile, nor lost when the AI is away', async () => {
    await portion(50);
    let go = () => {};
    wait = new Promise((resolve) => (go = resolve));
    const asked = assess();
    await expect.poll(() => inputs.length).toBe(1);
    await portion(200);
    go();
    expect((await asked).body).toMatchObject({ items: [{ grams: 200 }], insight: { outdated: true } });

    wait = null;
    failing = true;
    expect((await assess()).body.insight?.outdated).toBe(true);
    failing = false;
    expect((await assess()).body.insight?.headline).toBe('≈50 g de sucres ajoutés.');
  });

  it('a correction sent twice at once is applied once', async () => {
    let go = () => {};
    wait = new Promise((resolve) => (go = resolve));
    const twice = [request('POST', `/api/meals/${meal.id}/refine`, { correction: 'sans glaçage' }), request('POST', `/api/meals/${meal.id}/refine`, { correction: 'sans glaçage' })];
    await expect.poll(() => inputs.length).toBe(1);
    go();
    const [first, second] = await Promise.all(twice);
    expect(first!.status).toBe(200);
    expect(second!.body).toEqual(first!.body);
    expect(inputs).toHaveLength(1);
    // Later, it is a new correction.
    await request('POST', `/api/meals/${meal.id}/refine`, { correction: 'sans glaçage' });
    expect(inputs).toHaveLength(2);
  });

  it('a body cut on the way up is a bad request, not a server error', async () => {
    const res = await send('POST', '/api/meals', '{"eatenAt":"2026-10-31T16:00:00+01:00","photoBa');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'bad_request' } });
  });
});
