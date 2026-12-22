import type { MilestoneFamily } from '@symbiose/shared';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

import { NIGHT } from '@/theme';

/**
 * A light behind the horizon: nearly white at its `core`, its own colour
 * around (`mid`), and far out a colour further along the spectrum (`deep`),
 * before the night. Two colours that are neighbours stay vivid where they
 * meet; the night is what gives them their depth.
 */
export interface HorizonLight {
  core: string;
  mid: string;
  deep: string;
}

/** Each family of milestones and its recap; `every` for the 15 days that go by. */
export const MOMENT_LIGHTS: Record<MilestoneFamily | 'every', HorizonLight> = {
  streak: { core: '#FFEBC4', mid: '#FF8A1F', deep: '#D3134F' },
  days: { core: '#D9FFF0', mid: '#0FE39A', deep: '#007C9E' },
  cravings: { core: '#EBDDFF', mid: '#9A5BFF', deep: '#3A2BF0' },
  every: { core: '#D5EBFF', mid: '#3E9BFF', deep: '#3A2BF0' },
};

/** Fades like a light does: fast at first, then on and on, with no edge. */
export const FALLOFF = [
  [0, 1],
  [0.2, 0.78],
  [0.4, 0.45],
  [0.6, 0.2],
  [0.8, 0.06],
  [1, 0],
] as const;

/** Drawn this much smaller and stretched: a glow has no detail to lose, and a full-size one weighs megabytes. */
const SCALE = 4;

/** The planet's curve: the highest point of its edge is `top` down the box, in the middle. */
const radius = (width: number) => {
  'worklet';
  return width * 2.1;
};
const edge = (x: number, width: number, height: number, top: number) => {
  'worklet';
  const r = radius(width);
  return height * top + r - Math.sqrt(r * r - (x - width / 2) ** 2);
};

