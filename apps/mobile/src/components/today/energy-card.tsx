import { heroNutrient as sharedHero, type DaySummary, type GoalPlan, type NutrientKey, type NutrientProgress } from '@symbiose/shared';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Gauge, GAUGE_MAX } from '@/components/today/gauge';
import { AnimatedNumber, Card, Dot, Glow, Pressy, Ring, Row, Txt } from '@/components/ui';
import { useI18n, type TranslationKey } from '@/i18n';
import { formatAmount, formatNumber, unitOf } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { dragPosition, heroChoice, heroIndex, heroPages, snapPage } from '@/lib/hero-logic';
import { useSettings } from '@/lib/stores';
import { Fonts, Motion, nutrientLight, Radius, Space, useTheme } from '@/theme';

/** The goal decides the hero metric; shared with the server so the watch and widgets agree. */
export function heroNutrient(day: DaySummary, plan: GoalPlan | null, hideCalories: boolean): NutrientKey {
  return sharedHero(day.progress, plan, hideCalories);
}

/** A page lands like native paging: quick, with no visible bounce. */
const PAGE_SPRING = { damping: 30, stiffness: 260, mass: 1 } as const;
/** The gauge stays put, only its light and its words change: a page is a shorter way than the card's width. */
const TRAVEL = 0.62;

/** What the hero shows, and where it stands: shared by the card and the light behind the screen (`Aura`). */
export interface Hero {
  views: PageView[];
  /** The page it rests on. */
  index: number;
  /** Where it stands between two pages (1.5: half way from the second to the third). */
  position: SharedValue<number>;
}

export function useHero(day: DaySummary | undefined, plan: GoalPlan | null, hideCalories: boolean): Hero {
  const { t, locale } = useI18n();
  const { colors, scheme } = useTheme();
  const saved = useSettings((s) => s.heroPage);
  const chosen = useSettings((s) => s.heroRings);
  const pages = day ? heroPages(plan, hideCalories, chosen).filter((key) => day.progress.some((p) => p.nutrient === key)) : [];
  const index = heroIndex(pages, saved);
  const position = useSharedValue(index);
  const views = pages.map((key) => pageView(day!.progress.find((p) => p.nutrient === key)!, day!.meals.length === 0, t, locale, nutrientLight(key, scheme), colors.warning));
  return { views, index, position };
}

/**
 * The hero: what's left today for one nutrient, in the middle of a gauge whose
 * ticks light up as the day fills, and every nutrient of the day as a small
 * ring in one row under it, so sugars, protein and fibre are read together. It
 * opens on the goal's nutrient; a small ring tapped, or a horizontal swipe,
 * brings another into the gauge: the light slides to its value and takes its
 * colour, the whole top of the screen with it (`Aura`), and the row's tinted
 * cell follows. The choice is remembered (`heroPage`) until the goal changes.
 * The day line under it stays on the goal.
 * Which rings: a simple default (the goal, calories, protein, fibre), or the
 * person's own, chosen with a long press on the card (`heroRings`, `hero-rings.tsx`).
 * A small ring says what the gauge would: what's left, « +5 » once a limit
 * is passed, ✓ once a minimum is reached. Before the first meal that is the
 * whole budget: a day starts with it, not with a row of zeros.
 * A goal reached today lights the gauge up for a moment (`glow`, from `useGoalRewards`).
 * `hint` lets the card show, once ever, that it turns: it peeks at the next page.
 *
 * The swipe is a Gesture Handler pan that activates after 10 pt sideways, on the UI thread. Today's
 * day swipe is a PanResponder around the whole header that waits for 24 pt: on iOS and Android an
 * active gesture cancels the JS responder (the coach line's swipe relies on it too), and Today
 * also skips the day swipe for a touch that started on the card (`onTouchStart`), the web's only
 * guard. Vertical drags fail the pan and scroll the screen.
 */
