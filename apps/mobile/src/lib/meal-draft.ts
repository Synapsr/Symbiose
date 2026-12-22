import type { Meal } from '@symbiose/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useI18n } from '@/i18n';

import { haptics } from './haptics';
import { errorMessage, useRefreshAfterMeal } from './hooks';
import { afterSave, toPatch, withChanges, type MealDraft } from './meal-draft-logic';
import { useApi } from './session';
import { useToast } from './stores';

/** How long after the last change a meal is saved. */
const SAVE_AFTER_MS = 700;

/**
 * A meal being edited on its page. Every change shows at once and saves
 * itself: shortly after the last one, or right away when the page closes, so
 * a portion changed just before leaving is never lost. What is still on its
 * way wins over an older answer from the server.
 */
export function useMealDraft(meal: Meal) {
  const api = useApi();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterMeal();
  const showToast = useToast((s) => s.show);
  /** What the page shows over the server's meal, until it is saved. */
  const [draft, setDraft] = useState<MealDraft>({});
  const [saving, setSaving] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const waiting = useRef<MealDraft>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // One save after the other, in the order they were made.
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const closed = useRef(false);
  const { id, items } = meal;

  /** The server's answer everywhere it shows; a meal moved leaves the day it was on. */
  const apply = useCallback(
    (updated: Meal) => {
      const before = queryClient.getQueryData<Meal>(['meal', updated.id]);
      queryClient.setQueryData(['meal', updated.id], updated);
      if (before && before.localDate !== updated.localDate) refresh({ localDate: before.localDate });
      refresh(updated);
    },
    [queryClient, refresh],
  );

  /** Saves what waits, now; resolves to whether everything made here is saved (the page says when it isn't). */
  const flush = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!Object.keys(waiting.current).length) return queue.current;
    queue.current = queue.current.then(async () => {
      // Taken when its turn comes: what the save before couldn't send goes with it, under the newer changes.
      const patch = waiting.current;
      if (!Object.keys(patch).length) return true;
      waiting.current = {};
      setSaving((n) => n + 1);
      try {
        // Over the foods the meal has by now: another answer may have landed first.
        apply(await api.updateMeal(id, toPatch(patch, queryClient.getQueryData<Meal>(['meal', id])?.items ?? items)));
        setDraft((d) => afterSave(d, patch));
        setError(null);
        return true;
      } catch (e) {
        // Still on screen, and sent again with the next change (or on the way out).
        waiting.current = withChanges(patch, waiting.current);
        haptics.warning();
        const message = errorMessage(e, t('common.error'), t('common.offline'));
        if (closed.current) showToast({ message });
        else setError(message);
        return false;
      } finally {
        setSaving((n) => n - 1);
      }
    });
    return queue.current;
  }, [api, apply, id, items, queryClient, showToast, t]);

  const change = useCallback(
    (patch: MealDraft) => {
      waiting.current = withChanges(waiting.current, patch);
      setDraft((d) => withChanges(d, patch));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );

  /** Forgets what waits: the meal itself is going. */
  const discard = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    waiting.current = {};
  }, []);

  // Read when the page closes, whatever the last render was.
  const leave = useRef(flush);
  useEffect(() => {
    leave.current = flush;
  }, [flush]);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      void leave.current();
    };
  }, []);

  return { draft, change, flush, discard, apply, saving: saving > 0, error, setError };
}
