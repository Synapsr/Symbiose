import { courseAsMeal, mealCourses, shortId, toLocalDate, type CourseTarget, type CreateMealInput, type DaySummary, type Meal, type MealCourse, type Workout } from '@symbiose/shared';
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useI18n } from '@/i18n';

import { ApiError } from './api';
import { explainApiError } from './error-texts';
import { openDay } from './chosen-day';
import { joinedCourse, withMeal, yourMeal } from './course-logic';
import { withoutMeal } from './day-logic';
import { claimReward, feedback } from './feedback';
import { firstMeal } from './feedback-logic';
import { onDayLabel } from './format';
import { haptics } from './haptics';
import { grantedScopes, health, HEALTH_SCOPES, healthModules, inferWalkIntensity } from './health';
import { MEAL_LINES } from './history';
import { dropEntry, isNetworkError, kickOutbox, openOutbox, releaseCapture, setWaitingFor, stashCapture, useOutbox, type OutboxEntry } from './outbox';
import { AI_NOT_READY, uniqueEatenAt } from './outbox-logic';
import { useApi, useSession, useUser } from './session';
import { usePending, useSettings, useToast, type PendingMeal } from './stores';
import { useUndoableDelete } from './undo';

/** Today's local date, refreshed when the app returns to the foreground. */
export function useToday(): string {
  const [today, setToday] = useState(toLocalDate);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(toLocalDate());
    });
    const timer = setInterval(() => setToday(toLocalDate()), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return today;
}

/** The time, to the minute, so what depends on it (the meal that comes next) moves on with the screen left open. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return now;
}

/**
 * One day's summary. Moving to another day keeps the last one on screen
 * until the new one lands: numbers glide instead of the screen flashing.
 */
export function useDay(date: string) {
  const api = useApi();
  return useQuery({ queryKey: ['day', date], queryFn: () => api.day(date), placeholderData: keepPreviousData });
}

export function errorMessage(error: unknown, fallback: string, offline: string): string {
  if (error instanceof ApiError) return explainApiError(error) ?? (error.status === 0 ? offline : error.message);
  return fallback;
}

/** Invalidates everything a meal change can affect (its own page too, when a course joined it from there). */
export function useRefreshAfterMeal() {
  const queryClient = useQueryClient();
  return useCallback(
    (meal: Pick<Meal, 'localDate'> & Partial<Pick<Meal, 'id'>>) => {
      if (meal.id) void queryClient.invalidateQueries({ queryKey: ['meal', meal.id] });
      void queryClient.invalidateQueries({ queryKey: ['day', meal.localDate] });
      void queryClient.invalidateQueries({ queryKey: ['insights'] });
      void queryClient.invalidateQueries({ queryKey: ['library'] });
      void queryClient.invalidateQueries({ queryKey: [MEAL_LINES] });
      // The streak and the milestones: a meal can open a day, or delete its only one.
      void queryClient.invalidateQueries({ queryKey: ['progress'] });
    },
    [queryClient],
  );
}

/** Deletes a meal the one way (see `useUndoableDelete`): gone from the day and its totals at once, back with « Annuler ». */
export function useDeleteMeal() {
  const api = useApi();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterMeal();
  const remove = useUndoableDelete();
  return useCallback(
    (meal: Meal) => {
      const key = ['day', meal.localDate];
      queryClient.setQueryData<DaySummary>(key, (day) => (day ? withoutMeal(day, meal) : day));
      remove({
        id: meal.id,
        message: `${t('detail.deleted')} · ${meal.title}`,
        commit: () => api.deleteMeal(meal.id).then(() => refresh(meal)),
        restore: () => void queryClient.invalidateQueries({ queryKey: key }),
      });
    },
    [api, queryClient, refresh, remove, t],
  );
}

/** Every time already used that day, every course's included, so a new capture gets its own (see `uniqueEatenAt`). */
function takenTimes(queryClient: QueryClient, localDate: string): string[] {
  return [
    ...useOutbox.getState().items.map((i) => i.eatenAt),
    ...usePending.getState().items.map((p) => p.input.eatenAt),
    ...(queryClient.getQueryData<DaySummary>(['day', localDate])?.meals.flatMap((m) => mealCourses(m).map((c) => c.eatenAt)) ?? []),
  ];
}

