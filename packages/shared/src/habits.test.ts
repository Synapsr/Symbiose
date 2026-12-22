import { describe, expect, it } from 'vitest';

import { mealHabits, mealLikeness } from './habits';
import type { FoodItem, Meal, MealType } from './schemas';

const food = (name: string) => ({ id: name, name, emoji: '', portion: '', grams: 100, per100g: { kcal: 100, protein: 0, carbs: 0, sugar: 0, addedSugar: 0, fat: 0, satFat: 0, fiber: 0, sodium: 0 }, source: 'ai', confidence: 1, brand: null, barcode: null }) as FoodItem;
const meal = (localDate: string, mealType: MealType, title: string, ...foods: string[]) =>
  ({ id: `${localDate}-${title}`, localDate, eatenAt: `${localDate}T08:00:00+01:00`, mealType, title, items: foods.map(food) }) as unknown as Meal;

describe('mealLikeness', () => {
  it('sees one food under two close names, and two under names that only look alike', () => {
    expect(mealLikeness(['skyr nature'], ['skyr'])).toBe(1);
    expect(mealLikeness(['cafe'], ['cafe au lait'])).toBe(0);
    expect(mealLikeness(['pain complet'], ['pain blanc'])).toBe(0);
    expect(mealLikeness([], ['skyr'])).toBe(0);
  });
});

describe('mealHabits', () => {
  const skyr = (date: string, title = 'Skyr et granola') => meal(date, 'breakfast', title, 'Skyr nature', 'Granola', 'Myrtilles');

  it('finds a meal that comes back, whatever its titles, and offers its latest version', () => {
    const habits = mealHabits([skyr('2026-12-18'), meal('2026-12-20', 'breakfast', 'Bol du matin', 'Skyr', 'Granola'), skyr('2026-12-21', 'Skyr du lundi'), meal('2026-12-20', 'lunch', 'Burger', 'Burger')], '2026-12-22');
    expect(habits).toHaveLength(1);
    expect(habits[0]).toMatchObject({ days: 3, share: 1, meal: { title: 'Skyr du lundi' } });
  });

  it('needs three different days, at the same moment of the day', () => {
    expect(mealHabits([skyr('2026-12-21'), skyr('2026-12-21', 'Encore'), skyr('2026-12-20')], '2026-12-22')).toEqual([]);
    expect(mealHabits([skyr('2026-12-21'), skyr('2026-12-20'), { ...skyr('2026-12-19'), mealType: 'snack' }], '2026-12-22')).toEqual([]);
  });

  it('forgets a meal nobody eats any more', () => {
    expect(mealHabits([skyr('2026-12-01'), skyr('2026-12-02'), skyr('2026-12-03')], '2026-12-22')).toEqual([]);
  });

  it('puts the most frequent first, a few for each moment', () => {
    const days = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
    const many = ['Porridge', 'Tartines', 'Oeufs', 'Pancakes'].flatMap((name, i) => days.slice(0, 3 + (i === 1 ? 2 : 0)).map((d) => meal(d, 'breakfast', name, name)));
    const habits = mealHabits(many, '2026-12-22');
    expect(habits).toHaveLength(3);
    expect(habits[0]).toMatchObject({ days: 5, meal: { title: 'Tartines' } });
  });
});
