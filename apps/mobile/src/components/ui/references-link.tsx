import { router } from 'expo-router';
import { BookOpen } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Pressy, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * « Sources des repères »: a quiet link to the sources screen, under what the
 * figures or the advice come from (the plan, the coach, the review, a meal).
 */
export function ReferencesLink({ label, center = false, style }: { label?: string; center?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Pressy
      onPress={() => router.push('/references')}
      accessibilityRole="link"
      hitSlop={8}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: center ? 'center' : 'flex-start', paddingVertical: 4 }, style]}>
      <BookOpen size={14} color={colors.text3} />
      <Txt variant="caption" tone="tertiary" style={{ textDecorationLine: 'underline' }}>
        {label ?? t('references.link')}
      </Txt>
    </Pressy>
  );
}