/** A capture as the offline queue keeps it: everything but the photo bytes, which go to a file. */
function captureEntry({ id, input, label, startedAt }: PendingMeal, queueLabel = label): OutboxEntry {
  const { eatenAt, localDate, mealType, text, items, title, photoBase64, course } = input;
  const emoji = photoBase64 ? null : (items?.find((i) => i.emoji)?.emoji ?? (text ? '✍️' : '🍽️'));
  return { id, kind: 'create', createdAt: startedAt, eatenAt, localDate, mealType, course, label: queueLabel, emoji, error: null, input: { text, items, title }, photo: Boolean(photoBase64) };
}

/**
 * « Séparer »: a course that joined a meal becomes a meal of its own, then
 * « Annuler » joins it back. Both meals are judged again on the server.
 */
export function useSeparateCourse() {
  const api = useApi();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterMeal();
  const showToast = useToast((s) => s.show);
  return useCallback(
    async (meal: Pick<Meal, 'id' | 'localDate'>, course: Pick<MealCourse, 'id'>) => {
      haptics.tap();
      try {
        const { meal: left, separated } = await api.separateCourse(meal.id, course.id);
        queryClient.setQueryData(['meal', left.id], left);
        queryClient.setQueryData<DaySummary>(['day', left.localDate], (day) => (day ? withMeal(withMeal(day, left), separated) : day));
        refresh(left);
        showToast({
          message: `${t('courses.separated')} · ${separated.title}`,
          onPress: () => router.push({ pathname: '/meal/[id]', params: { id: separated.id } }),
          action: {
            label: t('today.undo'),
            onPress: () =>
              void api
                .mergeMeal(left.id, separated.id)
                .then((joined) => {
                  queryClient.setQueryData(['meal', joined.id], joined);
                  queryClient.removeQueries({ queryKey: ['meal', separated.id] });
                  refresh(joined);
                })
                .catch(() => haptics.warning()),
          },
        });
        return left;
      } catch (error) {
        haptics.warning();
        showToast({ message: errorMessage(error, t('common.error'), t('common.offline')) });
        return null;
      }
    },
    [api, queryClient, refresh, showToast, t],
  );
}

/**
 * Optimistic meal logging: the meal shows up immediately as "analyzing" on
 * the Today screen while the server and the AI do their work. Without
 * network, it waits on the phone instead and leaves on its own later.
 */
