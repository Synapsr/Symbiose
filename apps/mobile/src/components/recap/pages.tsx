import type { Recap } from '@symbiose/shared';
import { Image } from 'expo-image';
import { Activity, GlassWater, Sparkles } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { AnimatedNumber, Row, Txt } from '@/components/ui';
import { BOURGEON, bourgeonPath } from '@/components/ui/bourgeon-path';
import { useI18n } from '@/i18n';
import { formatAmount, formatClockTime, formatLiters, formatNumber, formatSleep } from '@/lib/format';
import type { RecapPage } from '@/lib/recap-logic';
import { useApi } from '@/lib/session';
import { Radius, Space } from '@/theme';

import { useRecapWords } from './look';

const WHITE = '#FFFFFF';
const SOFT = 'rgba(255,255,255,0.78)';
const VEIL = 'rgba(255,255,255,0.16)';

/** Fewer foods than this isn't variety: it's said another way. */
const VARIED = 15;
/** As many dots as days stay readable up to here; a bar takes over. */
const MAX_DOTS = 70;

/** Each part of a page comes in after the one before. */
const after = (step: number) => FadeInDown.delay(120 + step * 140).duration(420);

function Lead({ children }: { children: string }) {
  return (
    <Animated.View entering={after(0)}>
      <Txt variant="accent" color={SOFT} style={{ fontSize: 24, lineHeight: 31, textAlign: 'center' }}>
        {children}
      </Txt>
    </Animated.View>
  );
}

function Line({ step, children }: { step: number; children: string }) {
  return (
    <Animated.View entering={after(step)} style={{ maxWidth: 340 }}>
      <Txt color={SOFT} style={{ fontSize: 18, lineHeight: 25, textAlign: 'center' }}>
        {children}
      </Txt>
    </Animated.View>
  );
}

function Name({ step, children }: { step: number; children: string }) {
  return (
    <Animated.View entering={after(step)} style={{ alignSelf: 'stretch' }}>
      <Txt variant="title" color={WHITE} numberOfLines={3} style={{ fontSize: 36, lineHeight: 43, textAlign: 'center' }}>
        {children}
      </Txt>
    </Animated.View>
  );
}

/** A number that counts up once its page is in front. */
function CountUp({ to, fontSize = 112 }: { to: number; fontSize?: number }) {
  const { locale } = useI18n();
  const [value, setValue] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setValue(to), 260);
    return () => clearTimeout(timer);
  }, [to]);
  return (
    <AnimatedNumber
      value={value}
      format={(n) => formatNumber(Math.round(n), locale)}
      color={WHITE}
      style={{ fontSize, lineHeight: Math.round(fontSize * 1.14), letterSpacing: -3, textAlign: 'center' }}
    />
  );
}

