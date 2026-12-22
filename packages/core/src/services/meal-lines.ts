import { foodKey, mealTotals, type MealLine } from '@symbiose/shared';
import { and, desc, eq, gte, lte } from 'drizzle-orm';

import type { Db } from '../db';
import { meals } from '../db/schema';
import { storedCourses } from './courses';

export interface MealLinesQuery {
  from?: string;
  to?: string;
  /** Words looked for in the meals' titles and foods, whatever their accents and order. */
  q?: string;
  limit: number;
}

/** Meals as light lines, newest first: « Historique », and its search (« gratin », « skyr myrtilles »). */
export function mealLines(db: Db, userId: string, { from, to, q, limit }: MealLinesQuery): MealLine[] {
  const conditions = [eq(meals.userId, userId)];
  if (from) conditions.push(gte(meals.localDate, from));
  if (to) conditions.push(lte(meals.localDate, to));
  const words = foodKey(q ?? '').split(' ').filter(Boolean);
  // Only signs and spaces: nothing to look for.
  if (q !== undefined && !words.length) return [];
  const rows = db
    .select()
    .from(meals)
    .where(and(...conditions))
    .orderBy(desc(meals.localDate), desc(meals.eatenAt))
    // SQLite doesn't fold accents: the words are looked for here, in every meal of the period.
    .limit(words.length ? -1 : limit)
    .all();
  const found = words.length
    ? rows.filter((row) => {
        const text = foodKey([row.title, ...row.items.map((item) => item.name)].join(' '));
        return words.every((word) => text.includes(word));
      })
    : rows;
  return found.slice(0, limit).map((row) => ({
    id: row.id,
    eatenAt: row.eatenAt,
    localDate: row.localDate,
    mealType: row.mealType,
    title: row.title,
    emoji: row.items.find((item) => item.emoji)?.emoji ?? null,
    photoId: row.photoId,
    kcal: mealTotals(row.items).kcal,
    courses: storedCourses(row).length,
  }));
}
