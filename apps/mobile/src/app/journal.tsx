import { addDays, JOURNAL_KINDS, toLocalDate, transitSummary, type JournalKind } from '@symbiose/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Camera, ChevronRight, Lock, NotebookPen, Search, Utensils, X } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { FlatList, Platform, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { JournalItem } from '@/components/journal/journal-row';
import { MealLineItem } from '@/components/journal/meal-line';
import { headline, KIND_META, kindLabel } from '@/components/journal/meta';
import { TransitCard } from '@/components/journal/transit-card';
import { moodLabel } from '@/components/mood-face';
import { MOOD_CHECK_INS, MoodEntry } from '@/components/today/mood-row';
import { Button, Card, Chip, IconButton, Pressy, Reveal, Row, Skeleton, Txt, webInput } from '@/components/ui';
import { useI18n } from '@/i18n';
import { openDay } from '@/lib/chosen-day';
import { formatDay } from '@/lib/format';
import { narrowed } from '@/lib/habit-logic';
import { useMealLines, useSettled } from '@/lib/history';
import { historyDays, historyItems, type HistoryDay, type HistoryFilter, type HistoryItem } from '@/lib/history-logic';
import { errorMessage, useToday } from '@/lib/hooks';
import { useJournal } from '@/lib/journal';
import { dismiss } from '@/lib/nav';
import { useApi, useUser } from '@/lib/session';
import { useSettings } from '@/lib/stores';
import { useHiddenIds } from '@/lib/undo';
import { Radius, Space, useTheme } from '@/theme';

/** Days loaded at a time; « Voir plus ancien » adds as many. */
const PAGE_DAYS = 90;

/** « Humeur » first (the check-ins, and the older « Ressenti » notes), then the notes' kinds: transit never leads. */
const NOTE_FILTERS: JournalKind[] = ['feeling', ...JOURNAL_KINDS];

/** A meal starts with the camera, a mood is logged where its faces are, « + »; anything else is a note. */
const add = (kind: HistoryFilter) => {
  if (kind === 'meal') router.push('/capture');
  else if (kind === 'feeling') router.push('/log');
  else router.push({ pathname: '/note', params: kind === 'all' ? {} : { kind } });
};

/**
 * « Historique »: every day, newest first: the meals, the notes and the moods.
 * Look for a word (« gratin »), keep one kind, tap a day to see it whole. Tap
 * a line to open it (a mood opens in place), long-press a note to delete it.
 */