/** A bar of light filling to `share` of its box, upwards or to the right. */
function Fill({ share, delay = 0, vertical = false, color = WHITE }: { share: number; delay?: number; vertical?: boolean; color?: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(300 + delay, withTiming(share, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [p, share, delay]);
  const style = useAnimatedStyle(() => (vertical ? { height: `${p.value * 100}%` } : { width: `${p.value * 100}%` }));
  return <Animated.View style={[{ backgroundColor: color, borderRadius: Radius.pill }, vertical ? { width: '100%' } : { height: '100%' }, style]} />;
}

function Photo({ id, size, radius, empty = VEIL }: { id: string; size: number; radius: number; empty?: string }) {
  const api = useApi();
  return <Image source={{ uri: api.photoUrl(id), headers: api.authHeaders }} style={{ width: size, height: size, borderRadius: radius, backgroundColor: empty }} contentFit="cover" transition={200} />;
}

const LOGO = bourgeonPath(BOURGEON.c1x, BOURGEON.c1y, BOURGEON.r1, BOURGEON.c2x, BOURGEON.c2y, BOURGEON.r2, BOURGEON.rf);

function Intro({ recap }: { recap: Recap }) {
  const { t } = useI18n();
  const words = useRecapWords();
  return (
    <>
      <Animated.View entering={ZoomIn.delay(80).springify().damping(13).stiffness(160)}>
        <Svg width={104} height={104} viewBox="0 0 100 100">
          <Path d={LOGO} fill={WHITE} />
        </Svg>
      </Animated.View>
      <Lead>{t('recap.name')}</Lead>
      <Animated.View entering={after(1)} style={{ alignSelf: 'stretch' }}>
        <Txt variant="display" color={WHITE} style={{ fontSize: 46, lineHeight: 53, textAlign: 'center' }}>
          {words.title(recap)}
        </Txt>
      </Animated.View>
      <Line step={2}>{words.dates(recap)}</Line>
      <Animated.View entering={FadeIn.delay(1100).duration(500)} style={{ marginTop: Space.xxxl, alignItems: 'center', gap: 4 }}>
        <Txt variant="accent" color={WHITE} style={{ fontSize: 24, lineHeight: 31 }}>
          {t('recap.intro.line')}
        </Txt>
        <Txt variant="caption" color={SOFT}>
          {t('recap.intro.hint')}
        </Txt>
      </Animated.View>
    </>
  );
}

function Meals({ recap }: { recap: Recap }) {
  const { t, plural } = useI18n();
  return (
    <>
      <Lead>{t('recap.meals.lead')}</Lead>
      <Animated.View entering={after(1)} style={{ alignItems: 'center' }}>
        <CountUp to={recap.meals} fontSize={132} />
        <Txt variant="title" color={WHITE} style={{ fontSize: 34, lineHeight: 41 }}>
          {plural('recap.meals.unit', recap.meals)}
        </Txt>
      </Animated.View>
      {recap.foods ? <Line step={3}>{plural(recap.foods >= VARIED ? 'recap.meals.foods' : 'recap.meals.few', recap.foods)}</Line> : null}
    </>
  );
}

function Foods({ recap }: { recap: Recap }) {
  const { t, plural, locale } = useI18n();
  const [first, ...others] = recap.topFoods;
  if (!first) return null;
  return (
    <>
      <Lead>{t('recap.foods.lead')}</Lead>
      <Animated.View entering={ZoomIn.delay(260).springify().damping(12).stiffness(170)} style={{ width: 156, height: 156, borderRadius: 78, backgroundColor: VEIL, alignItems: 'center', justifyContent: 'center' }}>
        <Txt style={{ fontSize: 80 }}>{first.emoji || '🍽️'}</Txt>
      </Animated.View>
      <Name step={2}>{first.name}</Name>
      <Line step={3}>{plural('recap.foods.count', first.count)}</Line>
      {others.length ? (
        <Animated.View entering={after(5)} style={{ alignSelf: 'stretch', maxWidth: 380, width: '100%', marginHorizontal: 'auto', marginTop: Space.md, padding: Space.lg, gap: Space.md, borderRadius: Radius.lg, borderCurve: 'continuous', backgroundColor: VEIL }}>
          <Txt variant="caption" color={SOFT}>
            {t('recap.foods.then')}
          </Txt>
          {others.map((food) => (
            <Row key={food.name} gap={Space.md}>
              <Txt style={{ fontSize: 22, width: 30, textAlign: 'center' }}>{food.emoji || '🍽️'}</Txt>
              <Txt variant="label" color={WHITE} numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>
                {food.name}
              </Txt>
              <Txt variant="label" color={SOFT} style={{ fontSize: 16, fontVariant: ['tabular-nums'] }}>
                {`× ${formatNumber(food.count, locale)}`}
              </Txt>
            </Row>
          ))}
        </Animated.View>
      ) : null}
    </>
  );
}

function Dish({ recap: { dish } }: { recap: Recap }) {
  const { t, plural } = useI18n();
  const { width, height } = useWindowDimensions();
  if (!dish) return null;
  const size = Math.min(width * 0.66, height * 0.34, 300);
  return (
    <>
      <Lead>{t('recap.dish.lead')}</Lead>
      <Animated.View entering={ZoomIn.delay(260).springify().damping(13).stiffness(160)}>
        {/* A print, a little askew: white around the photo, like one kept on the fridge. */}
        {dish.photoId ? (
          <View style={{ padding: 10, borderRadius: Radius.lg, borderCurve: 'continuous', backgroundColor: WHITE, transform: [{ rotate: '-3deg' }], boxShadow: '0 18px 40px rgba(0,0,0,0.25)' }}>
            <Photo id={dish.photoId} size={size} radius={Radius.lg - 8} empty="#E4E1DA" />
          </View>
        ) : (
          <View style={{ width: 156, height: 156, borderRadius: 78, backgroundColor: VEIL, alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ fontSize: 80 }}>{dish.emoji || '🍽️'}</Txt>
          </View>
        )}
      </Animated.View>
      <Name step={2}>{dish.title}</Name>
      <Line step={3}>{plural('recap.dish.days', dish.days)}</Line>
    </>
  );
}

const HOUR_MARKS = [0, 6, 12, 18];

function Rhythm({ recap: { rhythm } }: { recap: Recap }) {
  const { t, locale } = useI18n();
  if (!rhythm) return null;
  const { hours, peakHour, regular } = rhythm;
  const most = Math.max(...hours, 1);
  const lit = regular ? Number(regular.time.slice(0, 2)) : peakHour;
  const clock = (time: string) => formatClockTime(time, locale);
  return (
    <>
      <Lead>{t(regular ? 'recap.rhythm.regular' : 'recap.rhythm.peak')}</Lead>
      <Name step={1}>
        {regular ? t(`recap.rhythm.regular.${regular.mealType}`, { time: clock(regular.time) }) : t('recap.rhythm.peakLine', { time: clock(`${String(peakHour).padStart(2, '0')}:00`) })}
      </Name>
      <Animated.View entering={after(3)} style={{ alignSelf: 'stretch', marginTop: Space.xxl, gap: Space.sm }}>
        <Row gap={3} style={{ height: 150, alignItems: 'flex-end' }}>
          {hours.map((count, hour) => (
            <View key={hour} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              {/* An hour without a meal keeps a dot, so the day reads whole. */}
              {count ? <Fill vertical share={Math.max(0.05, count / most)} delay={hour * 24} color={hour === lit ? WHITE : 'rgba(255,255,255,0.42)'} /> : <View style={{ height: 4, borderRadius: 2, backgroundColor: VEIL }} />}
            </View>
          ))}
        </Row>
        <Row gap={0}>
          {HOUR_MARKS.map((hour) => (
            <Txt key={hour} variant="caption" color={SOFT} style={{ flex: 1 }}>
              {clock(`${String(hour).padStart(2, '0')}:00`)}
            </Txt>
          ))}
        </Row>
        <Txt variant="caption" color={SOFT} style={{ textAlign: 'center' }}>
          {t('recap.rhythm.chart')}
        </Txt>
      </Animated.View>
    </>
  );
}

function Strength({ recap: { strength } }: { recap: Recap }) {
  const { t, nutrient } = useI18n();
  if (!strength) return null;
  const { days, logged, kind } = strength;
  return (
    <>
      <Lead>{t('recap.strength.lead')}</Lead>
      <Name step={1}>{nutrient(strength.nutrient)}</Name>
      {logged <= MAX_DOTS ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 10 * 26, marginVertical: Space.md }}>
          {Array.from({ length: logged }, (_, i) => (
            <Animated.View key={i} entering={ZoomIn.delay(420 + i * 16).duration(240)} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: i < days ? WHITE : VEIL }} />
          ))}
        </View>
      ) : (
        <View style={{ alignSelf: 'stretch', height: 22, borderRadius: Radius.pill, backgroundColor: VEIL, overflow: 'hidden', marginVertical: Space.lg }}>
          <Fill share={days / logged} />
        </View>
      )}
      <Animated.View entering={after(4)}>
        <Txt variant="title" color={WHITE} style={{ fontSize: 28, lineHeight: 35, textAlign: 'center' }}>
          {t('recap.strength.of', { days, logged })}
        </Txt>
      </Animated.View>
      <Line step={5}>{t(`recap.strength.${kind}`)}</Line>
    </>
  );
}

