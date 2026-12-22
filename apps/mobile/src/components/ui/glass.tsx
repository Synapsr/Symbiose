import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';

const LIQUID = isLiquidGlassAvailable();

/**
 * The material of a floating button, filling its parent: Liquid Glass on
 * iOS 26, `color` elsewhere. `dark` for glass over a photo, whatever the scheme.
 */
export function GlassFill({ radius, color, dark = false }: { radius: number; color: string; dark?: boolean }) {
  const shape = [StyleSheet.absoluteFill, { borderRadius: radius }];
  if (LIQUID) return <GlassView pointerEvents="none" colorScheme={dark ? 'dark' : 'auto'} style={shape} />;
  return <View pointerEvents="none" style={[shape, { backgroundColor: color }]} />;
}
