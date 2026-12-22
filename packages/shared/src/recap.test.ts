import { describe, expect, it } from 'vitest';

import { addDays, dateRange } from './dates';
import { zeroNutrients, type NutrientKey } from './nutrients';
import { progressSummary } from './progress';
import { buildRecap, recapRefs, type RecapInput } from './recap';
import type { FoodItem, Meal, MealType } from './schemas';

const start = '2026-11-01';
const day = (n: number) => addDays(start, n - 1);
const run = (n: number) => dateRange(start, day(n));
const refs = (loggedDays: string[], today: string, resisted: string[] = []) => progressSummary({ loggedDays, resisted, cravingsLogged: resisted.length > 0, today }).recaps!;

describe('recapRefs', () => {
  it('waits for enough days to tell something', () => {
    expect(refs(run(6), day(6))).toEqual([]);
    expect(refs(run(7), day(7)).map((r) => r.id)).toEqual(['streak.7']);
  });

  it('comes with each milestone, and every 15 days logged unless a milestone just told them', () => {
    const list = refs(run(50), day(50));
    expect(list.map((r) => r.id)).toEqual(['days.50', 'every.45', 'streak.30', 'streak.14', 'days.10', 'streak.7']);
    expect(list.find((r) => r.id === 'every.45')).toEqual({ id: 'every.45', kind: 'every', value: 45, from: day(31), to: day(45), days: 15 });
    expect(list[0]).toMatchObject({ from: day(1), to: day(50), days: 50 });
  });

  it('counts days logged, not days gone by, and a streak looks back at its own run', () => {
    // Ten days, a long pause, then a week in a row.
    const days = [...run(10), ...dateRange(day(40), day(46))];
    const list = refs(days, day(46));
    expect(list.find((r) => r.id === 'every.15')).toMatchObject({ from: day(1), to: day(44) });
    expect(list.find((r) => r.id === 'streak.7')).toMatchObject({ from: day(1), to: day(7) });
    const later = refs([...run(3), ...dateRange(day(20), day(33))], day(33)).find((r) => r.id === 'streak.14');
    expect(later).toMatchObject({ from: day(20), to: day(33), days: 14 });
  });

  it('takes a craving resisted on a day without a meal', () => {
    const list = recapRefs(run(8), [{ id: 'cravings.5', family: 'cravings', value: 5, reachedAt: day(9) }]);
    expect(list).toEqual([{ id: 'cravings.5', kind: 'cravings', value: 5, from: day(1), to: day(9), days: 8 }]);
    expect(recapRefs([], [{ id: 'cravings.5', family: 'cravings', value: 5, reachedAt: day(9) }])).toEqual([]);
  });
});

const food = (name: string, grams = 100, kcal = 100) =>
  ({ id: name, name, emoji: name.slice(0, 1), portion: '', grams, per100g: { ...zeroNutrients(), kcal }, source: 'ai', confidence: 1, brand: null, barcode: null }) as FoodItem;
const meal = (localDate: string, time: string, mealType: MealType, title: string, foods: (string | FoodItem)[], photoId: string | null = null) =>
  ({ id: `${localDate}-${time}`, localDate, eatenAt: `${localDate}T${time}:00+01:00`, mealType, title, items: foods.map((f) => (typeof f === 'string' ? food(f) : f)), photoId }) as unknown as Meal;

const input = (patch: Partial<RecapInput>): RecapInput => ({
  ref: { id: 'every.15', kind: 'every', value: 15, from: day(1), to: day(15), days: 15 },
  meals: [],
  insights: null,
  cravingsResisted: 0,
  workouts: [],
  waterMl: 0,
  ...patch,
});

/** The headline goal's amounts, day after day, as Trends reads them. */
const insights = (nutrient: NutrientKey, kind: 'max' | 'min' | 'target', amounts: number[], ok: number, previous: number | null = null): RecapInput['insights'] => ({
  hero: nutrient,
  days: amounts.map((amount, i) => ({ date: day(i + 1), logged: true, totals: { ...zeroNutrients(), [nutrient]: amount }, kcalTarget: 2000, activeKcal: null, weightKg: null })),
  adherence: [{ nutrient, kind, target: 25, daysOk: ok, daysLogged: amounts.length }],
  previous: previous === null ? null : { from: day(-14), to: day(0), loggedDays: 12, average: previous },
});