function Shift({ recap: { shift } }: { recap: Recap }) {
  const { t, nutrient, locale } = useI18n();
  if (!shift) return null;
  const { before, after: now, since } = shift;
  const most = Math.max(before, now);
  const bars = [
    { label: t(since === 'start' ? 'recap.shift.start' : 'recap.shift.previous'), amount: before, color: 'rgba(255,255,255,0.45)' },
    { label: t(since === 'start' ? 'recap.shift.now' : 'recap.shift.this'), amount: now, color: WHITE },
  ];
  return (
    <>
      <Lead>{t('recap.shift.lead')}</Lead>
      <Name step={1}>{nutrient(shift.nutrient)}</Name>
      <Row gap={Space.xxxl} style={{ marginTop: Space.lg, alignItems: 'flex-end' }}>
        {bars.map((bar, i) => (
          <Animated.View key={bar.label} entering={after(2 + i)} style={{ alignItems: 'center', gap: Space.sm, width: 110 }}>
            <Txt variant="number" color={WHITE} style={{ fontSize: 28 }}>
              {formatAmount(shift.nutrient, bar.amount, locale)}
            </Txt>
            <View style={{ width: 72, height: 200, justifyContent: 'flex-end' }}>
              <View style={{ height: '100%', justifyContent: 'flex-end', borderRadius: Radius.md, overflow: 'hidden' }}>
                <Fill vertical share={Math.max(0.06, bar.amount / most)} delay={300 + i * 300} color={bar.color} />
              </View>
            </View>
            <Txt variant="label" color={SOFT}>
              {bar.label}
            </Txt>
          </Animated.View>
        ))}
      </Row>
      <Line step={5}>{t('recap.shift.line')}</Line>
    </>
  );
}

