import { router } from 'expo-router';
import { Play, X } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { IconButton, Pressy, Txt } from '@/components/ui';
import { Horizon, MOMENT_LIGHTS } from '@/components/ui/horizon';
import { useI18n } from '@/i18n';
import { useProgress } from '@/lib/progress';
import { recapInvite } from '@/lib/recap-logic';
import { useSettings } from '@/lib/stores';
import { Radius, Space } from '@/theme';

import { useRecapWords } from './look';

/**
 * « Ta rétro » is ready: offered on Today until it is opened, or waved away
 * (it stays in « Ta progression »). Nothing with « Séries et étapes » off.
 */
export function RecapInvite({ today }: { today: string }) {
  const { t } = useI18n();
  const words = useRecapWords();
  const on = useSettings((s) => s.motivation);
  const seenTo = useSettings((s) => s.recapSeenTo);
  const set = useSettings((s) => s.set);
  const recaps = useProgress().data?.recaps;
  const recap = on ? recapInvite(recaps, today, seenTo) : null;
  if (!recap) return null;
  const title = words.title(recap);
  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(180)} style={{ borderRadius: Radius.lg, borderCurve: 'continuous', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
      <Horizon light={MOMENT_LIGHTS[recap.kind]} width={360} height={190} x={0.62} top={0.95} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressy
          onPress={() => router.push({ pathname: '/recap', params: { id: recap.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${t('recap.name')}, ${title}`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
            <Play size={20} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt variant="caption" color="rgba(255,255,255,0.85)">
              {t('recap.name')}
            </Txt>
            <Txt variant="label" color="#FFFFFF" numberOfLines={1} style={{ fontSize: 16 }}>
              {title}
            </Txt>
          </View>
        </Pressy>
        <IconButton label={t('recap.dismiss')} variant="plain" size={40} icon={<X size={18} color="rgba(255,255,255,0.85)" />} onPress={() => set({ recapSeenTo: recap.to })} style={{ marginRight: 6 }} />
      </View>
    </Animated.View>
  );
}
