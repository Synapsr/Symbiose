import type { QueryClient } from '@tanstack/react-query';

/** Every query of « Historique »'s meals starts with this key. */
export const MEAL_LINES = 'meal-lines';

/** Everything that counts or lists meals, but their own pages: one day's summary, or every day's when the meal may have moved. */
export function refreshMeals(queryClient: QueryClient, localDate?: string) {
  void queryClient.invalidateQueries({ queryKey: localDate ? ['day', localDate] : ['day'] });
  void queryClient.invalidateQueries({ queryKey: ['insights'] });
  void queryClient.invalidateQueries({ queryKey: ['library'] });
  void queryClient.invalidateQueries({ queryKey: [MEAL_LINES] });
  // The streak and the milestones: a meal can open a day, or delete its only one.
  void queryClient.invalidateQueries({ queryKey: ['progress'] });
}
