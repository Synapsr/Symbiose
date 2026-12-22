import { toLocalDate, toLocalDateTime, type Meal } from '@symbiose/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import { ActivityIndicator, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Pressy, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { mealDue, usualMeal } from '@/lib/habit-logic';
import { haptics } from '@/lib/haptics';
import { errorMessage, useMealLogger, useNow } from '@/lib/hooks';
import { useApi } from '@/lib/session';
import { useToast } from '@/lib/stores';
import { Radius, Space, useTheme } from '@/theme';

/**
 * « Comme d'habitude »: when breakfast is almost always the same, it is one
 * tap away at breakfast time, until the day has one. Nothing shows without a
 * real habit, and « Annuler » takes it back.
 */
export function UsualMeal({ today, meals }: { today: string; meals: Meal[] }) {
  const api = useApi();
  const { t } = useI18n();
  const { colors, elevation } = useTheme();
  const queryClient = useQueryClient();
  const { relog } = useMealLogger();
  const showToast = useToast((s) => s.show);
  const now = useNow();
  const due = mealDue(new Date(now).getHours(), meals);
  const library = useQuery({ queryKey: ['library', today], queryFn: () => api.library(today), enabled: due !== null, staleTime: 10 * 60_000 });
  const meal = usualMeal(library.data?.habits, due);

  const add = useMutation({
    mutationFn: async (usual: Meal) => {
      await relog(usual, { eatenAt: toLocalDateTime(), localDate: toLocalDate() });
      // Busy until the day has it: a second tap can't add it twice.
      await queryClient.invalidateQueries({ queryKey: ['day', today] });
    },
    onError: (error) => {
      haptics.warning();
      showToast({ message: errorMessage(error, t('common.error'), t('common.offline')) });
    },
  });

  if (!meal) return null;
  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(180)}>
      <Pressy
        onPress={() => add.mutate(meal)}
        disabled={add.isPending}
        accessibilityRole="button"
        accessibilityLabel={`${t('usual.title')}, ${meal.title}`}
        accessibilityHint={t('usual.hint')}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: 10, paddingRight: Space.md, borderRadius: Radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface }, elevation]}>
        <View style={{ width: 44, height: 44, borderRadius: Radius.lg - 10, borderCurve: 'continuous', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={{ fontSize: 22 }}>{meal.items.find((i) => i.emoji)?.emoji ?? '🍽️'}</Txt>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Txt variant="caption" tone="secondary">
            {t('usual.title')}
          </Txt>
          <Txt variant="label" numberOfLines={1} style={{ fontSize: 16 }}>
            {meal.title}
          </Txt>
        </View>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          {add.isPending ? <ActivityIndicator size="small" color={colors.accentText} /> : <Plus size={18} color={colors.accentText} strokeWidth={2.4} />}
        </View>
      </Pressy>
    </Animated.View>
  );
}
