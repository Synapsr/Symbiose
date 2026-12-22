import { PenLine } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, TextInput } from 'react-native';

import { Pressy, Txt, webInput, webSingleRow } from '@/components/ui';
import { useI18n } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

const TITLE = { fontSize: 26, lineHeight: 33, letterSpacing: -0.6 } as const;

/**
 * The meal's name. A tap turns it into a field, for the day the AI calls a
 * gratin « Plat au fromage ». `locked` while a correction is on its way: its
 * answer names the meal too.
 */
export function MealTitle({ title, locked, onChange }: { title: string; locked: boolean; onChange: (title: string) => void }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [text, setText] = useState<string | null>(null);

  if (text === null) {
    return (
      <Pressy onPress={() => setText(title)} disabled={locked} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={t('detail.renameHint')} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <Txt variant="title" style={[TITLE, { flexShrink: 1 }]}>
          {title}
        </Txt>
        <PenLine size={15} color={colors.text2} style={{ marginBottom: 9 }} />
      </Pressy>
    );
  }
  const done = () => {
    const name = text.replace(/\s+/g, ' ').trim();
    // Emptied, it keeps its name.
    if (name && name !== title) onChange(name);
    setText(null);
  };
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onBlur={done}
      onSubmitEditing={done}
      submitBehavior="blurAndSubmit"
      // react-native-web only knows the older name.
      blurOnSubmit={Platform.OS === 'web' ? true : undefined}
      returnKeyType="done"
      autoFocus
      multiline
      maxLength={120}
      accessibilityLabel={t('detail.rename')}
      {...webSingleRow}
      style={[TITLE, { fontFamily: Fonts.title, color: colors.text, padding: 0, borderBottomWidth: 1.5, borderBottomColor: colors.accent }, webInput]}
    />
  );
}
