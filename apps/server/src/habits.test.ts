import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { mealTypeForHour, type AuthResponse, type DaySummary, type FoodItemInput, type GoalPlan, type InsightsResponse, type LibraryResponse, type Meal, type MealLine, type Profile } from '@symbiose/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDisabledAi } from '@symbiose/core/ai/claude';
import { createApp } from './app';
import { openDb } from './db';
import type { Config } from './env';
import { PhotoStore } from './services/photos';

/** What weeks of meals make possible: « Comme d'habitude », the week's marks, a period against the one before, the meals of « Historique ». */

const dir = mkdtempSync(join(tmpdir(), 'symbiose-habits-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const config: Config = { port: 0, dataDir: dir, publicUrl: null, jwtSecret: 'test-secret', allowSignup: true, anthropicApiKey: null, anthropicWorkspaceId: null, aiModel: 'fake', aiMock: false, corsOrigins: ['*'] };
const db = openDb(':memory:');
const app = createApp({ db, ai: createDisabledAi(), photos: new PhotoStore(db, dir), config });

const profile: Profile = { name: 'Lou', sex: 'female', birthYear: 1995, heightCm: 170, weightKg: 62, activityLevel: 'light', locale: 'fr', timezone: 'Europe/Paris' };
const plan: GoalPlan = {
  intentions: 'Moins de sucre',
  title: 'Moins de sucre',
  summary: '',
  tags: ['reduce_sugar'],
  calorieMode: 'maintain',
  caloriePercent: 0,
  proteinPerKg: 1.2,
  fatPercent: 30,
  rules: [{ nutrient: 'addedSugar', kind: 'max', value: 25, reason: 'OMS' }],
  focus: ['addedSugar'],
  habits: [],
  coachTone: 'gentle',
  adjustForActivity: false,
  overrides: {},
  activity: null,
};

let token = '';
async function request<T>(method: string, path: string, body?: unknown, as = token) {
  const res = await app.request(path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${as}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}
const register = async (email: string) =>
  ((await (await app.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'password123' }) })).json()) as AuthResponse).token;

/** 100 g of a food with this much added sugar. */
const food = (name: string, addedSugar: number, emoji = ''): FoodItemInput => ({ id: name, name, emoji, portion: '', grams: 100, per100g: { kcal: 200, protein: 10, carbs: 30, sugar: addedSugar, addedSugar, fat: 4, satFat: 1, fiber: 2, sodium: 50 }, source: 'library', confidence: 1, brand: null, barcode: null });
const eat = async (date: string, time: string, title: string, items: FoodItemInput[]) =>
  (await request<Meal>('POST', '/api/meals', { eatenAt: `${date}T${time}:00+01:00`, localDate: date, mealType: mealTypeForHour(Number(time.slice(0, 2))), title, items })).body;

const today = '2026-12-23'; // a Wednesday

beforeAll(async () => {
  token = await register('lou@test.local');
  await request('PUT', '/api/me/profile', profile);
  await request('PUT', '/api/goals', { plan });
  await eat('2026-12-15', '08:00', 'Skyr et granola', [food('Skyr nature', 0, '🥣'), food('Granola', 12)]);
  await eat('2026-12-16', '12:30', 'Crêpes', [food('Crêpes au sucre', 38)]);
  await eat('2026-12-17', '08:00', 'Bol de skyr', [food('Skyr', 0, '🥣'), food('Granola', 12)]);
  await eat('2026-12-21', '08:10', 'Skyr du lundi', [food('Skyr nature', 0, '🥣'), food('Granola', 12)]);
  await eat('2026-12-22', '20:00', 'Gâteau d’anniversaire', [food('Gâteau au chocolat', 40)]);
});

describe('« Comme d’habitude »', () => {
  it('offers the breakfast that keeps coming back, and counts each food by meal', async () => {
    const { habits, recentItems } = (await request<LibraryResponse>('GET', `/api/foods/library?today=${today}`)).body;
    expect(habits).toHaveLength(1);
    expect(habits![0]).toMatchObject({ days: 3, meal: { title: 'Skyr du lundi', mealType: 'breakfast' } });
    expect(recentItems.find((r) => r.key === 'granola')).toMatchObject({ count: 3, byMeal: { breakfast: 3 } });
  });
});

describe('the week around a day', () => {
  it('marks the days logged, and those that kept the goal', async () => {
    const { week } = (await request<DaySummary>('GET', `/api/days/${today}`)).body;
    expect(week).toEqual({
      nutrient: 'addedSugar',
      days: [
        { date: '2026-12-21', kept: true },
        { date: '2026-12-22', kept: false },
      ],
    });
  });
});

describe('a period against the one before', () => {
  it('gives the goal’s average over the same number of days', async () => {
    const { previous, averages } = (await request<InsightsResponse>('GET', '/api/insights?days=7&to=2026-12-23')).body;
    expect(averages.addedSugar).toBe(21.3);
    // 10 to 16 December: two days logged, too few to compare.
    expect(previous).toBeNull();
    const later = (await request<InsightsResponse>('GET', '/api/insights?days=7&to=2026-12-27')).body;
    expect(later.previous).toEqual({ from: '2026-12-14', to: '2026-12-20', loggedDays: 3, average: 20.7 });
  });
});

describe('the meals of « Historique »', () => {
  const lines = async (query: string, as?: string) => request<MealLine[]>('GET', `/api/meals/history?${query}`, undefined, as);

  it('lists the meals between two days, newest first', async () => {
    const { body } = await lines('from=2026-12-16&to=2026-12-21');
    expect(body.map((m) => m.title)).toEqual(['Skyr du lundi', 'Bol de skyr', 'Crêpes']);
    expect(body[0]).toMatchObject({ localDate: '2026-12-21', mealType: 'breakfast', emoji: '🥣', kcal: 400, courses: 1 });
  });

  it('finds words in titles and foods, whatever their accents and order', async () => {
    expect((await lines('q=gateau')).body.map((m) => m.title)).toEqual(['Gâteau d’anniversaire']);
    expect((await lines(`q=${encodeURIComponent('Granola bol')}`)).body.map((m) => m.title)).toEqual(['Bol de skyr']);
    expect((await lines('q=granola&limit=2')).body).toHaveLength(2);
    expect((await lines('q=raclette')).body).toEqual([]);
    expect((await lines(`q=${encodeURIComponent('%')}`)).body).toEqual([]);
  });

  it('only shows a person their own meals', async () => {
    const other = await register('sam@test.local');
    expect((await lines('q=skyr', other)).body).toEqual([]);
  });
});
