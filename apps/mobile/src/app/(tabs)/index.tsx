import { addDays, goalNutrient, mealCarbLoad, toLocalDate, type Craving, type JournalEntry, type Meal, type MoodCheckIn, type Workout } from '@symbiose/shared';
import { router, useFocusEffect } from 'expo-router';
import { Camera, ChevronRight, CloudOff, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, PanResponder, Platform, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aura } from '@/components/aura';
import { CoachLine } from '@/components/coach/coach-line';
import { JournalRow } from '@/components/journal/journal-row';
import { RecapInvite } from '@/components/recap/recap-invite';
import { CravingRow, WorkoutRow } from '@/components/today/day-rows';
import { EnergyCard, heroNutrient, useHero } from '@/components/today/energy-card';
import { Gauge, GAUGE_MAX } from '@/components/today/gauge';
import { MealCard, PendingMealCard } from '@/components/today/meal-card';
import { MoodEntry } from '@/components/today/mood-row';
import { QueuedMealCard } from '@/components/today/queued-meal-card';
import { StatusRow } from '@/components/today/status-row';
import { StreakPill } from '@/components/today/streak-pill';
import { CAPTURE_SIZE, ThumbZone } from '@/components/today/thumb-zone';
import { UsualMeal } from '@/components/today/usual-meal';
import { WeekStrip } from '@/components/today/week-strip';
import { Card, Pressy, Reveal, Row, SectionTitle, Skeleton, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useChosenDay, useShownDay } from '@/lib/chosen-day';
import { haptics } from '@/lib/haptics';
import { errorMessage, useDay, useHealthSync, useMealLogger, useToday } from '@/lib/hooks';
import { useJournal } from '@/lib/journal';
import { useBottomOverlap } from '@/lib/keyboard';
import { dropEntry, isNetworkError, retryEntry, useOutbox, type OutboxEntry } from '@/lib/outbox';
import { timeline, type TimelineRow } from '@/lib/outbox-logic';
import { useGoalRewards, useGoodDay } from '@/lib/rewards';
import { useSession, useUser } from '@/lib/session';
import { usePending, useSettings, useToast } from '@/lib/stores';
import { useHiddenIds } from '@/lib/undo';
import { dayVoice, greeting } from '@/lib/voice';
import { useAiSettings } from '@/local/ai-settings';
import { Radius, Space, useTheme } from '@/theme';

/** Today opens many times a day: its entrance plays once per session, then it simply appears. */
let entrancePlayed = false;
/** The touch under way started on the hero card: its sideways moves turn the card's pages, not the day. */
let touchOnCard = false;
/** Away longer than this, the app opens on today again. */
const AWAY_MS = 30 * 60_000;

type DayRow =
  | TimelineRow<Meal, OutboxEntry>
  | { type: 'note'; at: number; note: JournalEntry }
  | { type: 'workout'; at: number; workout: Workout }
  | { type: 'craving'; at: number; craving: Craving }
  | { type: 'mood'; at: number; mood: MoodCheckIn };

/**
 * Today: the status (hero, coach line, one row of modules) in the light of the
 * nutrient shown, then the day's
 * timeline. Logging happens through the two thumb buttons: 📷 and « + ».
 */
