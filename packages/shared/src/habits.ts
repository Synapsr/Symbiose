import { addDays } from './dates';
import { foodKey } from './meals';
import type { FoodItem, Meal, MealHabit, MealType } from './schemas';

/**
 * « Comme d'habitude »: the meals that keep coming back at the same moment of
 * the day, found by their foods (the AI rarely gives a bowl of skyr the same
 * title twice). Deterministic, no AI.
 */
export const HABIT = {
  /** Looked for over the last six weeks… */
  days: 42,
  /** …on at least this many different days… */
  minDays: 3,
  /** …and still alive: eaten in the last two weeks. */
  freshDays: 14,
  /** Two meals are the same when this share of their foods is. */
  alike: 0.65,
  /** At most this many for each moment of the day. */
  perMeal: 3,
} as const;

/** "Skyr nature" and "Skyr" are one food; "Café" and "Café au lait" are two. */
function sameFood(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = [a.split(' '), b.split(' ')].sort((x, y) => x.length - y.length) as [string[], string[]];
  return short.length / long.length >= 0.5 && short.every((word) => long.includes(word));
}

const foodsOf = (meal: { items: Pick<FoodItem, 'name'>[] }) => [...new Set(meal.items.map((item) => foodKey(item.name)).filter(Boolean))];

/** How much two meals share, from 0 to 1 (Dice's coefficient on their foods). */
export function mealLikeness(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const left = [...b];
  let shared = 0;
  for (const food of a) {
    const at = left.findIndex((other) => sameFood(food, other));
    if (at === -1) continue;
    left.splice(at, 1);
    shared++;
  }
  return (2 * shared) / (a.length + b.length);
}

export interface AlikeMeals {
  /** The first one met: the latest, when the meals come newest first. */
  meal: Meal;
  foods: string[];
  days: Set<string>;
  /** The first photo met among them. */
  photoId: string | null;
}

/** Meals of the same moment of the day made of the same foods, together. Pass them newest first: each group is then named after its latest. */
export function alikeMeals(meals: readonly Meal[]): AlikeMeals[] {
  const groups: AlikeMeals[] = [];
  for (const meal of meals) {
    const foods = foodsOf(meal);
    const group = groups.find((g) => g.meal.mealType === meal.mealType && mealLikeness(g.foods, foods) >= HABIT.alike);
    if (group) {
      group.days.add(meal.localDate);
      group.photoId ??= meal.photoId;
    } else groups.push({ meal, foods, days: new Set([meal.localDate]), photoId: meal.photoId });
  }
  return groups;
}

/** The habits as of `today`, the most frequent first; each with its latest meal, ready to be logged again. */
export function mealHabits(meals: readonly Meal[], today: string): MealHabit[] {
  const since = addDays(today, -HABIT.days);
  const recent = meals.filter((m) => m.items.length && m.localDate >= since && m.localDate <= today).sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt));
  const daysWith: Partial<Record<MealType, Set<string>>> = {};
  for (const meal of recent) (daysWith[meal.mealType] ??= new Set()).add(meal.localDate);
  const groups = alikeMeals(recent);
  const fresh = addDays(today, -HABIT.freshDays);
  const taken: Partial<Record<MealType, number>> = {};
  return groups
    .filter((g) => g.days.size >= HABIT.minDays && g.meal.localDate >= fresh)
    .sort((a, b) => b.days.size - a.days.size || Date.parse(b.meal.eatenAt) - Date.parse(a.meal.eatenAt))
    .filter(({ meal }) => (taken[meal.mealType] = (taken[meal.mealType] ?? 0) + 1) <= HABIT.perMeal)
    .map(({ meal, days }) => ({ meal, days: days.size, share: Math.round((days.size / daysWith[meal.mealType]!.size) * 100) / 100 }));
}
