import { mealTypeForHour, type FoodSuggestion, type Meal, type MealHabit, type MealType } from '@symbiose/shared';

/** The meals « Comme d'habitude » is about on Today: a snack is never suggested. */
const MAINS: readonly MealType[] = ['breakfast', 'lunch', 'dinner'];
/** A habit for good: this share of the mornings (lunches, dinners) at least. */
const STRONG = 0.4;

/** The main meal this hour is for, when the day doesn't have it yet; null otherwise. */
export function mealDue(hour: number, logged: readonly Pick<Meal, 'mealType'>[]): MealType | null {
  const type = mealTypeForHour(hour);
  return MAINS.includes(type) && !logged.some((meal) => meal.mealType === type) ? type : null;
}

/**
 * The one usual meal worth offering on Today. Never one that takes half of a
 * daily limit: it can still be logged, the app just doesn't bring it up.
 */
export function usualMeal(habits: readonly MealHabit[] | undefined, type: MealType | null): Meal | null {
  if (!type) return null;
  const habit = habits?.find((h) => h.meal.mealType === type && h.share >= STRONG && !h.meal.insight?.flags.some((f) => f.kind === 'max' && f.share >= 0.5));
  return habit?.meal ?? null;
}

/** Recent foods for a moment of the day: those usually eaten then first, then the most frequent. */
export function foodsFor(items: readonly FoodSuggestion[], type: MealType): FoodSuggestion[] {
  const then = (item: FoodSuggestion) => item.byMeal?.[type] ?? 0;
  return [...items].sort((a, b) => then(b) - then(a) || b.count - a.count);
}

/** The usual meals of a moment, to pick from while writing: a few, the steadiest first. */
export const habitsFor = (habits: readonly MealHabit[] | undefined, type: MealType): Meal[] => (habits ?? []).filter((h) => h.meal.mealType === type).slice(0, 3).map((h) => h.meal);

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae');

/** What is being typed, looked for in the lists below it: every word, in any order, accents or not. */
export function narrowed<T>(list: readonly T[], nameOf: (entry: T) => string, typed: string): T[] {
  const words = plain(typed).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return list.filter((entry) => {
    const name = plain(nameOf(entry));
    return words.every((word) => name.includes(word));
  });
}
