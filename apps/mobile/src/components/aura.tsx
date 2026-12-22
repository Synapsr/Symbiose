import type { NutrientKey } from '@symbiose/shared';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { auraPartner, nutrientLight, useTheme } from '@/theme';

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
  const w = width / SCALE;
  const h = depth / SCALE;
  // On a wide screen the light stays around the column.
  const r = Math.min(w, 160);
  const id = `aura-${nutrient}-${scheme}-${depth}`;
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: w, height: h, transformOrigin: 'top left', transform: [{ scale: SCALE }] }, style]}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={`${id}-a`} gradientUnits="userSpaceOnUse" cx={w / 2 + r * 0.14} cy={h * 0.42} rx={r * 0.82} ry={h * 0.56}>
            <Stop offset="0" stopColor={nutrientLight(nutrient, scheme)} stopOpacity={dark ? 0.42 : 0.3} />
            <Stop offset="0.5" stopColor={nutrientLight(nutrient, scheme)} stopOpacity={dark ? 0.17 : 0.13} />
            <Stop offset="1" stopColor={nutrientLight(nutrient, scheme)} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}-b`} gradientUnits="userSpaceOnUse" cx={w / 2 - r * 0.42} cy={h * 0.06} rx={r * 0.7} ry={h * 0.42}>
            <Stop offset="0" stopColor={auraPartner(nutrient)} stopOpacity={dark ? 0.3 : 0.26} />
            <Stop offset="0.5" stopColor={auraPartner(nutrient)} stopOpacity={dark ? 0.12 : 0.11} />
            <Stop offset="1" stopColor={auraPartner(nutrient)} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${id}-b)`} />
        <Rect width={w} height={h} fill={`url(#${id}-a)`} />
      </Svg>
    </Animated.View>
  );
}
