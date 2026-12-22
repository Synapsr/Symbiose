import { mealCourses, mealPhotos } from './courses';
import { localHour, localTime } from './dates';
import { alikeMeals } from './habits';
import { foodKey } from './meals';
import type { NutrientKey } from './nutrients';
import type { Milestone, MilestoneFamily } from './progress';
import type { InsightsResponse, Meal, MealType, TargetKind, Workout } from './schemas';

/**
 * « Ta rétro »: what a stretch of days was made of, told like a story: the
 * foods that came back, the dish that became a classic, the hours, what went
 * well. One every 15 days logged, and one for each milestone. Computed from
 * what is logged, never stored, no AI.
 *
 * It only ever looks at the bright side: a part with nothing good or too
 * little to say is left out (null), and no part is about calories or weight.
 */

/** A recap every this many days logged… */
export const RECAP_EVERY = 15;
/** …and for a milestone, as soon as it covers this many. */
export const RECAP_MIN_DAYS = 7;

export type RecapKind = MilestoneFamily | 'every';

/** A recap ready to be watched: which days it covers. */
export interface RecapRef {
  /** `kind.value`: a milestone's own id (`days.50`), or `every.45` for the days logged 31 to 45. */
  id: string;
  kind: RecapKind;
  value: number;
  from: string;
  to: string;
  /** Days logged between the two. */
  days: number;
}

export interface Recap extends RecapRef {
  meals: number;
  /** Different foods eaten. */
  foods: number;
  /** The foods that came back the most, at most five; `count` is the number of meals. */
  topFoods: { name: string; emoji: string; count: number }[];
  /** The meal that came back the most, by its foods. */
  dish: { title: string; emoji: string; photoId: string | null; days: number } | null;
  /** Meals by local hour (0..23), the busiest one, and the moment that hardly moves from one day to the next. */
  rhythm: { hours: number[]; peakHour: number; regular: { mealType: MealType; time: string } | null } | null;
  /** The goal kept the most often. */
  strength: { nutrient: NutrientKey; kind: TargetKind; days: number; logged: number } | null;
  /** The headline goal moving the right way: its daily average before and now. */
  shift: { nutrient: NutrientKey; before: number; after: number; since: 'start' | 'previous' } | null;
  cravingsResisted: number;
  activity: { sessions: number; minutes: number } | null;
  waterMl: number | null;
  /** Meal photos spread over the period, at most nine. */
  photos: string[];
}

/** The recaps ready, the most recent first. `days`: the days logged, in order. */
export function recapRefs(days: readonly string[], reached: readonly Milestone[]): RecapRef[] {
  const refs: RecapRef[] = [];
  const at = new Map(days.map((day, i) => [day, i]));
  for (const { id, family, value, reachedAt } of reached) {
    // A craving can be resisted on a day without a meal: the recap then ends on the last day logged before it.
    const last = at.get(reachedAt) ?? days.filter((day) => day <= reachedAt).length - 1;
    // A streak's recap is its own run; the others look back to the very beginning.
    const first = family === 'streak' ? last - value + 1 : 0;
    if (last < 0 || first < 0 || last - first + 1 < RECAP_MIN_DAYS) continue;
    refs.push({ id, kind: family, value, from: days[first]!, to: reachedAt, days: last - first + 1 });
  }
  for (let value = RECAP_EVERY; value <= days.length; value += RECAP_EVERY) {
    const from = days[value - RECAP_EVERY]!;
    const to = days[value - 1]!;
    // A milestone just told the same days (14 days in a row, then the 15th logged): once is enough.
    const told = refs.some((ref) => ref.from <= from && ref.to <= to && (at.get(ref.to) ?? 0) >= value - 3);
    if (!told) refs.push({ id: `every.${value}`, kind: 'every', value, from, to, days: RECAP_EVERY });
  }
  return refs.sort((a, b) => b.to.localeCompare(a.to) || b.days - a.days);
}

