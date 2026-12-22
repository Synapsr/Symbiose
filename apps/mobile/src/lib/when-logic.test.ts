import { describe, expect, it } from 'vitest';

import { hhmm, missingMoment, movedTo, photoMoment, sameTimeOn, timePresets, wallTime } from './when-logic';

const now = new Date(2026, 11, 22, 14, 30);
const today = '2026-12-22';

describe('timePresets', () => {
  it('offers the moments of today that have passed', () => {
    expect(timePresets(today, now).map((p) => p.key)).toEqual(['journal.time.now', 'journal.time.hourAgo', 'journal.time.morning', 'journal.time.noon', 'journal.time.yesterdayEvening']);
  });

  it('offers the four parts of a past day', () => {
    expect(timePresets('2026-12-20', now).map((p) => hhmm(p.at))).toEqual(['08:00', '12:30', '16:00', '20:00']);
  });
});

describe('missingMoment', () => {
  it('fills a past day in from its first missing meal', () => {
    expect(missingMoment([])).toBe(0);
    expect(missingMoment(['breakfast'])).toBe(1);
    expect(missingMoment(['breakfast', 'snack', 'lunch'])).toBe(3);
    expect(missingMoment(['lunch', 'breakfast', 'dinner'])).toBe(2);
  });
});

describe('photoMoment', () => {
  const taken = (value: string) => ({ DateTimeOriginal: value });

  it('dates a meal from its photo', () => {
    expect(photoMoment(taken('2026:12:22 12:41:07'), today, now)).toEqual(new Date(2026, 11, 22, 12, 41, 7));
    expect(photoMoment(taken('2026:12:21 20:14:00'), today, now)).toEqual(new Date(2026, 11, 21, 20, 14));
  });

  it('leaves a photo just taken, an old one or one without a date to the clock', () => {
    expect(photoMoment(taken('2026:12:22 14:28:00'), today, now)).toBeNull();
    expect(photoMoment(taken('2026:12:01 12:00:00'), today, now)).toBeNull();
    expect(photoMoment(taken('2027:01:01 12:00:00'), today, now)).toBeNull();
    expect(photoMoment(taken('nope'), today, now)).toBeNull();
    expect(photoMoment({}, today, now)).toBeNull();
    expect(photoMoment(null, today, now)).toBeNull();
  });

  it('only keeps the photos of the past day being filled in', () => {
    expect(photoMoment(taken('2026:12:18 20:14:00'), '2026-12-18', now)).toEqual(new Date(2026, 11, 18, 20, 14));
    expect(photoMoment(taken('2026:12:21 20:14:00'), '2026-12-18', now)).toBeNull();
  });
});

describe('moving a meal', () => {
  const lunch = { eatenAt: '2026-12-22T12:40:00+01:00', mealType: 'lunch' as const };

  it('reads the time where it was eaten', () => {
    expect(hhmm(wallTime('2026-12-22T12:40:00-08:00'))).toBe('12:40');
  });

  it('follows the clock from lunch to dinner', () => {
    expect(movedTo(lunch, new Date(2026, 11, 21, 20, 0))).toMatchObject({ localDate: '2026-12-21', mealType: 'dinner' });
  });

  it('keeps its type for a nudge, another day, or a type chosen against the clock', () => {
    expect(movedTo({ ...lunch, eatenAt: '2026-12-22T14:50:00+01:00' }, new Date(2026, 11, 22, 15, 5))).not.toHaveProperty('mealType');
    expect(movedTo(lunch, new Date(2026, 11, 21, 12, 40))).not.toHaveProperty('mealType');
    expect(movedTo({ ...lunch, mealType: 'snack' }, new Date(2026, 11, 21, 20, 0))).not.toHaveProperty('mealType');
  });

  it('never lands ahead of now', () => {
    expect(sameTimeOn(today, new Date(2026, 11, 21, 20, 0), now)).toEqual(now);
    expect(sameTimeOn('2026-12-20', new Date(2026, 11, 21, 20, 0), now)).toEqual(new Date(2026, 11, 20, 20, 0));
  });
});