describe('buildRecap', () => {
  it('says nothing rather than something empty', () => {
    expect(buildRecap(input({}))).toMatchObject({ meals: 0, foods: 0, topFoods: [], dish: null, rhythm: null, strength: null, shift: null, activity: null, waterMl: null, photos: [] });
  });

  it('ranks the foods by the meals they were in, without oil nor water', () => {
    const recap = buildRecap(
      input({
        meals: [1, 2, 3, 4].flatMap((n) => [
          meal(day(n), '08:00', 'breakfast', 'Skyr', ['Skyr', ...(n > 1 ? ['Granola'] : [])]),
          meal(day(n), '12:30', 'lunch', 'Salade', [food('Huile d’olive', 10, 900), food('Eau', 300, 0), n % 2 ? 'skyr' : `Plat ${n}`]),
        ]),
      }),
    );
    expect(recap.topFoods.map((f) => [f.name, f.count])).toEqual([
      ['Skyr', 6],
      ['Granola', 3],
    ]);
    expect(recap).toMatchObject({ meals: 8, foods: 6 });
  });

  it('names the classic after its latest version, with a photo when one of them has it', () => {
    const recap = buildRecap(
      input({
        meals: [
          meal(day(1), '20:00', 'dinner', 'Curry', ['Riz', 'Poulet', 'Lait de coco'], 'p1'),
          meal(day(5), '20:00', 'dinner', 'Curry coco', ['Riz', 'Poulet', 'Lait de coco']),
          meal(day(9), '20:00', 'dinner', 'Curry du jeudi', ['Riz', 'Poulet', 'Lait de coco']),
          ...[1, 2, 3, 4].map((n) => meal(day(n), '16:00', 'snack', 'Pomme', ['Pomme'])),
        ],
      }),
    );
    expect(recap.dish).toEqual({ title: 'Curry du jeudi', emoji: 'R', photoId: 'p1', days: 3 });
  });

  it('finds the busiest hour and the moment that hardly moves', () => {
    const recap = buildRecap(
      input({
        meals: ['08:05', '08:10', '08:12', '08:15', '07:30'].flatMap((time, i) => [meal(day(i + 1), time, 'breakfast', 'Skyr', ['Skyr']), meal(day(i + 1), `${18 + i}:00`, 'dinner', 'Plat', ['Riz'])]),
      }),
    );
    expect(recap.rhythm).toMatchObject({ peakHour: 8, regular: { mealType: 'breakfast', time: '08:10' } });
    expect(recap.rhythm!.hours[8]).toBe(4);
    // Dinners around midnight are close to each other, not a day apart.
    const late = buildRecap(input({ meals: ['23:50', '23:55', '00:05', '00:10', '00:00'].map((time, i) => meal(day(i + 1), time, 'dinner', 'Pâtes', ['Pâtes'])) }));
    expect(late.rhythm!.regular).toEqual({ mealType: 'dinner', time: '00:00' });
  });

  it('shows a goal kept at least every other day, never calories', () => {
    expect(buildRecap(input({ insights: insights('addedSugar', 'max', Array(12).fill(20), 9) })).strength).toEqual({ nutrient: 'addedSugar', kind: 'max', days: 9, logged: 12 });
    expect(buildRecap(input({ insights: insights('addedSugar', 'max', Array(12).fill(20), 5) })).strength).toBeNull();
    expect(buildRecap(input({ insights: insights('kcal', 'target', Array(12).fill(2000), 12) })).strength).toBeNull();
  });

  it('says a goal moved only the right way, against the days before or its own beginning', () => {
    const shift = (kind: 'max' | 'min' | 'target', amounts: number[], previous: number | null) => buildRecap(input({ insights: insights('addedSugar', kind, amounts, 0, previous) })).shift;
    const steady = Array(15).fill(30);
    expect(shift('max', steady, 45)).toEqual({ nutrient: 'addedSugar', before: 45, after: 30, since: 'previous' });
    expect(shift('max', steady, 20)).toBeNull();
    expect(shift('max', steady, 31)).toBeNull();
    expect(shift('min', steady, 20)).toMatchObject({ before: 20, after: 30 });
    expect(shift('target', steady, 45)).toBeNull();
    expect(shift('max', steady, null)).toBeNull();
    // Long enough, it compares its own first and last thirds.
    expect(shift('max', [...Array(10).fill(60), ...Array(10).fill(50), ...Array(10).fill(40)], null)).toEqual({ nutrient: 'addedSugar', before: 60, after: 40, since: 'start' });
  });

  it('spreads at most nine photos over the period, and sums the rest', () => {
    const meals = Array.from({ length: 30 }, (_, i) => meal(day((i % 15) + 1), i < 15 ? '12:00' : '20:00', i < 15 ? 'lunch' : 'dinner', 'Plat', ['Riz'], `p${(i % 15) * 2 + (i < 15 ? 0 : 1)}`));
    const recap = buildRecap(input({ meals, cravingsResisted: 4, workouts: [{ durationMin: 30 }, { durationMin: 45.4 }], waterMl: 18_250 }));
    expect(recap.photos).toHaveLength(9);
    expect(recap.photos[0]).toBe('p0');
    expect(recap.photos.at(-1)).toBe('p29');
    expect(new Set(recap.photos).size).toBe(9);
    expect(recap).toMatchObject({ cravingsResisted: 4, activity: { sessions: 2, minutes: 75 }, waterMl: 18_250 });
  });

  it('shows a photo once, however many times its meal was logged again', () => {
    const recap = buildRecap(input({ meals: ['p1', 'p2', 'p1', 'p1', 'p3'].map((id, i) => meal(day(i + 1), '12:00', 'lunch', 'Plat', ['Riz'], id)) }));
    expect(recap.photos).toEqual(['p1', 'p2', 'p3']);
  });
});
