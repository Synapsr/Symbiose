import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { ApiError } from './api';
import { useApi } from './session';

/** Every query of « Historique »'s meals starts with this key. */
export const MEAL_LINES = 'meal-lines';

/** The meals of a period, or those that hold the words of `q`. Null when the server is too old to list them. */
export function useMealLines(query: { from?: string; to?: string; q?: string }, options: { enabled?: boolean; placeholder?: 'previous' } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: [MEAL_LINES, query.from ?? null, query.to ?? null, query.q ?? null],
    queryFn: () =>
      api.mealLines(query).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
    enabled: options.enabled,
    placeholderData: options.placeholder ? (previous) => previous : undefined,
  });
}

/** What is typed, once the fingers rest: one search a word, not one a letter. Cleared at once. */
export function useSettled(typed: string, delay = 250): string {
  const [settled, setSettled] = useState(typed);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed), delay);
    return () => clearTimeout(timer);
  }, [typed, delay]);
  return typed ? settled : '';
}
