import type { JournalEntry, MealLine, MoodCheckIn } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { historyDays, historyItems } from './history-logic';

const meal = (id: string, localDate: string, time: string) => ({ id, localDate, eatenAt: `${localDate}T${time}:00+01:00`, title: id }) as MealLine;
const note = (id: string, kind: JournalEntry['kind'], localDate: string, time: string) => ({ id, kind, localDate, at: `${localDate}T${time}:00+01:00`, text: id }) as JournalEntry;
const mood = (localDate: string, time: string) => ({ localDate, at: `${localDate}T${time}:00+01:00`, mood: 4, note: null }) as MoodCheckIn;

const items = historyItems(
  [meal('gratin', '2026-12-21', '20:00'), meal('skyr', '2026-12-22', '08:00')],
  [note('marche', 'other', '2026-12-22', '10:00'), note('bien', 'feeling', '2026-12-20', '09:00')],
  [mood('2026-12-21', '21:00')],
);
const shape = (days: ReturnType<typeof historyDays>) => days.map((day) => [day.date, day.items.map((item) => item.key)]);

describe('historyDays', () => {
  it('mixes the meals, the notes and the moods, newest first', () => {
    expect(shape(historyDays(items))).toEqual([
      ['2026-12-22', ['marche', 'skyr']],
      ['2026-12-21', ['mood-2026-12-21', 'gratin']],
      ['2026-12-20', ['bien']],
    ]);
  });

  it('keeps one kind, the days without it left out', () => {
    expect(shape(historyDays(items, 'meal'))).toEqual([
      ['2026-12-22', ['skyr']],
      ['2026-12-21', ['gratin']],
    ]);
    // The check-ins and the older « Ressenti » notes are one kind.
    expect(shape(historyDays(items, 'feeling'))).toEqual([
      ['2026-12-21', ['mood-2026-12-21']],
      ['2026-12-20', ['bien']],
    ]);
  });
});
