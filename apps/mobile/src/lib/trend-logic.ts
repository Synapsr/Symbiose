import type { InsightsResponse, NutrientKey, TargetKind } from '@symbiose/shared';

/** Past this many days, a bar a day says nothing: the charts show a bar a week. */
export const DAILY_BARS_MAX = 31;

/**
 * A daily average a week, over the days that have a value; the weeks count back
 * from the last day. The empty weeks before the first value are left out.
 */
export function weekly(values: readonly (number | null)[]): (number | null)[] {
  const weeks: (number | null)[] = [];
  for (let end = values.length; end > 0; end -= 7) {
    const known = values.slice(Math.max(0, end - 7), end).filter((value) => value !== null);
    weeks.unshift((known.length && known.reduce((sum, value) => sum + value, 0) / known.length) || null);
  }
  const first = weeks.findIndex((value) => value !== null);
  return first > 0 ? weeks.slice(first) : weeks;
}

export interface Comparison {
  way: 'less' | 'same' | 'more';
  /** How much, in the nutrient's unit. */
  by: number;
  /** Towards the goal: worth a warmer colour. The other way is only a fact. */
  good: boolean;
}

/**
 * The period's daily average as it can be compared: over the days that are over
 * (a morning is not a day without sugar), and only when enough of them were
 * logged, the same share the server asks of the period before.
 */
export function finishedAverage({ days, to }: Pick<InsightsResponse, 'days' | 'to'>, nutrient: NutrientKey): number | null {
  const over = days.filter((day) => day.logged && day.date !== to);
  if (over.length < Math.max(3, days.length / 3)) return null;
  return over.reduce((sum, day) => sum + day.totals[nutrient], 0) / over.length;
}

/** An average against the one before. Under 5 %, or a gram, it is the same. */
export function compared(average: number, before: number, kind: TargetKind): Comparison {
  const by = Math.abs(average - before);
  if (by < Math.max(1, before * 0.05)) return { way: 'same', by, good: false };
  const way = average < before ? 'less' : 'more';
  return { way, by, good: (kind === 'max' && way === 'less') || (kind === 'min' && way === 'more') };
}
