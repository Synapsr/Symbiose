import { toLocalDate } from '@symbiose/shared';
import { router } from 'expo-router';
import { create } from 'zustand';

interface ChosenDayState {
  /** The past day Today shows, and the day it was chosen on; null follows today. */
  chosen: { date: string; on: string } | null;
  choose: (date: string) => void;
  reset: () => void;
}

/**
 * The day on Today. Null follows today, so the screen moves on at midnight; a
 * past day chosen (in the week, by a swipe, from « Historique ») holds until
 * the next day starts.
 */
export const useChosenDay = create<ChosenDayState>()((set) => ({
  chosen: null,
  choose: (date) => {
    const today = toLocalDate();
    set({ chosen: date < today ? { date, on: today } : null });
  },
  reset: () => set({ chosen: null }),
}));

/** The day Today shows, given today. */
export function useShownDay(today: string): string {
  return useChosenDay((s) => (s.chosen && s.chosen.on === today && s.chosen.date < today ? s.chosen.date : today));
}

/** Shows a day on Today, from anywhere: the screens above it close. */
export function openDay(date: string) {
  useChosenDay.getState().choose(date);
  router.dismissTo('/');
}