export function useMealLogger() {
  const api = useApi();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterMeal();
  const upsert = usePending((s) => s.upsert);
  const remove = usePending((s) => s.remove);
  const showToast = useToast((s) => s.show);
  const separate = useSeparateCourse();
  const healthEnabled = useSettings((s) => s.healthEnabled);
  const { session, user } = useSession();
  const serverUrl = session?.serverUrl;
  const userId = user?.id;
  // The local day the account was made: its first meal is a milestone.
  const joined = user ? toLocalDate(new Date(user.createdAt)) : '';

  // Kept on the phone before the first request, in this account's queue: closing the app mid-way can't lose it.
  const keep = useCallback(
    (entry: OutboxEntry, photoBase64?: string) => {
      if (serverUrl && userId) openOutbox(serverUrl, userId);
      void stashCapture(entry, photoBase64);
    },
    [serverUrl, userId],
  );

  // No network (or, on a phone without a server, no AI ready yet): nothing went wrong, the meal just waits for it.
  const park = useCallback(
    (id: string, error?: unknown, waitingFor?: 'ai') => {
      remove(id);
      releaseCapture(id);
      haptics.tap();
      showToast({ message: waitingFor === 'ai' ? t('outbox.queuedAi') : t('outbox.queued') });
      if (waitingFor) setWaitingFor(id, waitingFor);
      else kickOutbox('later', error);
      return null;
    },
    [remove, showToast, t],
  );

  // « Noté pour hier »: a meal of another day says where it went.
  const elsewhere = useCallback((localDate: string) => (localDate === toLocalDate() ? null : t('today.mealLoggedOn', { day: onDayLabel(localDate, locale, t) })), [locale, t]);

  const run = useCallback(
    async (entry: PendingMeal) => {
      keep(captureEntry(entry, entry.joining ? `${t('courses.joining', { meal: entry.joining })} · ${entry.label}` : entry.label), entry.input.photoBase64);
      if (useOutbox.getState().online === false) return park(entry.id);
      upsert({ ...entry, status: 'analyzing', error: null });
      try {
        const meal = await api.createMeal(entry.input);
        // A course that joined a meal: the meal is already there, the day already opened.
        const course = joinedCourse(meal, entry.input.eatenAt);
        // Today as it stood before this meal: the very first one is welcomed (the milestones come from « Ta progression »).
        const welcome = !course && firstMeal(queryClient.getQueryData<DaySummary>(['day', meal.localDate]), toLocalDate(), joined) && claimReward(meal.localDate, 'firstMeal');
        void dropEntry(entry.id);
        remove(entry.id);
        queryClient.setQueryData<DaySummary>(['day', meal.localDate], (day) => (day && course ? withMeal(day, meal) : day));
        refresh(meal);
        // The first meal blooms. A course plays the same « noté ».
        feedback.mealLogged(meal, welcome);
        const question = meal.insight?.clarification ? ` · ${t('today.question')} ›` : '';
        showToast(
          course
            ? {
                // « Ajouté à ton déjeuner », and the guess undone in one tap.
                message: `${t('courses.added', { meal: yourMeal(t, meal.mealType) })}${question}`,
                onPress: () => router.push({ pathname: '/meal/[id]', params: { id: meal.id } }),
                action: { label: t('courses.separate'), onPress: () => void separate(meal, course) },
              }
            : {
                // The AI has a question: the toast says so, and a tap opens it.
                message: question ? `${t('today.mealLogged')}${question}` : `${welcome ? t('reward.firstMeal') : (elsewhere(meal.localDate) ?? t('today.mealLogged'))} · ${meal.title}`,
                onPress: () => router.push({ pathname: '/meal/[id]', params: { id: meal.id } }),
                action: {
                  label: t('today.undo'),
                  onPress: () => void api.deleteMeal(meal.id).then(() => refresh(meal)),
                },
              },
        );
        // The health store gets each course once, when it is logged: never the meal again.
        if (healthEnabled) void health.writeMeal(course ? courseAsMeal(meal, course.id) : meal).catch(() => undefined);
        return meal;
      } catch (error) {
        if (isNetworkError(error)) return park(entry.id, error);
        if (api.local && error instanceof ApiError && AI_NOT_READY.has(error.code)) return park(entry.id, error, 'ai');
        // Validation and AI errors show on the card, as before.
        void dropEntry(entry.id);
        haptics.warning();
        const message = errorMessage(error, t('common.error'), t('common.offline'));
        upsert({ ...entry, status: 'error', error: message });
        // The card waits on that day, which may not be the one on screen.
        if (elsewhere(entry.input.localDate)) showToast({ message, onPress: () => openDay(entry.input.localDate) });
        return null;
      }
    },
    [api, elsewhere, healthEnabled, joined, keep, park, queryClient, refresh, remove, separate, showToast, t, upsert],
  );

  /** `preview.joining`: the meal it joins as a course, as the toast and the waiting card say it (« ton déjeuner »). */
  const log = useCallback(
    (input: CreateMealInput, preview: { photoUri?: string | null; label: string; joining?: string | null }) =>
      run({
        id: shortId(),
        input: { ...input, eatenAt: uniqueEatenAt(input.eatenAt, takenTimes(queryClient, input.localDate)) },
        photoUri: preview.photoUri ?? null,
        label: preview.label,
        joining: preview.joining ?? null,
        status: 'analyzing',
        error: null,
        startedAt: Date.now(),
      }),
    [queryClient, run],
  );

  /**
   * "Same again": copies a meal to a new time, or queues the copy without
   * network. With `course`, the copy joins the meal it follows. Other errors are thrown.
   */
  const relog = useCallback(
    async (source: Meal, at: { eatenAt: string; localDate: string }, course?: CourseTarget) => {
      const entry: OutboxEntry = {
        id: shortId(),
        kind: 'duplicate',
        createdAt: Date.now(),
        eatenAt: uniqueEatenAt(at.eatenAt, takenTimes(queryClient, at.localDate)),
        localDate: at.localDate,
        course,
        label: source.title,
        emoji: source.items.find((i) => i.emoji)?.emoji ?? '🍽️',
        error: null,
        sourceId: source.id,
        photoId: source.photoId,
      };
      keep(entry);
      if (useOutbox.getState().online === false) return park(entry.id);
      try {
        const copy = await api.duplicateMeal(source.id, { eatenAt: entry.eatenAt, localDate: entry.localDate, ...(course ? { course } : null) });
        void dropEntry(entry.id);
        feedback.mealRelogged(copy);
        refresh(copy);
        const added = joinedCourse(copy, entry.eatenAt);
        // Joined as one course: « Séparer » undoes the guess. A whole meal joined stays joined.
        const single = added && mealCourses(source).length === 1;
        showToast(
          added
            ? {
                message: t('courses.added', { meal: yourMeal(t, copy.mealType) }),
                onPress: () => router.push({ pathname: '/meal/[id]', params: { id: copy.id } }),
                ...(single ? { action: { label: t('courses.separate'), onPress: () => void separate(copy, added) } } : null),
              }
            : {
                message: `${elsewhere(copy.localDate) ?? t('detail.relogged')} · ${copy.title}`,
                onPress: () => router.push({ pathname: '/meal/[id]', params: { id: copy.id } }),
                action: { label: t('today.undo'), onPress: () => void api.deleteMeal(copy.id).then(() => refresh(copy)) },
              },
        );
        return copy;
      } catch (error) {
        if (isNetworkError(error)) return park(entry.id, error);
        if (api.local && error instanceof ApiError && AI_NOT_READY.has(error.code)) return park(entry.id, error, 'ai');
        void dropEntry(entry.id);
        throw error;
      }
    },
    [api, elsewhere, keep, park, queryClient, refresh, separate, showToast, t],
  );

  /** A product scanned without network: looked up, then logged at its standard portion (into its meal, with `course`), once back online. */
  const queueBarcode = useCallback(
    (code: string, at: { eatenAt: string; localDate: string }, course?: CourseTarget) => {
      const id = shortId();
      const eatenAt = uniqueEatenAt(at.eatenAt, takenTimes(queryClient, at.localDate));
      keep({ id, kind: 'barcode', createdAt: Date.now(), eatenAt, localDate: at.localDate, course, label: t('outbox.barcodeLabel', { code }), emoji: '🏷️', error: null, code });
      park(id);
    },
    [keep, park, queryClient, t],
  );

  return { log, retry: run, dismiss: remove, relog, queueBarcode };
}

