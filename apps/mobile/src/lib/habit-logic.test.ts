import type { FoodSuggestion, MealHabit, MealType } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { foodsFor, habitsFor, mealDue, narrowed, usualMeal } from './habit-logic';

const habit = (title: string, mealType: MealType, share: number, limitShare = 0.1) =>
  ({ meal: { title, mealType, insight: { flags: [{ nutrient: 'addedSugar', kind: 'max', share: limitShare }] } }, days: 5, share }) as unknown as MealHabit;

describe('mealDue', () => {
  it('is the main meal of the hour, until it is logged', () => {
    expect(mealDue(8, [])).toBe('breakfast');
    expect(mealDue(8, [{ mealType: 'breakfast' }])).toBeNull();
    expect(mealDue(12, [{ mealType: 'breakfast' }])).toBe('lunch');
  });

  it('never calls for a snack', () => {
    expect(mealDue(16, [])).toBeNull();
    expect(mealDue(1, [])).toBeNull();
  });
});

describe('usualMeal', () => {
  it('offers the strongest habit of the moment', () => {
    expect(usualMeal([habit('Pizza', 'dinner', 0.5), habit('Skyr', 'breakfast', 0.7)], 'breakfast')?.title).toBe('Skyr');
  });

  it('keeps quiet about a weak habit, or one that takes half of a limit', () => {
    expect(usualMeal([habit('Pizza', 'lunch', 0.2)], 'lunch')).toBeNull();
    expect(usualMeal([habit('Viennoiseries', 'breakfast', 0.8, 0.6)], 'breakfast')).toBeNull();
    expect(usualMeal(undefined, 'breakfast')).toBeNull();
    expect(usualMeal([habit('Skyr', 'breakfast', 0.7)], null)).toBeNull();
  });
});

describe('foodsFor', () => {
  it('puts the foods of the moment first', () => {
    const food = (key: string, count: number, byMeal?: FoodSuggestion['byMeal']) => ({ key, count, byMeal }) as FoodSuggestion;
    const list = [food('riz', 20, { lunch: 20 }), food('cafe', 9, { breakfast: 9 }), food('skyr', 12, { breakfast: 12 })];
    expect(foodsFor(list, 'breakfast').map((f) => f.key)).toEqual(['skyr', 'cafe', 'riz']);
    // An older server doesn't say when: the most frequent first.
    expect(foodsFor([food('a', 1), food('b', 3)], 'lunch').map((f) => f.key)).toEqual(['b', 'a']);
  });
});

describe('habitsFor', () => {
  it('keeps a few of the moment, weak ones included', () => {
    const habits = [habit('Skyr', 'breakfast', 0.7), habit('Pizza', 'dinner', 0.5), habit('Tartines', 'breakfast', 0.2), habit('Œufs', 'breakfast', 0.1), habit('Porridge', 'breakfast', 0.1)];
    expect(habitsFor(habits, 'breakfast').map((m) => m.title)).toEqual(['Skyr', 'Tartines', 'Œufs']);
    expect(habitsFor(undefined, 'lunch')).toEqual([]);
  });
});

describe('narrowed', () => {
  const names = ['Pâtes carbonara', 'Café au lait', 'Pâte à tartiner', 'Œufs brouillés'];
  const find = (typed: string) => narrowed(names, (name) => name, typed);

  it('finds every word typed, accents or not, in any order', () => {
    expect(find('pat')).toEqual(['Pâtes carbonara', 'Pâte à tartiner']);
    expect(find('Carbo pâtes')).toEqual(['Pâtes carbonara']);
    expect(find('lait, café')).toEqual(['Café au lait']);
    expect(find('  ')).toEqual(names);
    expect(find('oeuf')).toEqual(['Œufs brouillés']);
    expect(find('soupe')).toEqual([]);
  });
});
