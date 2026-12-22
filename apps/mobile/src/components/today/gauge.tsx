import { useEffect } from 'react';
import { Platform, processColor, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedProps, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Fine ticks on three quarters of a circle, open at the bottom for the nutrient's name. */
const COUNT = 73;
const TICKS = Array.from({ length: COUNT }, (_, i) => {
  const angle = ((135 + (270 * i) / (COUNT - 1)) * Math.PI) / 180;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

/** The gauge at its widest. */
export const GAUGE_MAX = 300;
/** What a tick can grow outwards from the circle, its round end included. */
const REACH = 34;
/** How much of its square the gauge fills: nothing is drawn under the opening. */
const HEIGHT = 0.87;

/** The unlit ticks, then the lit ones from the oldest to the freshest: the light trails behind the tip. */
type Light = 'off' | 'far' | 'near' | 'tip';

/**
 * One light's ticks as a path, for a gauge filled to `filled` (0 to 1). They
 * all rise around the tip, like something alive under a touch: high where the
 * light arrives, a hair ahead of it.
 */
function ticksPath(light: Light, filled: number, bloom: number, center: number, radius: number): string {
  'worklet';
  const tip = filled * (COUNT - 1);
  let d = '';
  for (let i = 0; i < COUNT; i++) {
    const behind = tip - i;
    const lit = filled > 0.001 && behind >= 0;
    const mine: Light = !lit ? 'off' : filled >= 1 || behind < 7 ? 'tip' : behind < 18 ? 'near' : 'far';
    if (mine !== light) continue;
    const crest = Math.exp(-(behind * behind) / 14);
    const length = lit ? 13 + 14 * crest + 5 * bloom : 7 + 9 * crest;
    const { x, y } = TICKS[i]!;
    d += `M${(center + x * radius).toFixed(2)} ${(center + y * radius).toFixed(2)}L${(center + x * (radius + length)).toFixed(2)} ${(center + y * (radius + length)).toFixed(2)}`;
  }
  return d || 'M0 0';
}

/** An animated `stroke`: react-native-svg takes a colour on phones, only its own colour object in a browser. */
function paint(color: string): string {
  'worklet';
  return Platform.OS === 'web' ? ({ type: 0, payload: processColor(color) } as unknown as string) : color;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * The day's instrument: ticks light up as the day fills, in the nutrient's
 * colour. There is one gauge for every nutrient of the hero: as `position`
 * (in pages) goes from one to the next, the same light slides to the other's
 * value and melts into its colour. `ratios` and `colors` are in the pages' order.
 */
export function Gauge({ ratios, colors, position, glow, size }: { ratios: number[]; colors: string[]; position: SharedValue<number>; glow?: SharedValue<number>; size: number }) {
  const theme = useTheme();
  const center = size / 2;
  const radius = center - REACH;

  // Fills on the way in, then follows each meal. A string: the array is a new one at every render.
  const targets = ratios.map((ratio) => Math.max(0, Math.min(ratio, 1)).toFixed(4)).join(' ');
  const from = useSharedValue<number[]>([]);
  const to = useSharedValue<number[]>([]);
  const fill = useSharedValue(0);
  useEffect(() => {
    const before = to.get();
    const start = from.get();
    const at = fill.get();
    from.set(before.map((value, i) => (start[i] ?? 0) + (value - (start[i] ?? 0)) * at));
    to.set(targets.split(' ').map(Number));
    fill.set(0);
    fill.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [targets, from, to, fill]);

  const last = ratios.length - 1;
  /** What the gauge shows now, in between two pages too. */
  const filled = useDerivedValue(() => {
    const ratio = (page: number) => (from.value[page] ?? 0) + ((to.value[page] ?? 0) - (from.value[page] ?? 0)) * fill.value;
    const at = Math.max(0, Math.min(position.value, last));
    const page = Math.floor(at);
    return ratio(page) + (ratio(Math.min(page + 1, last)) - ratio(page)) * (at - page);
  });
  const pages = colors.map((_, i) => i);
  const stroke = useDerivedValue(() => (last > 0 ? interpolateColor(position.value, pages, colors) : (colors[0] ?? theme.colors.accent)));
  const bloom = useDerivedValue(() => glow?.value ?? 0);
  // Each one reads the shared values itself: read through a shared helper, they wouldn't redraw it.
  const off = useAnimatedProps(() => ({ d: ticksPath('off', filled.value, bloom.value, center, radius) }));
  const far = useAnimatedProps(() => ({ d: ticksPath('far', filled.value, bloom.value, center, radius), stroke: paint(stroke.value) }));
  const near = useAnimatedProps(() => ({ d: ticksPath('near', filled.value, bloom.value, center, radius), stroke: paint(stroke.value) }));
  const tip = useAnimatedProps(() => ({ d: ticksPath('tip', filled.value, bloom.value, center, radius), stroke: paint(stroke.value) }));

  const lit = { strokeWidth: 3.2, strokeLinecap: 'round', fill: 'none' } as const;
  return (
    <View style={{ width: size, height: size * HEIGHT }} pointerEvents="none">
      <Svg width={size} height={size * HEIGHT}>
        <AnimatedPath animatedProps={off} stroke={theme.colors.track} {...lit} />
        <AnimatedPath animatedProps={far} strokeOpacity={0.45} {...lit} />
        <AnimatedPath animatedProps={near} strokeOpacity={0.72} {...lit} />
        {/* The freshest ticks shine a little around them. */}
        <AnimatedPath animatedProps={tip} strokeOpacity={theme.scheme === 'dark' ? 0.2 : 0.13} {...lit} strokeWidth={10} />
        <AnimatedPath animatedProps={tip} {...lit} />
      </Svg>
    </View>
  );
}