export default function Journal() {
  const { t, locale } = useI18n();
  const { colors, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const today = useToday();
  const leftHanded = useSettings((s) => s.leftHanded);
  const hideCalories = useSettings((s) => s.hideCalories);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [pages, setPages] = useState(1);
  const [text, setText] = useState('');
  const typed = text.trim();
  const asked = useSettled(typed);

  const from = addDays(today, -(PAGE_DAYS * pages - 1));
  // Nothing can be older than the account. A search looks through all of it.
  const joined = toLocalDate(new Date(user.createdAt));
  const notesFrom = asked && joined < from ? joined : from;
  const api = useApi();
  const journal = useJournal({ from: notesFrom, to: today }, { keepPrevious: true });
  const moods = useQuery({ queryKey: [MOOD_CHECK_INS, notesFrom, today], queryFn: () => api.moodCheckIns(notesFrom, today), placeholderData: keepPreviousData });
  const meals = useMealLines({ from, to: today }, { placeholder: 'previous' });
  const found = useMealLines({ q: asked }, { enabled: Boolean(asked) && meals.data !== null });

  // What was just deleted stays out while « Annuler » is on screen.
  const hidden = useHiddenIds();
  const lines = (typed ? (found.data ?? narrowed(meals.data ?? [], (meal) => meal.title, typed)) : (meals.data ?? [])).filter((meal) => !hidden[meal.id]);
  const notes = (journal.data ?? []).filter((e) => !hidden[e.id]);
  const all = historyItems(
    lines,
    typed ? narrowed(notes, (entry) => `${headline(entry, t)} ${entry.text}`, typed) : notes,
    typed ? narrowed(moods.data ?? [], (mood) => `${t(moodLabel(mood.mood))} ${mood.note ?? ''}`, typed) : (moods.data ?? []),
  );
  const days = historyDays(all, filter);
  const blank = !all.length && !typed;
  const loading = journal.isPending || moods.isPending || meals.isPending;
  const error = journal.error ?? moods.error ?? meals.error;
  const searching = Boolean(typed) && meals.data !== null && (typed !== asked || found.isFetching);
  // The frequency card belongs to the Transit filter: the history opens on the days themselves.
  const transit = filter === 'transit' && !typed ? transitSummary(notes, today) : null;
  const loadingOlder = journal.isPlaceholderData || moods.isPlaceholderData || meals.isPlaceholderData;
  const fabBottom = insets.bottom + (Platform.OS === 'web' ? Space.xl : Space.lg);

  const header = (
    <View style={{ gap: Space.lg }}>
      <Reveal index={0} style={{ gap: 4, paddingHorizontal: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="title">{t('journal.title')}</Txt>
          <IconButton label={t('common.close')} icon={<X size={20} color={colors.text} />} onPress={() => dismiss()} />
        </Row>
        <Row gap={5}>
          <Lock size={12} color={colors.text3} />
          <Txt variant="caption" tone="tertiary">
            {t('journal.privacy')}
          </Txt>
        </Row>
      </Reveal>

      {!blank && !loading ? (
        <Reveal index={1} style={{ gap: Space.md }}>
          <View style={[{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, height: 46, paddingLeft: Space.lg, paddingRight: 6, borderRadius: Radius.pill, backgroundColor: colors.surface }, elevation]}>
            <Search size={18} color={colors.text3} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('journal.search')}
              placeholderTextColor={colors.text3}
              accessibilityLabel={t('journal.search')}
              returnKeyType="search"
              autoCorrect={false}
              maxLength={80}
              style={[{ flex: 1, minWidth: 0, height: 46, fontSize: 16, color: colors.text }, webInput]}
            />
            {text ? <IconButton label={t('journal.search.clear')} size={34} icon={<X size={16} color={colors.text2} />} onPress={() => setText('')} /> : null}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ marginHorizontal: -Space.lg }}
            contentContainerStyle={{ gap: 6, paddingHorizontal: Space.lg, paddingVertical: 4 }}>
            <Chip label={t('journal.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
            {/* An older server only has the notes. */}
            {meals.data ? (
              <Chip
                label={t('journal.meals')}
                selected={filter === 'meal'}
                onPress={() => setFilter(filter === 'meal' ? 'all' : 'meal')}
                icon={<Utensils size={15} color={filter === 'meal' ? colors.onInverted : colors.accentText} />}
              />
            ) : null}
            {NOTE_FILTERS.map((kind) => {
              const Icon = KIND_META[kind].icon;
              const selected = filter === kind;
              return (
                <Chip
                  key={kind}
                  label={t(kindLabel(kind))}
                  selected={selected}
                  onPress={() => setFilter(selected ? 'all' : kind)}
                  icon={<Icon size={15} color={selected ? colors.onInverted : KIND_META[kind].color(colors)} />}
                />
              );
            })}
          </ScrollView>
        </Reveal>
      ) : null}

      {transit ? (
        <Reveal index={2}>
          <TransitCard summary={transit} onAdd={() => add('transit')} />
        </Reveal>
      ) : null}
    </View>
  );

  const nothing = loading ? (
    <View style={{ gap: Space.md }}>
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={140} radius={Radius.xl} />
    </View>
  ) : blank && error ? (
    <Card>
      <Txt tone="warning">{errorMessage(error, t('common.error'), t('common.offline'))}</Txt>
    </Card>
  ) : blank ? (
    <Reveal index={1}>
      <EmptyJournal />
    </Reveal>
  ) : searching ? undefined : (
    <Animated.View key={filter} entering={FadeIn.duration(200)} style={{ alignItems: 'center', gap: Space.md, paddingVertical: Space.xxl }}>
      <Txt tone="secondary" style={{ textAlign: 'center' }}>
        {typed ? t('journal.search.none', { text: typed }) : t('journal.empty.kind')}
      </Txt>
      {!typed && filter !== 'all' && filter !== 'transit' ? <Button title={t('journal.note')} variant="secondary" size="md" onPress={() => add(filter)} /> : null}
    </Animated.View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={days}
        keyExtractor={(day) => day.date}
        renderItem={({ item }) => <Day day={item} hideCalories={hideCalories} label={formatDay(item.date, locale, { today: t('common.today'), yesterday: t('common.yesterday') })} />}
        ListHeaderComponent={header}
        ListEmptyComponent={nothing}
        ListFooterComponent={
          days.length && !typed && from > joined ? <Button title={t('journal.older')} variant="ghost" size="md" loading={loadingOlder} onPress={() => setPages((p) => p + 1)} /> : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        contentContainerStyle={{
          paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + Space.lg,
          paddingHorizontal: Space.lg,
          paddingBottom: fabBottom + 56 + Space.xxl,
          gap: Space.lg,
          maxWidth: 640,
          width: '100%',
          alignSelf: 'center',
        }}
      />

      {/* On the thumb's side, like the camera button on Today. */}
      <Pressy
        accessibilityRole="button"
        accessibilityLabel={t('journal.note')}
        onPress={() => add(filter)}
        style={{
          position: 'absolute',
          [leftHanded ? 'left' : 'right']: Space.xl,
          bottom: fabBottom,
          height: 56,
          paddingHorizontal: Space.xl,
          borderRadius: Radius.pill,
          backgroundColor: colors.inverted,
          flexDirection: 'row',
          alignItems: 'center',
          gap: Space.sm,
          boxShadow: '0 10px 28px rgba(0,0,0,0.25)',
        }}>
        {filter === 'meal' ? <Camera size={20} color={colors.onInverted} /> : <NotebookPen size={20} color={colors.onInverted} />}
        <Txt variant="label" color={colors.onInverted} style={{ fontSize: 16 }}>
          {t('journal.note')}
        </Txt>
      </Pressy>
    </View>
  );
}

/** One day: its name opens it on Today, its lines open what they say. */
function Day({ day, label, hideCalories }: { day: HistoryDay; label: string; hideCalories: boolean }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={{ gap: Space.sm }}>
      <Pressy
        onPress={() => openDay(day.date)}
        hitSlop={8}
        accessibilityRole="link"
        accessibilityHint={t('journal.openDay')}
        style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, marginLeft: 4 }}>
        <Txt variant="overline" tone="secondary">
          {label.charAt(0).toUpperCase() + label.slice(1)}
        </Txt>
        <ChevronRight size={14} color={colors.text3} />
      </Pressy>
      <Card padded={false}>
        {day.items.map((item, i) => (
          <Fragment key={item.key}>
            {i > 0 ? <View style={{ height: 1, backgroundColor: colors.border, marginLeft: Space.lg + 36 + Space.md }} /> : null}
            <Line item={item} hideCalories={hideCalories} />
          </Fragment>
        ))}
      </Card>
    </View>
  );
}

