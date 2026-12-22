import { addDays, startOfWeek, type WeekMarks } from '@symbiose/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { View } from 'react-native';

import { Pressy, Row, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { dayOfMonth, formatDate, weekdayInitial } from '@/lib/format';
import { useSettings } from '@/lib/stores';
import { Radius, useTheme } from '@/theme';

/**
 * Monday→Sunday strip. Days after today are disabled. Under each day with a
 * meal, a dot: green when the goal was kept, grey otherwise. Never a colour
 * for a day over it, and nothing said about today, which isn't over.
 */
export function WeekStrip({ selected, today, marks, onSelect }: { selected: string; today: string; marks?: WeekMarks; onSelect: (date: string) => void }) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const hideCalories = useSettings((s) => s.hideCalories);
  const monday = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const canGoForward = addDays(monday, 7) <= today;
  // With calories hidden, a calorie goal kept or not stays unsaid too.
  const silent = hideCalories && marks?.nutrient === 'kcal';

  return (
    <Row gap={2} style={{ justifyContent: 'space-between' }}>
      <Pressy onPress={() => onSelect(addDays(selected, -7))} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('week.previous')} style={{ padding: 4 }}>
        <ChevronLeft size={18} color={colors.text3} />
      </Pressy>
      {days.map((day) => {
        const isSelected = day === selected;
        const isToday = day === today;
        const future = day > today;
        const mark = marks?.days.find((d) => d.date === day);
        const kept = Boolean(mark?.kept) && !isToday && !silent;
        const label = [formatDate(day, locale, { weekday: 'long', day: 'numeric', month: 'long' }), ...(mark ? [t(kept ? 'week.kept' : 'week.logged')] : [])].join(', ');
        return (
          <Pressy
            key={day}
            disabled={future}
            onPress={() => onSelect(day)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: isSelected, disabled: future }}
            style={{
              flex: 1,
              maxWidth: 42,
              height: 58,
              borderRadius: Radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              backgroundColor: isSelected ? colors.inverted : 'transparent',
            }}>
            <Txt variant="caption" style={{ fontSize: 11, fontWeight: '500' }} color={isSelected ? colors.onInverted : isToday ? colors.accentText : colors.text3}>
              {weekdayInitial(day, locale)}
            </Txt>
            <Txt variant="label" style={{ fontSize: 16 }} color={isSelected ? colors.onInverted : isToday ? colors.accentText : colors.text}>
              {dayOfMonth(day)}
            </Txt>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 2.5,
                opacity: isSelected && !kept ? 0.45 : 1,
                backgroundColor: !mark ? 'transparent' : isSelected ? colors.onInverted : kept ? colors.accent : colors.text3,
              }}
            />
          </Pressy>
        );
      })}
      <Pressy
        onPress={() => onSelect(addDays(selected, 7) > today ? today : addDays(selected, 7))}
        disabled={!canGoForward && selected === today}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('week.next')}
        style={{ padding: 4 }}>
        <ChevronRight size={18} color={colors.text3} />
      </Pressy>
    </Row>
  );
}
