import type { Recap, RecapRef } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { cardStats, daysToNext, recapInvite, recapPages, shownRecaps, wrapWords } from './recap-logic';

const ref = (id: string, from: string, to: string): RecapRef => ({ id, kind: id.split('.')[0] as RecapRef['kind'], value: Number(id.split('.')[1]), from, to, days: 15 });
const empty: Recap = {
  ...ref('every.15', '2026-12-01', '2026-12-15'),
  meals: 0,
  foods: 0,
  topFoods: [],
  dish: null,
  rhythm: null,
  strength: null,
  shift: null,
  cravingsResisted: 0,
  activity: null,
  waterMl: null,
  photos: [],
};

describe('recapPages', () => {
  it('leaves out the pages with nothing to say', () => {
    expect(recapPages(empty)).toEqual(['intro', 'end']);
    expect(recapPages({ ...empty, meals: 3, photos: ['a', 'b', 'c'], cravingsResisted: 1 })).toEqual(['intro', 'meals', 'beside', 'end']);
  });

  it('keeps them all when they do, in order', () => {
    const full: Recap = {
      ...empty,
      meals: 40,
      foods: 60,
      topFoods: [{ name: 'Skyr', emoji: '🥣', count: 12 }],
      dish: { title: 'Curry', emoji: '🍛', photoId: null, days: 4 },
      rhythm: { hours: Array(24).fill(0), peakHour: 12, regular: null },
      strength: { nutrient: 'fiber', kind: 'min', days: 10, logged: 15 },
      shift: { nutrient: 'fiber', before: 20, after: 28, since: 'previous' },
      waterMl: 10_000,
      photos: ['a', 'b', 'c', 'd'],
    };
    expect(recapPages(full)).toEqual(['intro', 'meals', 'foods', 'dish', 'rhythm', 'strength', 'shift', 'beside', 'photos', 'end']);
  });
});

describe('shownRecaps', () => {
  it('shows the same days once', () => {
    const list = [ref('days.100', '2026-09-01', '2026-12-09'), ref('streak.100', '2026-09-01', '2026-12-09'), ref('every.90', '2026-11-15', '2026-11-29')];
    expect(shownRecaps(list).map((r) => r.id)).toEqual(['days.100', 'every.90']);
  });
});

describe('recapInvite', () => {
  const today = '2026-12-22';
  const every = ref('every.45', '2026-12-08', today);
  const milestone = ref('days.50', '2026-11-01', '2026-12-19');

  it('waits for the last day to be over, but for a milestone', () => {
    expect(recapInvite([every], today, '')).toBeNull();
    expect(recapInvite([every], '2026-12-23', '')?.id).toBe('every.45');
    expect(recapInvite([{ ...milestone, to: today }], today, '')?.id).toBe('days.50');
    // The one before is still worth a look meanwhile.
    expect(recapInvite([every, milestone], today, '')?.id).toBe('days.50');
  });

  it('goes once it, or a later one, was seen, and after two weeks', () => {
    expect(recapInvite([milestone], today, '2026-12-18')?.id).toBe('days.50');
    expect(recapInvite([milestone], today, '2026-12-19')).toBeNull();
    expect(recapInvite([milestone], '2027-01-02', '')?.id).toBe('days.50');
    expect(recapInvite([milestone], '2027-01-03', '')).toBeNull();
    expect(recapInvite(undefined, today, '')).toBeNull();
  });
});

describe('the shared card', () => {
  it('keeps the figures that count something', () => {
    expect(cardStats({ ...empty, meals: 40, foods: 60, activity: { sessions: 3, minutes: 90 } }).map((s) => s.stat)).toEqual(['meals', 'foods', 'sessions']);
  });

  it('wraps a title without cutting a word', () => {
    expect(wrapWords('Tes 50 premiers jours', 14)).toEqual(['Tes 50', 'premiers jours']);
    expect(wrapWords('Jours 31 à 45', 14)).toEqual(['Jours 31 à 45']);
    expect(wrapWords('Extraordinairement', 10)).toEqual(['Extraordinairement']);
  });
});

it('counts the days before the next one', () => {
  expect(daysToNext(53, 15)).toBe(7);
  expect(daysToNext(45, 15)).toBe(15);
});