function Line({ item, hideCalories }: { item: HistoryItem; hideCalories: boolean }) {
  if (item.type === 'meal') return <MealLineItem meal={item.meal} hideCalories={hideCalories} />;
  if (item.type === 'mood') return <MoodEntry mood={item.mood} variant="item" />;
  return <JournalItem entry={item.entry} />;
}

/** First visit: what the history is for, in one line, and a way in for each kind. */
function EmptyJournal() {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: Space.xxl, paddingHorizontal: Space.lg, gap: Space.md, borderRadius: Radius.xl, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.text3 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: Space.xs }}>
        <NotebookPen size={24} color={colors.text} />
      </View>
      <Txt variant="heading">{t('journal.empty.title')}</Txt>
      <Txt tone="secondary" style={{ textAlign: 'center', maxWidth: 280 }}>
        {t('journal.empty.body')}
      </Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Space.sm, marginTop: Space.sm }}>
        <Chip label={t('journal.meal')} onPress={() => add('meal')} icon={<Utensils size={15} color={colors.accentText} />} />
        {NOTE_FILTERS.filter((kind) => kind !== 'other').map((kind) => {
          const Icon = KIND_META[kind].icon;
          return <Chip key={kind} label={t(kindLabel(kind))} onPress={() => add(kind)} icon={<Icon size={15} color={KIND_META[kind].color(colors)} />} />;
        })}
      </View>
    </View>
  );
}
