import type { RecapKind, RecapRef } from '@symbiose/shared';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import type { RecapPage } from '@/lib/recap-logic';

export type Gradient = readonly [string, string];

/** A recap's own light: its milestone's, deep enough for small white text, or a blue-green for the 15 days that go by. */
export const RECAP_GRADIENTS: Record<RecapKind, Gradient> = {
  streak: ['#D96A0B', '#93300A'],
  days: ['#12876B', '#07493F'],
  cravings: ['#7A66E8', '#3D2A9E'],
  every: ['#0F7F9C', '#123B6B'],
};

/** One light per page, deep enough for white text: the story changes colour as it goes. */
export const PAGE_GRADIENTS: Record<Exclude<RecapPage, 'intro' | 'end'>, Gradient> = {
  meals: ['#D4503A', '#7C1D3A'],
  foods: ['#5C8A1E', '#25480F'],
  dish: ['#B8630C', '#6E2D08'],
  rhythm: ['#4F63E0', '#252A78'],
  strength: ['#0F8791', '#0A3F5C'],
  shift: ['#CF3F7F', '#6E2168'],
  beside: ['#7A66E8', '#3D2A9E'],
  photos: ['#33333A', '#0E0E10'],
};

/** The light behind a page or a card, with the two soft discs of the milestone's card. Fills its parent. */
export function GradientFill({ colors: [from, to] }: { colors: Gradient }) {
  const id = `recap${from.slice(1)}${to.slice(1)}`;
  return (
    // The view fills the card; an iPhone would take the card's padding off the Svg's own 100%.
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
        <Circle cx="88%" cy="12%" r="30%" fill="#FFFFFF" fillOpacity={0.07} />
        <Circle cx="6%" cy="96%" r="26%" fill="#FFFFFF" fillOpacity={0.05} />
      </Svg>
    </View>
  );
}

/** « Tes 50 premiers jours », « Jours 31 à 45 », and the days it covers. */
export function useRecapWords() {
  const { t, plural, locale } = useI18n();
  return {
    title: (recap: RecapRef) => (recap.kind === 'every' ? t('recap.title.every', { from: recap.value - recap.days + 1, to: recap.value }) : plural(`recap.title.${recap.kind}`, recap.value)),
    dates: (recap: RecapRef, month: 'long' | 'short' = 'long') => `${formatDate(recap.from, locale, { day: 'numeric', month })} – ${formatDate(recap.to, locale, { day: 'numeric', month })}`,
  };
}