export function EnergyCard({ hero, glow, hint = false }: { hero: Hero; glow?: SharedValue<number>; hint?: boolean }) {
  const { t, locale, nutrient } = useI18n();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const saved = useSettings((s) => s.heroPage);
  const hinted = useSettings((s) => s.heroHinted);
  const set = useSettings((s) => s.set);

  const { views, index, position } = hero;
  const pages = views.map((view) => view.key);
  const count = pages.length;

  // The card's width: guessed from the window (Today is one column, at most 640 wide) until measured.
  const [measured, setMeasured] = useState(0);
  const width = measured || Math.min(window.width, 640) - Space.lg * 2;
  const size = Math.min(width - Space.xl, GAUGE_MAX);
  const travel = Math.min(width, 420) * TRAVEL;

  /** The page it rests on, or is heading to; none until the card is there. */
  const target = useSharedValue(-1);
  const start = useSharedValue(0);
  /** Where the finger touched down: Android's pan counts from its activation, the card from the touch. */
  const down = useSharedValue(0);

  // The day just loaded, or the pages changed under the choice (a new plan, calories hidden): the card simply shows it.
  useEffect(() => {
    if (target.get() === index) return;
    target.set(index);
    position.set(index);
  }, [index, target, position]);

  const choose = (next: number) => {
    haptics.tap();
    set({ heroPage: heroChoice(pages, next), heroHinted: true });
  };

  // Once ever, a moment after Today appears (and the arrival has left): the card leans towards the
  // next page and settles back.
  const peek = hint && !hinted && saved === null && count > 1 && !reduced;
  useEffect(() => {
    if (!peek) return;
    const timer = setTimeout(() => {
      position.set(withSequence(withTiming(0.1, { duration: 460, easing: Easing.out(Easing.cubic) }), withSpring(0, Motion.settle)));
      set({ heroHinted: true });
    }, 2000);
    return () => clearTimeout(timer);
  }, [peek, position, set]);

  const pan = Gesture.Pan()
    .enabled(count > 1)
    .activeOffsetX([-10, 10])
    .failOffsetY([-12, 12])
    .onBegin((e) => {
      down.set(e.absoluteX);
    })
    .onStart(() => {
      // From where it is, even mid-landing: the finger catches the page.
      start.set(position.value);
    })
    .onUpdate((e) => {
      position.set(dragPosition(start.value, -(e.absoluteX - down.value) / travel, count));
    })
    .onEnd((e) => {
      const velocity = Math.max(-6, Math.min(6, -e.velocityX / travel));
      const from = target.value;
      const next = snapPage(position.value, velocity, from, count);
      target.set(next);
      position.set(withSpring(next, { ...PAGE_SPRING, velocity }));
      if (next !== from) scheduleOnRN(choose, next);
    });

  // A long press anywhere on the card chooses its rings. Whichever starts first wins: a finger that
  // moves turns the page, one that rests opens the choice.
  const customize = () => {
    haptics.impact();
    router.push('/hero-rings');
  };
  const hold = Gesture.LongPress()
    .minDuration(420)
    .onStart(() => {
      scheduleOnRN(customize);
    });

  // VoiceOver and TalkBack turn the pages as an adjustable value: swipe up or down. The small rings
  // are for the eye; each page reads the others' numbers instead.
  const spoken = views.map((view, i) =>
    [
      nutrient(view.key),
      view.center,
      view.summary.replace(' · ', ', '),
      ...views.filter((other) => other !== view).map((other) => `${nutrient(other.key)} ${barValue(other.progress, locale)}`),
      t('hero.page', { n: i + 1, count }),
    ].join(', '),
  );
  const go = (next: number) => {
    if (next < 0 || next >= count || next === index) return;
    target.set(next);
    position.set(withSpring(next, PAGE_SPRING));
    choose(next);
    // VoiceOver reads an adjustable's new value by itself; TalkBack is told.
    if (Platform.OS === 'android') AccessibilityInfo.announceForAccessibility(spoken[next]!);
  };

  return (
    <GestureDetector gesture={Gesture.Race(pan, hold)}>
      <Animated.View
        onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole={count > 1 ? 'adjustable' : 'summary'}
        accessibilityLabel={t('hero.a11y')}
        aria-valuetext={spoken[index]}
        accessibilityActions={[...(count > 1 ? [{ name: 'increment' }, { name: 'decrement' }] : []), { name: 'customize', label: t('heroRings.title') }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'customize') customize();
          else go(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1));
        }}
        style={{ gap: Space.lg }}>
        {/* The card speaks for its pages (above); TalkBack would otherwise stop on each number too. */}
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ alignItems: 'center' }}>
          <Bloom glow={glow} size={size}>
            {/* A full gauge shines from end to end: kept for a goal reached, a limit passed stays calm. */}
            <Gauge ratios={views.map((view) => (view.over ? Math.min(view.progress.ratio, 0.999) : view.progress.ratio))} colors={views.map((view) => view.color)} position={position} glow={glow} size={size} />
          </Bloom>
          {views.map((view, i) => (
            <Reading key={view.key} view={view} page={i} position={position} size={size} />
          ))}
        </View>
        {count > 1 ? <RingRow views={views} position={position} selected={index} onSelect={go} /> : null}
      </Animated.View>
    </GestureDetector>
  );
}

