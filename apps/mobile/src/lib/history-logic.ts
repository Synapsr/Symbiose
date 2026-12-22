import type { JournalEntry, JournalKind, MealLine, MoodCheckIn } from '@symbiose/shared';

/** A mood counts as « Humeur », with the older notes of that kind. */
export type HistoryFilter = 'all' | 'meal' | JournalKind;

export type HistoryItem = { key: string; kind: Exclude<HistoryFilter, 'all'>; date: string; at: number } & (
  | { type: 'meal'; meal: MealLine }
  | { type: 'note'; entry: JournalEntry }
  | { type: 'mood'; mood: MoodCheckIn }
);

export interface HistoryDay {
  date: string;
  items: HistoryItem[];
}

export const historyItems = (meals: readonly MealLine[], notes: readonly JournalEntry[], moods: readonly MoodCheckIn[]): HistoryItem[] => [
  ...meals.map((meal): HistoryItem => ({ type: 'meal', key: meal.id, kind: 'meal', date: meal.localDate, at: Date.parse(meal.eatenAt), meal })),
  ...notes.map((entry): HistoryItem => ({ type: 'note', key: entry.id, kind: entry.kind, date: entry.localDate, at: Date.parse(entry.at), entry })),
  ...moods.map((mood): HistoryItem => ({ type: 'mood', key: `mood-${mood.localDate}`, kind: 'feeling', date: mood.localDate, at: Date.parse(mood.at), mood })),
];

/** The days of « Historique », newest first, each with what happened in it, newest first too. */
export function historyDays(items: readonly HistoryItem[], filter: HistoryFilter = 'all'): HistoryDay[] {
  const kept = filter === 'all' ? [...items] : items.filter((item) => item.kind === filter);
  const days: HistoryDay[] = [];
  for (const item of kept.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)) {
    const last = days.at(-1);
    if (last?.date === item.date) last.items.push(item);
    else days.push({ date: item.date, items: [item] });
  }
  return days;
}
