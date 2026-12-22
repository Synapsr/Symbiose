import { addDays, type MealLine } from '@symbiose/shared';
import { queryOptions, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { ApiError, type Api } from './api';
import { MEAL_LINES } from './meal-queries';
import { useApi } from './session';

/** Days loaded at a time; « Voir plus ancien » adds as many. */
export const PAGE_DAYS = 90;

/** Null when the server is too old to list meals. */
const mealLines = (api: Api, query: { from?: string; to?: string; q?: string }) =>
  queryOptions({
    queryKey: [MEAL_LINES, query.from ?? null, query.to ?? null, query.q ?? null],
    queryFn: () =>
      api.mealLines(query).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
  });

/** The pages as one list; the first one decides whether there is something to show. */
const together = (pages: UseQueryResult<MealLine[] | null>[]) => ({
  data: pages[0]?.data && pages.flatMap((page) => page.data ?? []),
  isPending: pages[0]?.isPending ?? true,
  loadingOlder: pages.slice(1).some((page) => page.isPending),
  error: pages.find((page) => page.error)?.error ?? null,
});

/** The meals of the last days, a page of `PAGE_DAYS` at a time: an older page never cuts or reloads the others. */
export function useMealPages(today: string, pages: number) {
  const api = useApi();
  return useQueries({
    queries: Array.from({ length: pages }, (_, page) => {
      const to = addDays(today, -PAGE_DAYS * page);
      return mealLines(api, { from: addDays(to, -(PAGE_DAYS - 1)), to });
    }),
    combine: together,
  });
}

/** The meals whose title or foods hold these words, over the whole account. */
export function useMealSearch(words: string, enabled: boolean) {
  const api = useApi();
  return useQuery({ ...mealLines(api, { q: words }), enabled: enabled && Boolean(words) });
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