export interface PageView {
  key: NutrientKey;
  progress: NutrientProgress;
  over: boolean;
  reachedMin: boolean;
  remaining: number;
  /** The gauge's colour: the nutrient's own, the warning once a limit is passed. */
  color: string;
  /** The nutrient's own colour, whatever the day. */
  tint: string;
  formatCenter: (value: number) => string;
  centerLabel: string;
  /** « 16 g restants », said in one piece. */
  center: string;
  summary: string;
}

/** Everything a page says about its nutrient, for the eye and for VoiceOver alike. */
function pageView(
  p: NutrientProgress,
  fresh: boolean,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  locale: 'fr' | 'en',
  tint: string,
  warning: string,
): PageView {
  const key = p.nutrient;
  const isKcal = key === 'kcal';
  const { kind } = p.target;
  const over = p.status === 'over' || (kind !== 'min' && p.consumed > p.target.value);
  const remaining = p.target.value - p.consumed;
  const amount = (value: number) => (isKcal ? `${formatNumber(value, locale)} kcal` : formatAmount(key, value, locale));
  const reachedMin = kind === 'min' && remaining <= 0;
  const formatCenter = (v: number) => (isKcal ? formatNumber(v, locale) : formatAmount(key, v, locale, false));
  const centerLabel = reachedMin
    ? t('status.reached')
    : `${isKcal ? 'kcal' : unitOf(key)} ${over ? t('today.over') : kind === 'min' ? t('status.toGo') : isKcal ? t('today.left') : t('today.leftUnit')}`;
  // « 60 g · repère 25 g », « 1 395 / 1 840 kcal », or the day's budget before the first meal.
  const summary = fresh
    ? t(kind === 'max' ? 'hero.fresh.max' : kind === 'min' ? 'hero.fresh.min' : 'hero.fresh.target', { amount: amount(p.target.value) })
    : isKcal
      ? `${formatNumber(p.consumed, locale)} / ${amount(p.target.value)}`
      : `${amount(p.consumed)} · ${t(kind === 'max' ? 'hero.limit' : 'hero.goal', { amount: amount(p.target.value) })}`;
  return {
    key,
    progress: p,
    over,
    reachedMin,
    remaining,
    color: over && kind !== 'min' ? warning : tint,
    tint,
    formatCenter,
    centerLabel,
    center: reachedMin ? centerLabel : `${formatCenter(Math.abs(remaining))} ${centerLabel}`,
    summary,
  };
}

/**
 * A page's words, in the gauge: the number, what it counts, and the nutrient
 * with its numbers in the opening. They slip away as the page turns, and the
 * next one's arrive from the side the finger pulls them from.
 */
function Reading({ view, page, position, size }: { view: PageView; page: number; position: SharedValue<number>; size: number }) {
  const { nutrient } = useI18n();
  const style = useAnimatedStyle(() => {
    const away = page - position.value;
    return { opacity: Math.max(0, 1 - 2.1 * Math.abs(away)), transform: [{ translateX: away * 72 }, { scale: 1 - 0.08 * Math.min(1, Math.abs(away)) }] };
  });
  const length = view.formatCenter(Math.abs(view.remaining)).length;
  const fontSize = Math.round(size * (length <= 3 ? 0.28 : length === 4 ? 0.245 : 0.21));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center' }, style]}>
      <View style={{ height: size * 0.68, paddingTop: size * 0.1, alignItems: 'center', justifyContent: 'center' }}>
        {view.reachedMin ? (
          <View style={{ height: Math.round(size * 0.3), justifyContent: 'center' }}>
            <Check size={size * 0.24} color={view.color} strokeWidth={2.6} />
          </View>
        ) : (
          <AnimatedNumber value={Math.abs(view.remaining)} format={view.formatCenter} maxFontSizeMultiplier={1.1} style={{ fontFamily: Fonts.gauge, fontSize, lineHeight: Math.round(fontSize * 1.08), letterSpacing: -fontSize * 0.05 }} />
        )}
        <Txt variant="label" tone={view.over ? 'warning' : 'secondary'} numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 15 }}>
          {view.centerLabel}
        </Txt>
      </View>
      <View style={{ position: 'absolute', bottom: 0, alignItems: 'center', gap: 1 }}>
        <Row gap={7}>
          <Dot color={view.tint} size={7} />
          <Txt variant="label" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 16 }}>
            {nutrient(view.key)}
          </Txt>
        </Row>
        <Txt variant="caption" tone={view.over ? 'warning' : 'secondary'} numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontVariant: ['tabular-nums'] }}>
          {view.summary}
        </Txt>
      </View>
    </Animated.View>
  );
}

