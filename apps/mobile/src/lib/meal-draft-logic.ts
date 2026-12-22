import type { FoodItem, UpdateMealInput } from '@symbiose/shared';

/**
 * What was changed on a meal's page and isn't saved yet. The foods are said one
 * by one, never as a whole list: a course or a correction that lands meanwhile
 * keeps its own.
 */
export type MealDraft = Omit<UpdateMealInput, 'items'> & {
  /** New portions, by food. */
  grams?: Record<string, number>;
  /** Foods taken off. */
  removed?: string[];
};

/** Two sets of changes as one, the later winning. */
export function withChanges(draft: MealDraft, later: MealDraft): MealDraft {
  return {
    ...draft,
    ...later,
    ...(draft.grams && later.grams ? { grams: { ...draft.grams, ...later.grams } } : null),
    ...(draft.removed && later.removed ? { removed: [...draft.removed, ...later.removed] } : null),
  };
}

/** A meal's foods with the changes made here. */
export function draftItems(items: FoodItem[], { grams, removed }: MealDraft): FoodItem[] {
  if (!grams && !removed) return items;
  return items.filter((item) => !removed?.includes(item.id)).map((item) => (grams?.[item.id] === undefined ? item : { ...item, grams: grams[item.id]! }));
}

/** What the server is sent: the changes, over the foods it has now. */
export function toPatch(draft: MealDraft, items: FoodItem[]): UpdateMealInput {
  const { grams, removed, ...rest } = draft;
  return grams || removed ? { ...rest, items: draftItems(items, draft) } : rest;
}

/** The draft once `saved` reached the server: what changed again meanwhile stays. */
export function afterSave({ grams, removed, ...fields }: MealDraft, saved: MealDraft): MealDraft {
  const portions = Object.entries(grams ?? {}).filter(([id, value]) => saved.grams?.[id] !== value);
  const off = (removed ?? []).filter((id) => !saved.removed?.includes(id));
  return {
    ...Object.fromEntries(Object.entries(fields).filter(([key, value]) => saved[key as keyof MealDraft] !== value)),
    ...(portions.length ? { grams: Object.fromEntries(portions) } : null),
    ...(off.length ? { removed: off } : null),
  };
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
