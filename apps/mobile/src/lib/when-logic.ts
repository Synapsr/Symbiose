/**
 * When something happened, for what is written down later: the quick times to
 * choose from, a photo's own time, a meal moved to another moment. Kept free
 * of React Native so it is tested on its own.
 */
import { addDays, localHour, mealTypeForHour, toLocalDate, toLocalDateTime, type Meal, type MealType } from '@symbiose/shared';

import type { TranslationKey } from '@/i18n';

import type { MealDraft } from './meal-draft-logic';

export const QUARTER = 15 * 60_000;
const HOUR = 4 * QUARTER;

export interface TimePreset {
  key: TranslationKey;
  at: Date;
}

/** A moment of a local day (`dayOffset` days from it). */
function onDay(date: string, hour: number, minute = 0, dayOffset = 0): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d + dayOffset, hour, minute);
}

/** "12:40", on this phone's clock. */
export const hhmm = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** Quick times for « ce matin »-style entries: today's that have passed, or the parts of a past day. */
export function timePresets(date: string, now: Date): TimePreset[] {
  if (date !== toLocalDate(now)) {
    return [
      { key: 'journal.time.dayMorning', at: onDay(date, 8) },
      { key: 'journal.time.dayNoon', at: onDay(date, 12, 30) },
      { key: 'journal.time.dayAfternoon', at: onDay(date, 16) },
      { key: 'journal.time.dayEvening', at: onDay(date, 20) },
    ];
  }
  const presets: TimePreset[] = [
    { key: 'journal.time.now', at: now },
    { key: 'journal.time.hourAgo', at: new Date(now.getTime() - HOUR) },
    { key: 'journal.time.morning', at: onDay(date, 8) },
    { key: 'journal.time.noon', at: onDay(date, 12, 30) },
    { key: 'journal.time.afternoon', at: onDay(date, 16) },
    { key: 'journal.time.yesterdayEvening', at: onDay(date, 21, 0, -1) },
  ];
  return presets.filter((p) => p.at <= now);
}

/** The preset a moment stands on, to the minute. */
export const isPreset = (preset: TimePreset, when: Date) => Math.abs(preset.at.getTime() - when.getTime()) < 60_000;

/**
 * Which part of a past day a meal logged now most likely belongs to: the
 * first main meal that day still misses, else its afternoon (a snack
 * forgotten): an empty day fills in from its breakfast on. An index in `timePresets`.
 */
export function missingMoment(logged: readonly MealType[]): number {
  const mains: [MealType, number][] = [
    ['breakfast', 0],
    ['lunch', 1],
    ['dinner', 3],
  ];
  return mains.find(([type]) => !logged.includes(type))?.[1] ?? 2;
}

// ---------------------------------------------------------------- A photo's own time

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
/** A photo older than this says little about the meal being logged. */
const PHOTO_DAYS = 2;

/**
 * When a photo from the gallery was taken, if that is when the meal was
 * eaten: on the past day being filled in, or in the last two days when
 * logging on today. Null otherwise: no date, a date ahead of the clock, an
 * old picture, or one just taken.
 */
export function photoMoment(exif: Record<string, unknown> | null | undefined, date: string, now: Date): Date | null {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTimeDigitized;
  const m = typeof raw === 'string' ? EXIF_DATE.exec(raw) : null;
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((part) => Number(part ?? 0)) as [number, number, number, number, number, number];
  const taken = new Date(y, mo - 1, d, h, mi, s);
  if (Number.isNaN(taken.getTime()) || now.getTime() - taken.getTime() < QUARTER / 3) return null;
  const day = toLocalDate(taken);
  const today = toLocalDate(now);
  return (date === today ? day >= addDays(today, -PHOTO_DAYS) : day === date) ? taken : null;
}

// ---------------------------------------------------------------- Moving a meal

/** A meal's time as the clock said it where it was eaten, whatever the phone's time zone now. */
export function wallTime(eatenAt: string): Date {
  return onDay(eatenAt.slice(0, 10), Number(eatenAt.slice(11, 13)), Number(eatenAt.slice(14, 16)));
}

/** The same time on another day, never ahead of now. */
export function sameTimeOn(date: string, when: Date, now: Date): Date {
  const moved = onDay(date, when.getHours(), when.getMinutes());
  return moved > now ? now : moved;
}

/**
 * What changes when a meal moves to another moment. From lunchtime to the
 * evening it becomes a dinner, unless its type had been chosen against the
 * clock; a quarter of an hour never changes it.
 */
export function movedTo(meal: Pick<Meal, 'eatenAt' | 'mealType'>, when: Date): MealDraft {
  const eatenAt = toLocalDateTime(when);
  const byClock = meal.mealType === mealTypeForHour(localHour(meal.eatenAt));
  const minuteOfDay = (at: Date) => at.getHours() * 60 + at.getMinutes();
  const jumped = Math.abs(minuteOfDay(when) - minuteOfDay(wallTime(meal.eatenAt))) >= 60;
  return { eatenAt, localDate: toLocalDate(when), ...(byClock && jumped ? { mealType: mealTypeForHour(when.getHours()) } : null) };
}