// Today, Me and the proactive coach all mount the sync hook: one run at a time, which the others wait for.
let syncing: Promise<void> | null = null;

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Noon `days` days ago: a window that starts there never cuts a night in two. */
const noonDaysAgo = (days: number) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12);
};

/** From noon a few days before the last sync (data may land late), `first` days back the first time. */
const sinceLastSync = (last: number, overlapDays: number, first: number) =>
  noonDaysAgo(last ? Math.min(first, Math.ceil((Date.now() - last) / DAY) + overlapDays) : first);

/**
 * Pulls the watch's data from the phone's health store and sends it to the
 * server, each kind at its own pace: today's activity and (when tracked)
 * drinks every 10 min, sleep, weigh-ins and (with the morning check-in)
 * nightly vitals every 30 min, workouts every hour, and (when tracked) blood
 * pressure every 6 hours.
 */
export function useHealthSync(today: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const user = useUser();
  const enabled = useSettings((s) => s.healthEnabled);
  const setSettings = useSettings((s) => s.set);
  const modules = healthModules(user.profile);
  const trackBp = modules.bloodPressure === true;
  const trackSleep = modules.sleep === true;
  const trackWater = modules.hydration === true;
  const trackVitals = modules.vitals === true;
  const weightKg = user.profile?.weightKg ?? null;

  const sync = useCallback(
    async (force = false): Promise<void> => {
      if (!enabled || !health.source) return;
      if (syncing) return syncing;
      const source = health.source;
      const due = (last: number, every: number) => force || Date.now() - last >= every;
      syncing = (async () => {
        await askForNewTypes();
        await syncDay();
        await syncWeights();
        await syncWorkouts();
        await syncBloodPressure();
        await syncSleep();
        await syncVitals();
        await syncWater();
      })().finally(() => {
        syncing = null;
      });
      return syncing;

      // Connected with an older version, or just turned a module on: ask once for the new types.
      async function askForNewTypes() {
        const settings = useSettings.getState();
        const asked = { bloodPressure: trackBp, sleep: trackSleep, hydration: trackWater, vitals: trackVitals };
        const wanted = grantedScopes(asked);
        const missing = (Object.keys(wanted) as (keyof typeof wanted)[]).some((key) => settings[key] < wanted[key]!);
        if (settings.healthScopes >= HEALTH_SCOPES && !missing) return;
        await health.connect(asked).catch(() => false);
        setSettings({ healthScopes: HEALTH_SCOPES, ...wanted });
      }

      async function syncDay() {
        if (!due(useSettings.getState().lastHealthSync, 10 * 60_000)) return;
        try {
          const day = await health.readDay(new Date());
          // Weigh-ins come with their own day from `syncWeights`: the latest one, maybe days old, isn't today's.
          await api.putActivity({ localDate: today, ...day, weightKg: null, source });
          setSettings({ lastHealthSync: Date.now() });
          void queryClient.invalidateQueries({ queryKey: ['day', today] });
        } catch {
          // Health data is a bonus: never block the app on it.
        }
      }

      // Weight history: 90 days the first time, then the last two weeks (a weigh-in deleted in the app stays out).
      async function syncWeights() {
        const { lastWeightSync } = useSettings.getState();
        if (!due(lastWeightSync, 30 * 60_000)) return;
        try {
          const since = new Date(Date.now() - (lastWeightSync ? 14 : 90) * DAY);
          const readings = await health.readWeights(since, new Date());
          if (readings.length) {
            await api.putWeights({
              source,
              samples: readings.map((r) => ({ measuredAt: r.measuredAt.toISOString(), localDate: toLocalDate(r.measuredAt), kg: r.kg })),
            });
            void queryClient.invalidateQueries({ queryKey: ['insights'] });
            void queryClient.invalidateQueries({ queryKey: ['me'] });
          }
          setSettings({ lastWeightSync: Date.now() });
        } catch {
          // Same: weight is a bonus.
        }
      }

      // Workouts: 30 days the first time, then the last week. The server de-duplicates (and updates) by id.
      async function syncWorkouts() {
        const { lastWorkoutSync } = useSettings.getState();
        if (!due(lastWorkoutSync, HOUR)) return;
        try {
          const since = new Date(Date.now() - (lastWorkoutSync ? 7 : 30) * DAY);
          const workouts = (await health.readWorkouts(since, new Date())).map((w) => inferWalkIntensity(w, weightKg));
          for (let i = 0; i < workouts.length; i += 500) await api.putWorkouts(workouts.slice(i, i + 500));
          setSettings({ lastWorkoutSync: Date.now() });
          if (workouts.length) {
            void queryClient.invalidateQueries({ queryKey: ['day'] });
            void queryClient.invalidateQueries({ queryKey: ['insights'] });
          }
        } catch {
          // Same: workouts are a bonus.
        }
      }

      // Blood pressure, only for people who opted in: 90 days the first time, then the last two weeks.
      async function syncBloodPressure() {
        const { lastBpSync } = useSettings.getState();
        if (!trackBp || !due(lastBpSync, 6 * HOUR)) return;
        try {
          const since = new Date(Date.now() - (lastBpSync ? 14 : 90) * DAY);
          const readings = await health.readBloodPressure(since, new Date());
          for (let i = 0; i < readings.length; i += 1000) await api.putBloodPressure({ readings: readings.slice(i, i + 1000), source });
          setSettings({ lastBpSync: Date.now() });
          if (readings.length) void queryClient.invalidateQueries({ queryKey: ['insights'] });
        } catch {
          // Same.
        }
      }

      // Sleep, only for people who opted in: 30 nights the first time, then from 2 nights before the last sync (a watch may sync late).
      async function syncSleep() {
        const { lastSleepSync } = useSettings.getState();
        if (!trackSleep || !due(lastSleepSync, 30 * 60_000)) return;
        try {
          const nights = await health.readSleep(sinceLastSync(lastSleepSync, 2, 31), new Date());
          for (let i = 0; i < nights.length; i += 1000) await api.putSleep({ nights: nights.slice(i, i + 1000), source });
          setSettings({ lastSleepSync: Date.now() });
          if (nights.length) {
            void queryClient.invalidateQueries({ queryKey: ['day'] });
            void queryClient.invalidateQueries({ queryKey: ['insights'] });
          }
        } catch {
          // Same.
        }
      }

      // Nightly HRV and resting heart rate, only with the morning check-in: 31 days the first time (its baseline needs two weeks), then from 2 nights before the last sync.
      async function syncVitals() {
        const { lastVitalsSync } = useSettings.getState();
        if (!trackVitals || !due(lastVitalsSync, 30 * 60_000)) return;
        try {
          const from = sinceLastSync(lastVitalsSync, 2, 31);
          // The sleep windows say which HRV readings were taken asleep; without sleep tracking, the early hours stand in.
          const nights = trackSleep ? await health.readSleep(from, new Date()).catch(() => []) : [];
          const days = await health.readVitals(from, new Date(), nights);
          for (let i = 0; i < days.length; i += 1000) await api.putVitals({ days: days.slice(i, i + 1000), source });
          setSettings({ lastVitalsSync: Date.now() });
        } catch {
          // Same.
        }
      }

      // Drinks from other apps, only for people who opted in: 30 days the first time, then from the day before the last sync.
      async function syncWater() {
        const { lastWaterSync } = useSettings.getState();
        if (!trackWater || !due(lastWaterSync, 10 * 60_000)) return;
        try {
          const entries = await health.readWater(sinceLastSync(lastWaterSync, 1, 30), new Date());
          for (let i = 0; i < entries.length; i += 1000) await api.putWater({ entries: entries.slice(i, i + 1000), source });
          setSettings({ lastWaterSync: Date.now() });
          if (entries.length) {
            void queryClient.invalidateQueries({ queryKey: ['day'] });
            void queryClient.invalidateQueries({ queryKey: ['insights'] });
          }
        } catch {
          // Same.
        }
      }
    },
    [api, enabled, queryClient, setSettings, today, trackBp, trackSleep, trackVitals, trackWater, weightKg],
  );

  useEffect(() => {
    void sync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync();
    });
    return () => sub.remove();
  }, [sync]);

  return sync;
}

/** Invalidates everything a workout change can affect. */
export function useRefreshAfterWorkout() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['day'] });
    void queryClient.invalidateQueries({ queryKey: ['insights'] });
  }, [queryClient]);
}

/** A session added by hand leaves the one way (see `useUndoableDelete`); the watch's live in the health app. */
export function useDeleteWorkout() {
  const api = useApi();
  const { t } = useI18n();
  const refresh = useRefreshAfterWorkout();
  const remove = useUndoableDelete();
  return useCallback(
    (workout: Workout) =>
      remove({
        id: workout.id,
        message: `${t('workout.deleted')} · ${t(`workout.type.${workout.type}`)}`,
        commit: () => api.deleteWorkout(workout.id).then(refresh),
      }),
    [api, refresh, remove, t],
  );
}
