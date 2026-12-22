import { addDays, buildRecap, type Recap } from '@symbiose/shared';
import { and, asc, eq, gte, lte } from 'drizzle-orm';

import type { Db } from '../db';
import { cravings, meals } from '../db/schema';
import { computeInsights } from './day';
import { waterBetween } from './hydration';
import { toMeal } from './meals';
import { progressFor } from './progress';
import { workoutsBetween } from './workouts';

/** One of the recaps `progressFor` lists; null when `id` isn't one of them (or not any more: a day was deleted). */
export function recapFor(db: Db, userId: string, id: string, today: string): Recap | null {
  const ref = progressFor(db, userId, today).recaps?.find((r) => r.id === id);
  if (!ref) return null;
  const { from, to } = ref;
  // Today is still going: its meals count, not yet its goals.
  const over = to === today ? addDays(to, -1) : to;
  return buildRecap({
    ref,
    meals: db
      .select()
      .from(meals)
      .where(and(eq(meals.userId, userId), gte(meals.localDate, from), lte(meals.localDate, to)))
      .orderBy(asc(meals.eatenAt))
      .all()
      .map(toMeal),
    // Calories are never a recap's subject, shown in the app or not.
    insights: over >= from ? computeInsights(db, userId, from, over, { hideCalories: true }) : null,
    cravingsResisted: db
      .select({ outcome: cravings.outcome })
      .from(cravings)
      .where(and(eq(cravings.userId, userId), gte(cravings.localDate, from), lte(cravings.localDate, to)))
      .all()
      .filter((c) => c.outcome === 'resisted').length,
    workouts: workoutsBetween(db, userId, from, to),
    waterMl: waterBetween(db, userId, from, to).reduce((sum, drink) => sum + drink.ml, 0),
  });
}
