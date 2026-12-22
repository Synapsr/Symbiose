import type { RecapRef } from '@symbiose/shared';
import { router } from 'expo-router';
import { Play } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { Pressy, SectionTitle, Txt } from '@/components/ui';
import { Horizon, MOMENT_LIGHTS } from '@/components/ui/horizon';
import { useI18n } from '@/i18n';
import { shownRecaps } from '@/lib/recap-logic';
import { Radius, Space } from '@/theme';

import { useRecapWords } from './look';

/** « Tes rétros » in « Ta progression »: every recap ready, the latest first, to watch again. */
export function RecapShelf({ recaps }: { recaps: readonly RecapRef[] }) {
  const { t } = useI18n();
  const words = useRecapWords();
  return (
    <>
      <SectionTitle>{t('recap.shelf')}</SectionTitle>
      {/* To the edges of the screen, past the page's own padding. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ gap: Space.md, paddingHorizontal: Space.lg }}>
        {shownRecaps(recaps).map((recap) => (
          <Pressy
            key={recap.id}
            onPress={() => router.push({ pathname: '/recap', params: { id: recap.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${words.title(recap)}, ${words.dates(recap)}`}
            style={{ width: 154, height: 184, borderRadius: Radius.lg, borderCurve: 'continuous', overflow: 'hidden', padding: Space.lg, justifyContent: 'space-between', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
            <Horizon light={MOMENT_LIGHTS[recap.kind]} width={154} height={184} x={0.8} top={0.98} />
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
              <Play size={15} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 2 }} />
            </View>
            <View style={{ gap: 4 }}>
              <Txt variant="number" color="#FFFFFF" numberOfLines={3} maxFontSizeMultiplier={1.05} style={{ fontSize: 20, lineHeight: 25 }}>
                {words.title(recap)}
              </Txt>
              <Txt variant="caption" color="rgba(255,255,255,0.8)" numberOfLines={1} style={{ fontSize: 12 }}>
                {words.dates(recap, 'short')}
              </Txt>
            </View>
          </Pressy>
        ))}
      </ScrollView>
    </>
  );
}
