import { toLocalDate } from '@symbiose/shared';
import { Clock, Minus, Plus } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { hhmm, isPreset, QUARTER, timePresets } from '@/lib/when-logic';
import { Space, useTheme } from '@/theme';

import { Chip, IconButton, Row, Txt } from './index';

/**
 * When it happened, for what isn't happening now: quick times of `date`
 * (today's that have passed, or the parts of a past day), then a quarter of
 * an hour at a time. `bleed`: how far the chips run past the content's edges.
 */
export function WhenPicker({ when, date, now, onChange, bleed = Space.xl }: { when: Date; date: string; now: Date; onChange: (when: Date) => void; bleed?: number }) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const day = toLocalDate(when);
  const dayLabel = formatDay(day, locale, { today: t('common.today'), yesterday: t('common.yesterday') });
  const nudge = (delta: number) => {
    haptics.tap();
    onChange(new Date(Math.min(now.getTime(), when.getTime() + delta)));
  };
  return (
    <View style={{ gap: Space.sm }}>
      <Row style={{ justifyContent: 'space-between', marginLeft: 4 }}>
        <Row gap={6}>
          <Clock size={14} color={colors.text2} />
          <Txt variant="caption" tone="secondary">
            {t('journal.when')}
          </Txt>
          <Animated.View key={when.getTime()} entering={FadeIn.duration(180)}>
            <Txt variant="label" style={{ fontVariant: ['tabular-nums'] }}>
              {day === date ? hhmm(when) : `${dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1)} · ${hhmm(when)}`}
            </Txt>
          </Animated.View>
        </Row>
        <Row gap={6}>
          <IconButton label={t('journal.earlier')} size={34} icon={<Minus size={16} color={colors.text} />} onPress={() => nudge(-QUARTER)} />
          <IconButton label={t('journal.later')} size={34} icon={<Plus size={16} color={when.getTime() + QUARTER > now.getTime() ? colors.text3 : colors.text} />} onPress={() => nudge(QUARTER)} />
        </Row>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -bleed }} contentContainerStyle={{ gap: 6, paddingHorizontal: bleed, paddingVertical: 4 }}>
        {timePresets(date, now).map((preset) => (
          <Chip
            key={preset.key}
            label={preset.key === 'journal.time.now' ? t(preset.key) : `${t(preset.key)} · ${hhmm(preset.at)}`}
            selected={isPreset(preset, when)}
            onPress={() => onChange(preset.at)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
