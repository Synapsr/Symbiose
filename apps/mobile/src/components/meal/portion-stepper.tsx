import { Minus, Plus } from 'lucide-react-native';
import { Platform, TextInput, View } from 'react-native';

import { Chip, IconButton, Row, Txt, webInput } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { Fonts, Radius, Space, useTheme } from '@/theme';

const step = (grams: number) => (grams < 50 ? 5 : grams < 300 ? 10 : 25);

/** A web field is twenty characters wide unless told otherwise. */
const WEB_WIDTH = Platform.OS === 'web' ? { width: 96 } : null;

/** Grams with ± buttons, direct entry, and quick multipliers of the original estimate. */
export function PortionStepper({ grams, base, onChange }: { grams: number; base: number; onChange: (grams: number) => void }) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const set = (value: number) => onChange(Math.max(0, Math.min(5000, Math.round(value))));
  return (
    <View style={{ gap: Space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton label={t('detail.less')} icon={<Minus size={20} color={colors.text} />} onPress={() => set(grams - step(grams))} />
        <Row gap={4} style={{ alignItems: 'baseline' }}>
          <TextInput
            value={String(grams)}
            onChangeText={(text) => set(Number(text.replace(/[^0-9]/g, '')) || 0)}
            keyboardType="number-pad"
            selectTextOnFocus
            style={[{ fontSize: 34, fontFamily: Fonts.display, letterSpacing: -1, color: colors.text, minWidth: 70, textAlign: 'center', padding: 0 }, webInput, WEB_WIDTH]}
          />
          <Txt tone="secondary">g</Txt>
        </Row>
        <IconButton label={t('detail.more')} icon={<Plus size={20} color={colors.text} />} onPress={() => set(grams + step(grams))} />
      </Row>
      <Row gap={Space.sm} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        {[0.5, 1, 1.5, 2].map((factor) => (
          <Chip key={factor} label={factor === 0.5 ? '½' : `×${formatNumber(factor, locale, 1)}`} selected={Math.round(base * factor) === grams} onPress={() => set(base * factor)} />
        ))}
      </Row>
      <View style={{ height: 1, backgroundColor: colors.border, borderRadius: Radius.pill }} />
    </View>
  );
}
