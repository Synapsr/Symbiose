import type { FoodItem, UpdateMealInput } from '@symbiose/shared';

/** What was changed on a meal's page and isn't saved yet. */
export type MealDraft = Omit<UpdateMealInput, 'items'> & { items?: FoodItem[] };

/** The draft once `saved` reached the server: a field changed again meanwhile stays. */
export function afterSave(draft: MealDraft, saved: MealDraft): MealDraft {
  return Object.fromEntries(Object.entries(draft).filter(([key, value]) => saved[key as keyof MealDraft] !== value));
}

/**
 * The portion each food's « ½ » and « ×2 » start from: its grams as first seen
 * on the page. A food that came later (a correction, a new course) starts from
 * its own.
 */
export function portionBases(known: Record<string, number>, items: readonly Pick<FoodItem, 'id' | 'grams'>[]): Record<string, number> {
  const fresh = items.filter((item) => !(item.id in known));
  return fresh.length ? { ...known, ...Object.fromEntries(fresh.map((item) => [item.id, item.grams])) } : known;
}
