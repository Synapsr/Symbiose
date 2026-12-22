import type { NutrientKey, Verdict } from '@symbiose/shared';
import { createContext, use } from 'react';
import { useColorScheme } from 'react-native';

const light = {
  bg: '#F2F5F5',
  surface: '#FFFFFF',
  surface2: '#E7ECEC',
  /** A surface that lets the light of Today through (`Aura`). */
  glass: 'rgba(255,255,255,0.78)',
  text: '#0B1214',
  text2: '#4A565A',
  text3: '#8B979A',
  /** What is still to fill on a gauge, a ring or a bar. */
  track: 'rgba(11,18,20,0.12)',
  border: 'rgba(11,18,20,0.07)',
  /** What is alive: progress, rings, focus, success. Plain actions use the ink (`inverted`). */
  accent: '#0F7663',
  /** Accent-coloured text and small glyphs. The same value as `accent`, which passes AA on every surface. */
  accentText: '#0F7663',
  accentSoft: '#E6F2EE',
  /** Text and icons on an accent background. */
  onAccent: '#FFFFFF',
  warning: '#E8890C',
  warningSoft: '#FCEFD9',
  danger: '#E5484D',
  inverted: '#0B1214',
  onInverted: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.4)',
};

const dark: typeof light = {
  bg: '#06090A',
  surface: '#111617',
  surface2: '#1D2425',
  glass: 'rgba(255,255,255,0.07)',
  text: '#F1F6F5',
  text2: '#A6B2B4',
  text3: '#5C696C',
  track: 'rgba(255,255,255,0.15)',
  border: 'rgba(255,255,255,0.08)',
  accent: '#5FD6B4',
  accentText: '#5FD6B4',
  accentSoft: '#122C27',
  onAccent: '#06090A',
  warning: '#FFB224',
  warningSoft: '#3A2A0E',
  danger: '#FF6369',
  inverted: '#F1F6F5',
  onInverted: '#06090A',
  overlay: 'rgba(0,0,0,0.6)',
};

export type Palette = typeof light;

/** The night palette whatever the scheme, for surfaces that are always dark (the camera). */
export const NIGHT: Palette = dark;

/** One color per nutrient, used consistently in rings, bars and chips. */
export const NUTRIENT_COLORS: Record<NutrientKey, string> = {
  kcal: '#139478',
  protein: '#FF7A59',
  carbs: '#F2B23A',
  fat: '#4F8EF7',
  sugar: '#EC5FA0',
  addedSugar: '#D23C86',
  satFat: '#7C9FD8',
  fiber: '#3FB27F',
  sodium: '#9B7CF4',
};

/** The same colours as light in the dark, where the gauge glows. */
const NUTRIENT_LIGHTS: Record<NutrientKey, string> = {
  kcal: dark.accent,
  protein: '#FF8A6B',
  carbs: '#FFC350',
  fat: '#6FA5FF',
  sugar: '#FF8CC4',
  addedSugar: '#FF5FA8',
  satFat: '#9DBBF2',
  fiber: '#5CD69A',
  sodium: '#B39AFF',
};

/** A nutrient on Today's gauge: calories wear the accent, and every colour turns to light in the dark. */
export function nutrientLight(key: NutrientKey, scheme: 'light' | 'dark'): string {
  if (scheme === 'dark') return NUTRIENT_LIGHTS[key];
  return key === 'kcal' ? light.accent : NUTRIENT_COLORS[key];
}

/**
 * The aura of each nutrient: its colour at full strength, and the one next to
 * it in the spectrum, where it goes as it fades. Seen through, a colour that
 * is already pale turns to milk, and two opposites (a pink and a green) to
 * grey; these stay deep in the dark and vivid by day.
 */
const NUTRIENT_AURAS: Record<NutrientKey, { mid: string; deep: string }> = {
  kcal: { mid: '#00B585', deep: '#0062C4' },
  protein: { mid: '#FF4A26', deep: '#C20F7A' },
  carbs: { mid: '#FF9500', deep: '#E8321E' },
  fat: { mid: '#1F74FF', deep: '#5A1FE0' },
  sugar: { mid: '#FF3D9A', deep: '#7A2BF0' },
  addedSugar: { mid: '#F5197F', deep: '#5F1FE0' },
  satFat: { mid: '#4A78FF', deep: '#4B2BE0' },
  fiber: { mid: '#0DBD4B', deep: '#007F9E' },
  sodium: { mid: '#7C4DFF', deep: '#1F45E8' },
};
export const nutrientAura = (key: NutrientKey) => NUTRIENT_AURAS[key];

/** The opt-in life modules. Mood colours live with the faces (`mood-face.tsx`). */
export const LIFE_COLORS = {
  water: '#3E9FE0',
  sleep: '#7482D9',
};

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const Radius = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 } as const;

export const Fonts = {
  /**
   * Funnel Display: a drawn, slightly technical grotesk for titles, labels and
   * numbers (its figures all have the same width). Text to read stays in the
   * system's font. Each weight is its own font: never add a `fontWeight`.
   */
  display: 'FunnelDisplay_600SemiBold',
  title: 'FunnelDisplay_600SemiBold',
  /** The gauge's number: lighter, because it is huge. */
  gauge: 'FunnelDisplay_500Medium',
  /** The coach's voice. */
  accent: 'FunnelDisplay_400Regular',
};

/** Motion tokens: one spring for touch, one curve for data. */
export const Motion = {
  press: { damping: 18, stiffness: 420, mass: 0.6 },
  settle: { damping: 16, stiffness: 160, mass: 0.9 },
  dataDuration: 900,
  stagger: 70,
} as const;

/** `<NightScene value>` around a moment that is told at night whatever the phone's mode (a milestone, the flame): everything inside takes the dark palette. */
export const NightScene = createContext(false);

export function useTheme() {
  const system = useColorScheme();
  const scheme: 'light' | 'dark' = use(NightScene) || system === 'dark' ? 'dark' : 'light';
  const colors = scheme === 'dark' ? dark : light;
  // Soft layered shadows in light mode; a hairline in dark mode where shadows vanish.
  const elevation =
    scheme === 'dark'
      ? { borderWidth: 1, borderColor: colors.border }
      : { boxShadow: '0 1px 2px rgba(11,18,20,0.04), 0 8px 24px rgba(11,18,20,0.05)' };
  const imageOutline = { borderWidth: 1, borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' };
  return { scheme, colors, elevation, imageOutline };
}

export function verdictColor(verdict: Verdict, colors: Palette): string {
  switch (verdict) {
    case 'great':
      return colors.accent;
    case 'good':
      return '#7CC48B';
    case 'ok':
      return colors.text3;
    case 'watch':
      return colors.warning;
  }
}