function Beside({ recap }: { recap: Recap }) {
  const { t, plural, locale } = useI18n();
  const { cravingsResisted, activity, waterMl } = recap;
  const rows: { icon: ReactNode; value: string; label: string }[] = [];
  if (cravingsResisted) rows.push({ icon: <Sparkles size={26} color={WHITE} fill={WHITE} />, value: formatNumber(cravingsResisted, locale), label: plural('recap.beside.cravings', cravingsResisted) });
  if (activity) rows.push({ icon: <Activity size={26} color={WHITE} />, value: formatSleep(activity.minutes, locale), label: plural('recap.beside.sessions', activity.sessions) });
  // Over a fortnight, the decilitres don't matter.
  if (waterMl) rows.push({ icon: <GlassWater size={26} color={WHITE} />, value: formatLiters(waterMl >= 10_000 ? Math.round(waterMl / 1000) * 1000 : waterMl, locale), label: t('recap.beside.water') });
  return (
    <>
      <Lead>{t('recap.beside.lead')}</Lead>
      <View style={{ alignSelf: 'stretch', gap: Space.md, marginTop: Space.md }}>
        {rows.map((row, i) => (
          <Animated.View key={row.label} entering={after(1 + i * 1.6)} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.lg, padding: Space.xl, borderRadius: Radius.xl, borderCurve: 'continuous', backgroundColor: VEIL }}>
            {row.icon}
            <View style={{ flex: 1 }}>
              <Txt variant="display" color={WHITE} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 44, lineHeight: 52 }}>
                {row.value}
              </Txt>
              <Txt color={SOFT} style={{ fontSize: 17, lineHeight: 23 }}>
                {row.label}
              </Txt>
            </View>
          </Animated.View>
        ))}
      </View>
    </>
  );
}

function Photos({ recap }: { recap: Recap }) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  // Whole rows only: 4 in a square, 6 or 9 three by three.
  const across = recap.photos.length < 6 ? 2 : 3;
  const shown = recap.photos.slice(0, Math.floor(recap.photos.length / across) * across);
  const size = Math.floor((Math.min(width - Space.xxl * 2, height * 0.5, 420) - (across - 1) * 8) / across);
  return (
    <>
      <Lead>{t('recap.photos.lead')}</Lead>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: across * size + (across - 1) * 8, marginTop: Space.md }}>
        {shown.map((id, i) => (
          <Animated.View key={id} entering={ZoomIn.delay(220 + i * 90).springify().damping(15).stiffness(170)}>
            <Photo id={id} size={size} radius={Radius.md} />
          </Animated.View>
        ))}
      </View>
      <Line step={7}>{t('recap.photos.line')}</Line>
    </>
  );
}

/** Every page but the last, which has its card and its buttons (`app/recap.tsx`). */
export function RecapPageBody({ page, recap }: { page: Exclude<RecapPage, 'end'>; recap: Recap }) {
  switch (page) {
    case 'intro':
      return <Intro recap={recap} />;
    case 'meals':
      return <Meals recap={recap} />;
    case 'foods':
      return <Foods recap={recap} />;
    case 'dish':
      return <Dish recap={recap} />;
    case 'rhythm':
      return <Rhythm recap={recap} />;
    case 'strength':
      return <Strength recap={recap} />;
    case 'shift':
      return <Shift recap={recap} />;
    case 'beside':
      return <Beside recap={recap} />;
    case 'photos':
      return <Photos recap={recap} />;
  }
}
