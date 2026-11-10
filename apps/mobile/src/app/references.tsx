import * as WebBrowser from 'expo-web-browser';
import { ExternalLink, X } from 'lucide-react-native';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, IconButton, Pressy, Reveal, Row, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { dismiss } from '@/lib/nav';
import { referencesFor } from '@/lib/references';
import { useSettings } from '@/lib/stores';
import { Radius, Space, useTheme } from '@/theme';

/**
 * « Sources »: where every health figure of the app comes from, each with a
 * link to the published source, and what Symbiose is not (a medical opinion).
 * Reached from Me, the plan, the coach, the weekly review, a meal's page and
 * the PDF report.
 */
export default function ReferencesScreen() {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Calories hidden: no source about them, the others in grams.
  const topics = referencesFor(useSettings((s) => s.hideCalories));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Row style={{ justifyContent: 'space-between', padding: Space.lg, paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + Space.lg }}>
        <Txt variant="heading">{t('references.title')}</Txt>
        <IconButton label={t('common.close')} icon={<X size={20} color={colors.text} />} onPress={() => dismiss()} />
      </Row>
      <ScrollView contentContainerStyle={{ padding: Space.xl, paddingTop: 0, gap: Space.xl, paddingBottom: insets.bottom + Space.xxxl, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Reveal index={0} style={{ gap: Space.sm }}>
          <Txt variant="title">{t('references.heading')}</Txt>
          <Txt tone="secondary">{t('references.intro')}</Txt>
        </Reveal>

        {topics.map((topic, index) => (
          <Reveal key={topic.id} index={index + 1} style={{ gap: Space.sm }}>
            <Txt variant="overline" tone="secondary" style={{ paddingHorizontal: 4 }}>
              {topic.title[locale]}
            </Txt>
            <Card padded={false} style={{ overflow: 'hidden' }}>
              {topic.items.map((item, i) => (
                <Pressy
                  key={item.url + i}
                  onPress={() => void WebBrowser.openBrowserAsync(item.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${item.claim[locale]} ${t('references.source')} ${item.source[locale]}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Txt style={{ fontSize: 15, lineHeight: 21 }}>{item.claim[locale]}</Txt>
                    <Txt variant="caption" tone="accent">
                      {item.source[locale]}
                    </Txt>
                  </View>
                  <ExternalLink size={16} color={colors.text3} />
                </Pressy>
              ))}
            </Card>
          </Reveal>
        ))}

        <Reveal index={topics.length + 1}>
          <View style={{ padding: Space.lg, borderRadius: Radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface2, gap: Space.sm }}>
            <Txt variant="label">{t('references.notMedicalTitle')}</Txt>
            <Txt variant="caption" tone="secondary" style={{ fontSize: 14, lineHeight: 20 }}>
              {t('references.notMedical')}
            </Txt>
          </View>
        </Reveal>
      </ScrollView>
    </View>
  );
}
