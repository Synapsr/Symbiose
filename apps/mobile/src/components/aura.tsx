import type { NutrientKey } from '@symbiose/shared';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { FALLOFF } from '@/components/ui/horizon';
import { nutrientAura, useTheme } from '@/theme';

/** Drawn this much smaller and stretched: a blur has no detail to lose, and a full-size one weighs megabytes. */
const SCALE = 4;

/**
 * The light at the top of a page. On Today it is the nutrient in the gauge that
 * colours everything from behind the greeting to the small rings, and hands
 * over to the next one's as the gauge turns (`position`, in pages). It says
 * which nutrient is shown, never how the day is going: past a limit, only the
 * gauge changes colour. Elsewhere it is one still light, `depth` points deep.
 * First in the page's content, so it scrolls away with it; `top` lifts it
 * under the status bar, `inset` takes it out of the page's margins.
 */
export function Aura({ nutrients, position, top = 0, inset = 0, depth = 660 }: { nutrients: NutrientKey[]; position?: SharedValue<number>; top?: number; inset?: number; depth?: number }) {
  const { width } = useWindowDimensions();
  const still = useSharedValue(0);
  return (
    <Animated.View entering={FadeIn.duration(700)} pointerEvents="none" style={{ position: 'absolute', top, left: -inset, right: -inset, height: depth, alignItems: 'center' }}>
      <View style={{ width, height: depth }}>
        {nutrients.map((nutrient, page) => (
          <Light key={nutrient} nutrient={nutrient} page={page} position={position ?? still} width={width} depth={depth} />
        ))}
      </View>
    </Animated.View>
  );
}

function Light({ nutrient, page, position, width, depth }: { nutrient: NutrientKey; page: number; position: SharedValue<number>; width: number; depth: number }) {
  const { scheme } = useTheme();
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(position.value - page)) }));
  const dark = scheme === 'dark';
  // Rounded up: a fraction of a point would leave a line of page at the edge.
  const w = Math.ceil(width / SCALE);
  const h = depth / SCALE;
  // On a wide screen the light stays around the column.
  const r = Math.min(w, 160);
  const id = `aura-${nutrient}-${scheme}`;
  const { mid, deep } = nutrientAura(nutrient);
  // Its depth from the top corner, itself from the other side, and a heart that keeps it from being a wash.
  const glows = [
    { color: deep, cx: w / 2 - r * 0.42, cy: 0, rx: r * 1.05, ry: h * 0.62, opacity: dark ? 0.55 : 0.36 },
    { color: mid, cx: w / 2 + r * 0.46, cy: h * 0.2, rx: r * 0.92, ry: h * 0.62, opacity: dark ? 0.52 : 0.4 },
    { color: mid, cx: w / 2 + r * 0.56, cy: h * 0.02, rx: r * 0.52, ry: h * 0.24, opacity: dark ? 0.5 : 0.42 },
  ];
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: w, height: h, transformOrigin: 'top left', transform: [{ scale: SCALE }] }, style]}>
      <Svg width={w} height={h}>
        <Defs>
          {glows.map(({ color, opacity }, i) => (
            <RadialGradient key={i} id={`${id}-${i}`} cx="50%" cy="50%" r="50%">
              {FALLOFF.map(([offset, share]) => (
                <Stop key={offset} offset={offset} stopColor={color} stopOpacity={share * opacity} />
              ))}
            </RadialGradient>
          ))}
        </Defs>
        {glows.map(({ cx, cy, rx, ry }, i) => (
          <Ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id}-${i})`} />
        ))}
      </Svg>
    </Animated.View>
  );
}