/**
 * Every nutrient of the hero as a small ring, in the pages' order. The one in the gauge sits on
 * a tint of its colour, which slides from cell to cell with the swipe. A tap brings a ring up.
 */
function RingRow({ views, position, selected, onSelect }: { views: PageView[]; position: SharedValue<number>; selected: number; onSelect: (index: number) => void }) {
  return (
    <Card padded={false} glass style={{ flexDirection: 'row', padding: ROW_INSET }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {views.map((view, i) => (
        <SmallRing key={view.key} view={view} page={i} position={position} selected={i === selected} onPress={() => onSelect(i)} />
      ))}
    </Card>
  );
}

function SmallRing({ view, page, position, selected, onPress }: { view: PageView; page: number; position: SharedValue<number>; selected: boolean; onPress: () => void }) {
  const { nutrient } = useI18n();
  const { scheme } = useTheme();
  const shade = useAnimatedStyle(() => ({ opacity: (scheme === 'dark' ? 0.2 : 0.13) * Math.max(0, 1 - Math.abs(position.value - page)) }));
  const value = view.over ? `+${view.formatCenter(Math.abs(view.remaining))}` : view.formatCenter(Math.abs(view.remaining));
  return (
    <Pressy haptic={false} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }} style={{ flex: 1, alignItems: 'center', gap: 6, paddingTop: Space.md, paddingBottom: Space.sm + 2, paddingHorizontal: 2 }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: view.tint, borderRadius: CELL_RADIUS, borderCurve: 'continuous' }, shade]} />
      <Ring progress={view.progress.ratio} size={SMALL} stroke={3.5} color={view.color}>
        {view.reachedMin ? (
          <Check size={17} color={view.color} strokeWidth={3} />
        ) : (
          <Txt variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} tone={view.over ? 'warning' : 'primary'} style={{ fontSize: 12, letterSpacing: -0.3, maxWidth: SMALL - 11, textAlign: 'center' }}>
            {value}
          </Txt>
        )}
      </Ring>
      <Txt numberOfLines={2} tone={selected ? 'primary' : 'secondary'} style={{ fontSize: 11, lineHeight: 13, fontWeight: selected ? '600' : '400', textAlign: 'center' }}>
        {nutrient(view.key)}
      </Txt>
    </Pressy>
  );
}

const SMALL = 42;
/** The row's cells round off concentrically with their card. */
const ROW_INSET = 6;
const CELL_RADIUS = Radius.xl - ROW_INSET;

/** The gauge with its reward: a halo of the accent blooms behind it and it swells a hair, then both settle. */
function Bloom({ glow, size, children }: { glow?: SharedValue<number>; size: number; children: ReactNode }) {
  const { colors, scheme } = useTheme();
  const halo = size * 1.5;
  const bloom = useAnimatedStyle(() => {
    const g = glow?.value ?? 0;
    return { opacity: g, transform: [{ scale: 0.55 + 0.45 * g }] };
  });
  const swell = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.03 * (glow?.value ?? 0) }] }));
  if (!glow) return children;
  return (
    <View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (size - halo) / 2, top: (size - halo) / 2, width: halo, height: halo }, bloom]}>
        {/* The dark accent is brighter: a lighter touch there. */}
        <Glow color={colors.accent} size={halo} opacity={scheme === 'dark' ? 0.36 : 0.5} />
      </Animated.View>
      <Animated.View style={swell}>{children}</Animated.View>
    </View>
  );
}

/** « 65 / 120 g », « 1 395 / 1 840 ». */
function barValue(p: NutrientProgress, locale: 'fr' | 'en'): string {
  return p.nutrient === 'kcal'
    ? `${formatNumber(p.consumed, locale)} / ${formatNumber(p.target.value, locale)}`
    : `${formatAmount(p.nutrient, p.consumed, locale, false)} / ${formatAmount(p.nutrient, p.target.value, locale)}`;
}
