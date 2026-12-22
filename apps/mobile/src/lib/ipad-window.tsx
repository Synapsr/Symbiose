import { useMemo, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

/** An iPhone's top inset is 20 (no notch) or 44 and more: in between, it is a window on an iPad. */
const isIpadWindow = (top: number) => Platform.OS === 'ios' && top > 24 && top < 44;

/**
 * On an iPad, the app runs as an iPhone app in a window: iPadOS draws the
 * window's controls over its top left corner and its size buttons over the
 * bottom right one, outside the safe area. Every screen keeps clear of them.
 */
export function IpadWindowInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const value = useMemo(() => (isIpadWindow(insets.top) ? { ...insets, top: insets.top + 32, bottom: insets.bottom + 40 } : insets), [insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