export default function Today() {
  const { t, locale, nutrient } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const today = useToday();
  const date = useShownDay(today);
  const setSelected = useChosenDay((s) => s.choose);
  const backToToday = useChosenDay((s) => s.reset);
  const isToday = date === today;
  // Back after a while: on today, not on the past day looked at earlier (a meal photographed there would land on it).
  useEffect(() => {
    let left = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = Date.now();
      else if (Date.now() - left > AWAY_MS) backToToday();
    });
    return () => sub.remove();
  }, [backToToday]);
  const day = useDay(date);
  const notes = useJournal({ from: date, to: date }).data ?? [];
  const hideCalories = useSettings((s) => s.hideCalories);
  const hidden = useHiddenIds();
  const allPending = usePending((s) => s.items);
  const pending = allPending.filter((p) => p.input.localDate === date);
  // Captures waiting for the network (those still in their first attempt show as "analysing" above).
  const outbox = useOutbox((s) => s.items);
  const live = useOutbox((s) => s.live);
  const sending = useOutbox((s) => s.sending);
  const queued = outbox.filter((q) => q.localDate === date && !live.includes(q.id));
  const { retry, dismiss } = useMealLogger();
  const syncHealth = useHealthSync(today);
  const leftHanded = useSettings((s) => s.leftHanded);
  const setLift = useToast((s) => s.setLift);
  // Today's goals, celebrated as they are reached: the hero card glows with them.
  const glow = useGoalRewards(today);
  const [animate] = useState(() => !entrancePlayed);
  useEffect(() => {
    entrancePlayed = true;
  }, []);

  // The thumb buttons: the scroll ends far enough below them that nothing stays hidden underneath,
  // and toasts rise above them while Today is on screen. On Android the screen ends at the tab bar,
  // which already clears the navigation bar; toasts, drawn over the whole window, add its height.
  const { overlap, onLayout } = useBottomOverlap();
  const thumbBottom = Math.max(insets.bottom - overlap, 0) + (Platform.OS === 'web' ? 96 : Space.lg);
  useFocusEffect(
    useCallback(() => {
      setLift(overlap + thumbBottom + CAPTURE_SIZE + Space.md);
      return () => setLift(0);
    }, [setLift, overlap, thumbBottom]),
  );

  // The previous day stays on screen while the next one loads, never in its place when that load fails.
  const data = day.isPlaceholderData && day.error ? undefined : day.data;
  const goal = data ? heroNutrient(data, user.plan, hideCalories) : 'kcal';
  const hero = useHero(data, user.plan, hideCalories);
  const name = user.profile?.name ?? user.name;

  // Horizontal swipe on the header moves between days. A swipe that starts on the hero card turns
  // its pages instead: the card's own gesture starts sooner, and this one leaves such touches alone.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => !touchOnCard && Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          const next = addDays(date, g.dx < 0 ? 1 : -1);
          if (next > today) return;
          haptics.tap();
          setSelected(next);
        },
      }),
    [date, today, setSelected],
  );

  // « Hier », « Dimanche »: the line above says the date in full.
  const dayName = date === addDays(today, -1) ? t('common.yesterday') : new Date(`${date}T12:00:00`).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', { weekday: 'long' });
  const meals = (data?.meals ?? []).filter((m) => !hidden[m.id]);
  const empty = Boolean(data && meals.length === 0 && pending.length === 0 && queued.length === 0);
  const offline = isNetworkError(day.error);
  // The mood shows once: in its pill when Humeur is on, otherwise here, in the day's story.
  const moodRow = user.profile?.trackMood === true ? null : (data?.mood ?? null);
  // Meals, captures waiting for the network, notes, sessions, cravings and the mood on one timeline, newest first.
  const rows: DayRow[] = [
    ...timeline(meals, queued),
    ...notes.filter((note) => !hidden[note.id]).map((note) => ({ type: 'note' as const, at: Date.parse(note.at), note })),
    ...(data?.workouts ?? []).filter((w) => !hidden[w.id]).map((workout) => ({ type: 'workout' as const, at: Date.parse(workout.startedAt), workout })),
    ...(data?.cravings.items ?? []).map((craving) => ({ type: 'craving' as const, at: Date.parse(craving.at), craving })),
    ...(moodRow ? [{ type: 'mood' as const, at: Date.parse(moodRow.at), mood: moodRow }] : []),
  ].sort((a, b) => b.at - a.at);
  // A new day, nothing logged yet: yesterday, when it went well, is said first.
  const good = useGoodDay(today, isToday && empty, user.plan, hideCalories);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} onLayout={onLayout}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + Space.md, paddingBottom: thumbBottom + CAPTURE_SIZE + Space.xxl, paddingHorizontal: Space.lg, maxWidth: 640, width: '100%', alignSelf: 'center' }}
        refreshControl={
          <RefreshControl
            refreshing={day.isRefetching && !day.isPlaceholderData}
            onRefresh={() => {
              void syncHealth(true);
              void day.refetch();
            }}
          />
        }>
        {/* Inside the page, not behind it: iOS looks for the scroll view first (scroll to top, the tab bar that shrinks). */}
        <Aura nutrients={hero.views.length ? hero.views.map((view) => view.key) : [goalNutrient(user.plan, hideCalories)]} position={hero.position} top={Platform.OS === 'ios' ? -insets.top : 0} inset={Space.lg} />
        <View {...pan.panHandlers} onTouchStartCapture={() => (touchOnCard = false)} style={{ gap: Space.lg }}>
          <Reveal index={0} instant={!animate} style={{ gap: Space.lg }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 4 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="overline" style={{ opacity: 0.75 }}>
                  {new Date(`${date}T12:00:00`).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })}
                </Txt>
                <Txt variant="title" numberOfLines={2} style={{ fontSize: 28, lineHeight: 34 }}>
                  {isToday ? greeting(t, name) : dayName.charAt(0).toUpperCase() + dayName.slice(1)}
                </Txt>
              </View>
              {isToday ? <StreakPill day={data} /> : <BackToToday onPress={backToToday} />}
            </Row>
            <WeekStrip selected={date} today={today} marks={data?.week} onSelect={setSelected} />
          </Reveal>

          <Reveal index={1} instant={!animate} style={{ gap: Space.lg }}>
            {data ? (
              <>
                <View style={{ marginTop: -Space.sm }}>
                  <View onTouchStart={() => (touchOnCard = true)}>
                    <EnergyCard hero={hero} glow={isToday ? glow : undefined} hint={isToday} />
                  </View>
                  {queued.length ? <WaitingNote count={queued.length} /> : null}
                </View>
                {/* The day line speaks about the goal, whatever nutrient the gauge is turned to. */}
                <CoachLine
                  date={date}
                  fallback={good ? t(`reward.goodDay.${good.kind}`, { nutrient: nutrient(good.nutrient).toLowerCase() }) : dayVoice(data, goal, t, nutrient, locale, !isToday)}
                  celebrate={Boolean(good)}
                />
                {/* On a phone without a server: no AI yet, or meals waiting for it. */}
                {isToday ? <AiNotice waitingForAi={outbox.some((entry) => entry.waitingFor === 'ai')} /> : null}
                {/* Day 1, or a new morning: the invitation comes right under the day line. */}
                {empty && isToday ? <Invite date={date} /> : null}
                {isToday ? <RecapInvite today={today} /> : null}
                {isToday && data.date === today && !pending.length && !queued.length ? <UsualMeal today={today} meals={meals} /> : null}
                <StatusRow day={data} />
              </>
            ) : offline ? (
              // Without network the day can't load, but nothing is lost: say so calmly.
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <CloudOff size={20} color={colors.text2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="label" style={{ fontSize: 16 }}>
                    {t('outbox.offlineTitle')}
                  </Txt>
                  <Txt variant="caption" tone="secondary">
                    {t('outbox.offlineBody')}
                  </Txt>
                </View>
              </Card>
            ) : day.error ? (
              <Card>
                <Txt tone="warning">{errorMessage(day.error, t('common.error'), t('common.offline'))}</Txt>
              </Card>
            ) : (
              <>
                <View style={{ alignItems: 'center' }}>
                  <Gauge ratios={[0]} colors={[colors.accent]} position={hero.position} size={GAUGE_MAX} />
                </View>
                <Skeleton width="100%" height={104} radius={Radius.xl} />
                <Skeleton width="100%" height={46} radius={Radius.pill} />
              </>
            )}
          </Reveal>
        </View>

        <Reveal index={2} instant={!animate}>
          {rows.length || pending.length ? (
            <>
              <SectionTitle right={<HistoryLink />}>{t('today.dayTitle')}</SectionTitle>
              <View style={{ gap: Space.sm }}>
                {pending.map((p) => (
                  <PendingMealCard key={p.id} pending={p} onRetry={() => void retry(p)} onDismiss={() => dismiss(p.id)} />
                ))}
                {rows.map((row) =>
                  row.type === 'meal' ? (
                    <MealCard key={row.meal.id} meal={row.meal} hideCalories={hideCalories} carbs={mealCarbLoad(row.meal, user.plan)} />
                  ) : row.type === 'note' ? (
                    <JournalRow key={row.note.id} entry={row.note} />
                  ) : row.type === 'workout' ? (
                    <WorkoutRow key={row.workout.id} workout={row.workout} hideCalories={hideCalories} />
                  ) : row.type === 'craving' ? (
                    <CravingRow key={row.craving.id} craving={row.craving} />
                  ) : row.type === 'mood' ? (
                    <MoodEntry key={`mood-${row.mood.localDate}`} mood={row.mood} variant="row" />
                  ) : (
                    <QueuedMealCard
                      key={row.entry.id}
                      entry={row.entry}
                      sending={sending === row.entry.id}
                      onRetry={() => retryEntry(row.entry.id)}
                      onDelete={() => void dropEntry(row.entry.id)}
                    />
                  ),
                )}
              </View>
            </>
          ) : day.data && toLocalDate(new Date(user.createdAt)) < today ? (
            // A day still empty keeps its way to the others.
            <View style={{ alignItems: 'center', marginTop: Space.xl }}>
              <HistoryLink />
            </View>
          ) : null}
        </Reveal>
      </ScrollView>

      <ThumbZone date={date} bottom={thumbBottom} invite={empty && isToday} side={leftHanded ? 'left' : 'right'} light={hero.views[hero.index]?.tint ?? colors.accent} />
    </View>
  );
}

