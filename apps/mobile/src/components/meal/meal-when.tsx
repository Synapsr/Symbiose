import { addDays, localTime, MealTypeSchema, toLocalDate, type Meal } from '@symbiose/shared';
import { ChevronDown } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Chip, Pressy, Row, Txt } from '@/components/ui';
import { WhenPicker } from '@/components/ui/when-picker';
import { useI18n } from '@/i18n';
import { formatDate, formatDay } from '@/lib/format';
import type { MealDraft } from '@/lib/meal-draft-logic';
import { movedTo, sameTimeOn, wallTime } from '@/lib/when-logic';
import { Radius, Space, useTheme } from '@/theme';

const DAYS = 7;

/**
 * « Déjeuner · 12:40 » under a meal's title, with its day when it isn't
 * today's. A tap opens what it says: which meal, which day, what time. Each
 * choice applies at once, like everything on the page.
 */
export function MealWhen({ meal, onChange, busy }: { meal: Pick<Meal, 'mealType' | 'eatenAt' | 'localDate'>; onChange: (patch: MealDraft) => void; busy?: ReactNode }) {
  const { t, locale } = useI18n();
  const { colors, elevation } = useTheme();
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());
  const today = toLocalDate(now);
  const when = wallTime(meal.eatenAt);
  const labels = { today: t('common.today'), yesterday: t('common.yesterday') };
  const label = [t(`meal.${meal.mealType}`), ...(meal.localDate === today ? [] : [formatDay(meal.localDate, locale, labels).toLowerCase()]), localTime(meal.eatenAt)].join(' · ');
  // The last week, and the meal's own day when it is older.
  const week = Array.from({ length: DAYS }, (_, i) => addDays(today, -i));
  const days = week.includes(meal.localDate) ? week : [...week, meal.localDate];

  return (
    <View style={{ gap: Space.md }}>
      <Row gap={Space.sm}>
        <Pressy
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('detail.whenHint')}
          accessibilityState={{ expanded: open }}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: 16, paddingRight: 12, borderRadius: Radius.pill, backgroundColor: colors.surface }, elevation]}>
          <Txt variant="label" style={{ fontVariant: ['tabular-nums'] }}>
            {label}
          </Txt>
          <ChevronDown size={16} color={colors.text3} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </Pressy>
        {busy}
      </Row>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <View style={{ gap: Space.md, paddingBottom: Space.sm }}>
            <Choices>
              {MealTypeSchema.options.map((type) => (
                <Chip key={type} label={t(`meal.${type}`)} selected={type === meal.mealType} onPress={() => onChange({ mealType: type })} />
              ))}
            </Choices>
            <Choices>
              {days.map((day, i) => (
                <Chip
                  key={day}
                  label={i === 0 ? labels.today : i === 1 ? labels.yesterday : formatDate(day, locale, { weekday: 'short', day: 'numeric' })}
                  accessibilityLabel={formatDay(day, locale, labels)}
                  selected={day === meal.localDate}
                  onPress={() => day !== meal.localDate && onChange(movedTo(meal, sameTimeOn(day, when, now)))}
                />
              ))}
            </Choices>
            <WhenPicker when={when} date={meal.localDate} now={now} onChange={(at) => onChange(movedTo(meal, at))} bleed={Space.lg} />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One line of choices, running past the screen's edges. */
function Choices({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ gap: 6, paddingHorizontal: Space.lg, paddingVertical: 4 }}>
      {children}
    </ScrollView>
  );
}