export interface RecapInput {
  ref: RecapRef;
  /** The meals from `ref.from` to `ref.to`. */
  meals: readonly Meal[];
  /** The same days as Trends reads them, without the day still going: a limit is only kept once the day is over. Null when none is over. */
  insights: Pick<InsightsResponse, 'days' | 'adherence' | 'hero' | 'previous'> | null;
  cravingsResisted: number;
  workouts: readonly Pick<Workout, 'durationMin'>[];
  waterMl: number;
}

/** A dish is a classic from this many days on. */
const DISH_DAYS = 3;
/** Looked for in the latest meals only: a long recap stays quick on a phone. */
const DISH_MEALS = 400;
const TOP_FOODS = 5;
const PHOTOS = 9;
/** A splash of oil or a pinch of salt is in everything: a favourite weighs at least this much, on average. */
const FAVOURITE_GRAMS = 20;
/** A moment is regular when half of its meals fall within this many minutes of its usual time. */
const REGULAR_MIN = 25;
const REGULAR_MEALS = 5;
/** Under this share of the days, a goal isn't a strength yet. */
const STRENGTH_SHARE = 0.5;
/** Days needed on each side to compare them, and the change worth saying. */
const SHIFT_DAYS = 5;
const SHIFT_MIN = 0.1;

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

export function buildRecap({ ref, meals, insights, cravingsResisted, workouts, waterMl }: RecapInput): Recap {
  const newestFirst = [...meals].sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt));
  const { foods, topFoods } = favourites(newestFirst);
  const minutes = Math.round(workouts.reduce((sum, w) => sum + w.durationMin, 0));
  return {
    ...ref,
    meals: meals.length,
    foods,
    topFoods,
    dish: classic(newestFirst),
    rhythm: rhythmOf(meals),
    strength: insights ? strengthOf(insights) : null,
    shift: insights ? shiftOf(insights) : null,
    cravingsResisted,
    activity: workouts.length ? { sessions: workouts.length, minutes } : null,
    waterMl: waterMl > 0 ? Math.round(waterMl) : null,
    // A meal logged again keeps the photo of the first one: it is in the album once.
    photos: spread([...new Set(newestFirst.flatMap(mealPhotos).reverse())], PHOTOS),
  };
}

function favourites(newestFirst: readonly Meal[]): Pick<Recap, 'foods' | 'topFoods'> {
  const groups = new Map<string, { name: string; emoji: string; meals: Set<string>; grams: number; items: number; kcal: number }>();
  for (const meal of newestFirst) {
    for (const item of meal.items) {
      const key = foodKey(item.name);
      if (!key) continue;
      const group = groups.get(key) ?? { name: item.name, emoji: item.emoji, meals: new Set<string>(), grams: 0, items: 0, kcal: 0 };
      group.meals.add(meal.id);
      group.grams += item.grams;
      group.kcal += item.per100g.kcal;
      group.items++;
      groups.set(key, group);
    }
  }
  const topFoods = [...groups.values()]
    // Neither the drizzle of oil nor the glass of water.
    .filter((g) => g.meals.size >= 2 && g.grams / g.items >= FAVOURITE_GRAMS && g.kcal > 0)
    // As often as each other: the one eaten last, first (the map keeps that order).
    .sort((a, b) => b.meals.size - a.meals.size)
    .slice(0, TOP_FOODS)
    .map((g) => ({ name: g.name, emoji: g.emoji, count: g.meals.size }));
  return { foods: groups.size, topFoods };
}

function classic(newestFirst: readonly Meal[]): Recap['dish'] {
  const groups = alikeMeals(newestFirst.filter((m) => m.items.length).slice(0, DISH_MEALS));
  // A dish made of a single food would only repeat the favourites.
  const best = groups.filter((g) => g.days.size >= DISH_DAYS && g.foods.length > 1).sort((a, b) => b.days.size - a.days.size)[0];
  if (!best) return null;
  return { title: best.meal.title, emoji: best.meal.items.find((i) => i.emoji)?.emoji ?? '', photoId: best.photoId, days: best.days.size };
}