function HistoryLink() {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Pressy hitSlop={8} onPress={() => router.push('/journal')} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Txt variant="label" tone="secondary">
        {t('today.history')}
      </Txt>
      <ChevronRight size={16} color={colors.text2} />
    </Pressy>
  );
}

/** On a past day, the flame's place holds the way back. */
function BackToToday({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  const { colors, elevation } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <Pressy
        onPress={onPress}
        accessibilityRole="button"
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 34, paddingLeft: 14, paddingRight: 8, borderRadius: Radius.pill, backgroundColor: colors.surface }, elevation]}>
        <Txt variant="label">{t('common.today')}</Txt>
        <ChevronRight size={16} color={colors.text2} />
      </Pressy>
    </Animated.View>
  );
}

/** The first photo of the day, asked for where the eye lands: right under the hero. */
function Invite({ date }: { date: string }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(180)}>
      <Pressy
        onPress={() => router.push({ pathname: '/capture', params: { date } })}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: Space.lg, padding: Space.lg, borderRadius: Radius.xl, borderCurve: 'continuous', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.text3 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.inverted, alignItems: 'center', justifyContent: 'center' }}>
          <Camera size={22} color={colors.onInverted} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="heading">{t('today.empty.title')}</Txt>
          <Txt variant="caption" tone="secondary">
            {t('today.empty.body')}
          </Txt>
        </View>
      </Pressy>
    </Animated.View>
  );
}

