import { toLocalDate } from '@symbiose/shared';
import { Clock } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Pressy, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/format';
import { hhmm, type TimePreset } from '@/lib/when-logic';
import { NIGHT, Radius, Space } from '@/theme';

const WHITE = '#FFFFFF';

/**
 * When it was eaten, said quietly on the camera while filling in a past day:
 * « Hier · 20:00 », the part of it that still misses a meal. Each tap moves
 * on to the next one.
 */
export function WhenPill({ at, onPress }: { at: Date; onPress: () => void }) {
  const { t, locale } = useI18n();
  const day = formatDay(toLocalDate(at), locale, { today: t('common.today'), yesterday: t('common.yesterday') });
  const label = `${day.charAt(0).toUpperCase() + day.slice(1)} · ${hhmm(at)}`;
  return (
    <Pressy
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('capture.whenHint')}
      style={{ maxWidth: '64%', height: 36, paddingHorizontal: 14, borderRadius: Radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center' }}>
      <Animated.View key={label} entering={FadeIn.duration(180)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Clock size={15} color="rgba(255,255,255,0.75)" />
        <Txt variant="label" numberOfLines={1} style={{ color: WHITE, fontSize: 14, fontVariant: ['tabular-nums'], flexShrink: 1 }}>
          {label}
        </Txt>
      </Animated.View>
    </Pressy>
  );
}

/** The same choice where there is room for it: under the words of a meal being written. */
export function WhenChips({ presets, selected, onSelect }: { presets: TimePreset[]; selected: TimePreset['key']; onSelect: (key: TimePreset['key']) => void }) {
  const { t } = useI18n();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -Space.xl, flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: Space.xl }}>
      {presets.map((preset) => {
        const on = preset.key === selected;
        return (
          <Pressy
            key={preset.key}
            onPress={() => onSelect(preset.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ height: 36, paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: on ? WHITE : NIGHT.surface, justifyContent: 'center' }}>
            <Txt variant="label" style={{ color: on ? '#000' : 'rgba(255,255,255,0.75)', fontSize: 14 }}>
              {t(preset.key)}
            </Txt>
          </Pressy>
        );
      })}
    </ScrollView>
  );
}