/** Three glows, one in the other, around (`x`, `y`), for a box of `width` × `height`. */
function Glows({ id, light, x, y, width, height }: { id: string; light: HorizonLight; x: number; y: number; width: number; height: number }) {
  const glows = [
    { color: light.deep, rx: width * 1.4, ry: height * 0.92, opacity: 0.88 },
    { color: light.mid, rx: width * 0.9, ry: height * 0.32, opacity: 0.95 },
    { color: light.core, rx: width * 0.42, ry: height * 0.085, opacity: 1 },
  ];
  return (
    <>
      <Defs>
        {glows.map(({ color, opacity }, i) => (
          <RadialGradient key={i} id={`${id}-${i}`} cx="50%" cy="50%" r="50%">
            {FALLOFF.map(([offset, share]) => (
              <Stop key={offset} offset={offset} stopColor={color} stopOpacity={share * opacity} />
            ))}
          </RadialGradient>
        ))}
      </Defs>
      {glows.map(({ rx, ry }, i) => (
        <Ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${id}-${i})`} />
      ))}
    </>
  );
}

/** What the planet, a circle of radius `r` around (`cx`, `cy`), catches of the light behind (`x`, `y`): a glow over its edge, and the edge itself, bright as a wire. */
function Lit({ id, light, x, y, cx, cy, r, width }: { id: string; light: HorizonLight; x: number; y: number; cx: number; cy: number; r: number; width: number }) {
  const catches = [
    { color: light.deep, reach: width * 0.8, opacity: 0.5 },
    { color: light.mid, reach: width * 0.3, opacity: 0.4 },
    { color: light.core, reach: width * 0.62, opacity: 1 },
  ];
  const [far, near, wire] = catches.map((_, i) => `url(#${id}-${i})`);
  return (
    <>
      <Defs>
        {catches.map(({ color, reach, opacity }, i) => (
          <RadialGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" cx={x} cy={y} r={reach}>
            {FALLOFF.map(([offset, share]) => (
              <Stop key={offset} offset={offset} stopColor={color} stopOpacity={share * opacity} />
            ))}
          </RadialGradient>
        ))}
      </Defs>
      <Circle cx={cx} cy={cy} r={r} fill={far} />
      <Circle cx={cx} cy={cy} r={r} fill={near} />
      <Circle cx={cx} cy={cy} r={r} fill="none" stroke={wire} strokeWidth={width / 260} />
    </>
  );
}

/** The whole picture, inside an `<Svg>` of `width` × `height`: the night, the light at `x`, the planet in front. */
export function HorizonDrawing({ light, width, height, x = 0.5, top = 0.88 }: { light: HorizonLight; width: number; height: number; x?: number; top?: number }) {
  const id = `horizon${light.mid.slice(1)}${Math.round(width)}x${Math.round(height)}`;
  const r = radius(width);
  const at = { x: width * x, y: edge(width * x, width, height, top), width };
  const planet = { cx: width / 2, cy: height * top + r, r };
  return (
    <>
      <Rect width={width} height={height} fill={NIGHT.bg} />
      <Glows id={id} light={light} height={height} {...at} />
      <Circle {...planet} fill={NIGHT.bg} />
      <Lit id={`${id}-lit`} light={light} {...at} {...planet} />
    </>
  );
}

/** The same, still, filling its parent: a card, a banner. `width` × `height` is about its size, for the proportions. */
export function Horizon({ width, height, ...props }: { light: HorizonLight; width: number; height: number; x?: number; top?: number }) {
  return (
    // The view fills the card; an iPhone would take the card's padding off the Svg's own 100%.
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice">
        <HorizonDrawing width={width} height={height} {...props} />
      </Svg>
    </View>
  );
}

/**
 * The same, full screen and alive: the light rises, breathes, and travels
 * along the horizon to `x` (0 to 1) as the story goes, one colour melting
 * into the next.
 */
export function Skyline({ light, x, width, height, top = 0.92 }: { light: HorizonLight; x: number; width: number; height: number; top?: number }) {
  const reduced = useReducedMotion();
  const at = useSharedValue(x);
  const risen = useSharedValue(reduced ? 1 : 0);
  const breath = useSharedValue(0);
  useEffect(() => {
    at.set(withTiming(x, { duration: 1100, easing: Easing.inOut(Easing.cubic) }));
  }, [at, x]);
  useEffect(() => {
    risen.set(withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }));
    breath.set(withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [risen, breath]);
  // Room for the widest glow, around the light in its middle.
  const w = (width * 2.8) / SCALE;
  const h = (height * 1.84) / SCALE;
  const style = useAnimatedStyle(() => {
    const cx = at.value * width;
    return {
      opacity: 0.25 + 0.75 * risen.value,
      transform: [
        { translateX: cx - w / 2 },
        { translateY: edge(cx, width, height, top) + (1 - risen.value) * height * 0.16 - h / 2 },
        { scale: SCALE * (1 + 0.07 * breath.value) },
      ],
    };
  });
  // The planet is round: turned around its centre, only the light on its edge moves.
  const r = radius(width);
  const wide = width * 2;
  const tall = height * (1 - top) + width * 0.3;
  const turn = useAnimatedStyle(() => ({ opacity: risen.value, transform: [{ rotate: `${Math.asin(((at.value - 0.5) * width) / r)}rad` }] }));
  const melt = { entering: FadeIn.duration(900), exiting: FadeOut.duration(900), style: StyleSheet.absoluteFill };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: NIGHT.bg, overflow: 'hidden' }]}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: w, height: h }, style]}>
        <Animated.View key={light.mid} {...melt}>
          <Svg width={w} height={h}>
            <Glows id={`sky${light.mid.slice(1)}`} light={light} x={w / 2} y={h / 2} width={width / SCALE} height={height / SCALE} />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Circle cx={width / 2} cy={height * top + r} r={r} fill={NIGHT.bg} />
      </Svg>
      <Animated.View style={[{ position: 'absolute', left: (width - wide) / 2, top: height * top - 2, width: wide, height: tall, transformOrigin: [wide / 2, r + 2, 0] }, turn]}>
        <Animated.View key={light.mid} {...melt}>
          <Svg width={wide} height={tall}>
            <Lit id={`lit${light.mid.slice(1)}`} light={light} x={wide / 2} y={2} cx={wide / 2} cy={r + 2} r={r} width={width} />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