/** One calm line when the AI is missing on a phone without a server, and the way to connect it. */
function AiNotice({ waitingForAi }: { waitingForAi: boolean }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { onPhone } = useSession();
  const aiChoice = useAiSettings((s) => s.choice);
  const aiLoaded = useAiSettings((s) => s.loaded);
  if (!onPhone || !aiLoaded || (aiChoice && !waitingForAi)) return null;
  return (
    <Animated.View entering={FadeIn.duration(260)}>
      <Pressy onPress={() => router.push('/ai-setup')} accessibilityRole="button">
        <Card padded={false} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Sparkles size={18} color={colors.accentText} />
          </View>
          <Txt variant="caption" tone="secondary" style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>
            {aiChoice ? t('outbox.waitingAi') : t('today.noAi')}
          </Txt>
          <Txt variant="label" tone="accent">
            {aiChoice ? t('me.ai') : t('today.noAiAction')}
          </Txt>
          <ChevronRight size={16} color={colors.accentText} />
        </Card>
      </Pressy>
    </Animated.View>
  );
}

/** The totals only count meals the server confirmed: said quietly under the hero. */
function WaitingNote({ count }: { count: number }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(200)}>
      <Row gap={6} style={{ justifyContent: 'center', marginTop: Space.md }}>
        <CloudOff size={14} color={colors.text3} />
        <Txt variant="caption" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
          {count === 1 ? t('outbox.pendingOne') : t('outbox.pendingMany', { count })}
        </Txt>
      </Row>
    </Animated.View>
  );
}
