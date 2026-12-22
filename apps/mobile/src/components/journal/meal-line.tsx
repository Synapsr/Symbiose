import { localTime, type MealLine } from '@symbiose/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Pressy, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { useSession } from '@/lib/session';
import { Radius, Space, useTheme } from '@/theme';

const SIZE = 36;
// The bubbles' corner in the same list (see `journal-row`).
const RADIUS = Radius.lg - Space.md;

/** A meal in « Historique »: its photo or emoji, its name, its moment. A tap opens its page. */
export function MealLineItem({ meal, hideCalories }: { meal: MealLine; hideCalories: boolean }) {
  const { t, plural, locale } = useI18n();
  const { api } = useSession();
  const { colors, imageOutline } = useTheme();
  const time = localTime(meal.eatenAt);
  const detail = [t(`meal.${meal.mealType}`), ...(meal.courses > 1 ? [plural('courses.count', meal.courses)] : []), ...(hideCalories ? [] : [`${formatNumber(meal.kcal, locale)} kcal`])].join(' · ');
  return (
    <Pressy
      onPress={() => router.push({ pathname: '/meal/[id]', params: { id: meal.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${meal.title}, ${detail}, ${time}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md }}>
      {meal.photoId && api ? (
        <Image
          source={{ uri: api.photoUrl(meal.photoId), headers: api.authHeaders }}
          style={[{ width: SIZE, height: SIZE, borderRadius: RADIUS }, imageOutline]}
          contentFit="cover"
          transition={200}
          recyclingKey={meal.photoId}
        />
      ) : (
        <View style={{ width: SIZE, height: SIZE, borderRadius: RADIUS, borderCurve: 'continuous', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={{ fontSize: 19 }}>{meal.emoji ?? '🍽️'}</Txt>
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Space.sm }}>
          <Txt variant="label" numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
            {meal.title}
          </Txt>
          <Txt variant="caption" tone="tertiary" style={{ fontVariant: ['tabular-nums'] }}>
            {time}
          </Txt>
        </View>
        <Txt variant="caption" tone="secondary" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
          {detail}
        </Txt>
      </View>
    </Pressy>
  );
}