function rhythmOf(meals: readonly Meal[]): Recap['rhythm'] {
  if (!meals.length) return null;
  const hours = Array.from({ length: 24 }, () => 0);
  const minutes = new Map<MealType, number[]>();
  for (const meal of meals) {
    // Each course at its own hour, as in Trends.
    for (const course of mealCourses(meal)) hours[localHour(course.eatenAt)]!++;
    const [h, m] = localTime(meal.eatenAt).split(':').map(Number) as [number, number];
    // After midnight belongs to the evening before.
    minutes.set(meal.mealType, [...(minutes.get(meal.mealType) ?? []), (h < 4 ? h + 24 : h) * 60 + m]);
  }
  const steady = [...minutes.entries()]
    .filter(([type, list]) => type !== 'snack' && list.length >= REGULAR_MEALS)
    .map(([mealType, list]) => {
      const usual = median(list);
      return { mealType, usual, drift: median(list.map((m) => Math.abs(m - usual))) };
    })
    .filter((m) => m.drift <= REGULAR_MIN)
    .sort((a, b) => a.drift - b.drift)[0];
  let regular: NonNullable<Recap['rhythm']>['regular'] = null;
  if (steady) {
    // « Vers 8 h 10 »: to the nearest five minutes.
    const usual = (Math.round(steady.usual / 5) * 5) % (24 * 60);
    regular = { mealType: steady.mealType, time: `${String(Math.floor(usual / 60)).padStart(2, '0')}:${String(usual % 60).padStart(2, '0')}` };
  }
  return { hours, peakHour: hours.indexOf(Math.max(...hours)), regular };
}

function strengthOf({ adherence }: NonNullable<RecapInput['insights']>): Recap['strength'] {
  const best = adherence
    .filter((a) => a.nutrient !== 'kcal' && a.target > 0 && a.daysLogged >= SHIFT_DAYS && a.daysOk / a.daysLogged >= STRENGTH_SHARE)
    .sort((a, b) => b.daysOk / b.daysLogged - a.daysOk / a.daysLogged)[0];
  return best ? { nutrient: best.nutrient, kind: best.kind, days: best.daysOk, logged: best.daysLogged } : null;
}

/**
 * The headline goal, then and now: the first third of the days against the
 * last one when the recap is long enough, else the same number of days just
 * before it. Said only when it moved the right way, and enough to mean it.
 */
function shiftOf({ days, adherence, hero, previous }: NonNullable<RecapInput['insights']>): Recap['shift'] {
  const goal = adherence.find((a) => a.nutrient === hero);
  if (!hero || hero === 'kcal' || !goal || goal.kind === 'target') return null;
  const amounts = days.filter((d) => d.logged).map((d) => d.totals[hero]);
  const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  const third = Math.floor(amounts.length / 3);
  const long = third >= SHIFT_DAYS + 2;
  if (!long && (!previous || amounts.length < SHIFT_DAYS)) return null;
  const before = long ? average(amounts.slice(0, third)) : previous!.average;
  const after = long ? average(amounts.slice(-third)) : average(amounts);
  const better = goal.kind === 'max' ? before - after : after - before;
  if (before <= 0 || better / before < SHIFT_MIN) return null;
  return { nutrient: hero, before: Math.round(before * 10) / 10, after: Math.round(after * 10) / 10, since: long ? 'start' : 'previous' };
}

/** At most `max` of them, evenly spread, the first and the last included. */
function spread<T>(list: readonly T[], max: number): T[] {
  if (list.length <= max) return [...list];
  return Array.from({ length: max }, (_, i) => list[Math.round((i * (list.length - 1)) / (max - 1))]!);
}
