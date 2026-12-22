import type { InsightsDay } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { compared, finishedAverage, weekly } from './trend-logic';

const days = (count: number, value: number | null) => Array.from({ length: count }, () => value);

describe('weekly', () => {
  it('averages the days known of each week, counting back from the last day', () => {
    expect(weekly([...days(2, 40), ...days(7, 10), 20, null, 30, ...days(4, null)])).toEqual([40, 10, 25]);
  });

  it('starts at the first week with something, and keeps the holes after it', () => {
    expect(weekly([...days(14, null), ...days(7, 12), ...days(7, null), ...days(7, 0), ...days(7, 6)])).toEqual([12, null, null, 6]);
    expect(weekly(days(14, null))).toEqual([null, null]);
  });
});

describe('compared', () => {
  it('says which way it goes, and when that is the goal', () => {
    expect(compared(18, 24, 'max')).toEqual({ way: 'less', by: 6, good: true });
    expect(compared(24, 18, 'max')).toEqual({ way: 'more', by: 6, good: false });
    expect(compared(30, 24, 'min')).toEqual({ way: 'more', by: 6, good: true });
    expect(compared(2200, 2000, 'target')).toEqual({ way: 'more', by: 200, good: false });
  });

  it('calls a small difference the same', () => {
    expect(compared(2060, 2000, 'target').way).toBe('same');
    expect(compared(4.4, 3.6, 'max').way).toBe('same');
  });
});

describe('finishedAverage', () => {
  const week = (...sugar: (number | null)[]) => ({
    to: '2026-12-22',
    days: sugar.map((addedSugar, i) => ({ date: `2026-12-${16 + i}`, logged: addedSugar !== null, totals: { addedSugar: addedSugar ?? 0 } }) as InsightsDay),
  });

  it('leaves today out: a sugar-free breakfast is not a day', () => {
    expect(finishedAverage(week(40, null, 40, 40, null, 40, 0), 'addedSugar')).toBe(40);
  });

  it('says nothing from too few days', () => {
    expect(finishedAverage(week(null, null, null, null, 40, 40, 0), 'addedSugar')).toBeNull();
  });
});
