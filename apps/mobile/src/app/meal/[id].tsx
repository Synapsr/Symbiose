import {
  carbsPerMeal,
  courseItems,
  goalNutrient,
  isReferenceTarget,
  localTime,
  mealCourses,
  mealTotals,
  NUTRIENT_KEYS,
  toLocalDate,
  toLocalDateTime,
  withoutCourse,
  type FoodItem,
  type Meal,
  type MealCourse,
  type MealReference,
  type NutrientKey,
} from '@symbiose/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, ChevronDown, Ellipsis, History, Plus, RotateCcw, Sparkles, Split, Star, Trash2, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Aura } from '@/components/aura';
import { ItemRow } from '@/components/meal/item-row';
import { MealTitle } from '@/components/meal/meal-title';
import { MealWhen } from '@/components/meal/meal-when';
import { SugarLadder } from '@/components/meal/sugar-ladder';
import { Bar, Card, Chip, Dot, IconButton, Pressy, Row, SectionTitle, SwapIcon, Txt, webInput, webSingleRow } from '@/components/ui';
import { ReferencesLink } from '@/components/ui/references-link';
import { KeyboardAvoiding } from '@/components/ui/keyboard-avoiding';
import { MicButton } from '@/components/ui/mic-button';
import { InlineProse } from '@/components/ui/prose';
import { dismiss } from '@/lib/nav';
import { useI18n, type TranslationKey } from '@/i18n';
import { useDictation } from '@/lib/dictation';
import { formatAmount, formatNumber } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { basedOnLabel, courseName } from '@/lib/courses';
import { errorMessage, useDeleteMeal, useMealLogger, useSeparateCourse } from '@/lib/hooks';
import { useMealDraft } from '@/lib/meal-draft';
import { draftItems, portionBases } from '@/lib/meal-draft-logic';
import { useApi, useUser } from '@/lib/session';
import { usePending, useSettings } from '@/lib/stores';
import { useHiddenIds, useUndoableDelete } from '@/lib/undo';
import { NUTRIENT_COLORS, Radius, Space, useTheme, verdictColor } from '@/theme';

/** « Toutes les valeurs » reads like a food label: sugars inside carbs, added inside sugars, saturated inside fat. */
const NESTED: Partial<Record<NutrientKey, { depth: number; label: TranslationKey }>> = {
  sugar: { depth: 1, label: 'sugars.ofSugar' },
  addedSugar: { depth: 2, label: 'sugars.ofAdded' },
  satFat: { depth: 1, label: 'sugars.ofSatFat' },
};

export default function MealDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const { t } = useI18n();
  const { colors } = useTheme();
  const query = useQuery({ queryKey: ['meal', id], queryFn: () => api.meal(id) });

  if (!query.data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        {query.error ? <Txt tone="warning">{errorMessage(query.error, t('common.error'), t('common.offline'))}</Txt> : <ActivityIndicator />}
      </View>
    );
  }
  return <MealEditor stored={query.data} />;
}

/** `stored`: the meal as the server has it. The page shows it with what was just changed here (`useMealDraft`). */
function MealEditor({ stored }: { stored: Meal }) {
  const api = useApi();
  const { t, plural, locale, nutrient, nutrientShort } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const logger = useMealLogger();
  const hideCalories = useSettings((s) => s.hideCalories);
  const { plan } = useUser();
  // In blood-sugar mode each food shows its carbs; added sugar otherwise.
  const itemMetric = carbsPerMeal(plan) !== null ? 'carbs' : 'addedSugar';

  const { draft, change, flush, discard, apply, saving, error, setError } = useMealDraft(stored);
  // A course just deleted stays out while « Annuler » is on screen, whatever the server answers meanwhile.
  const hidden = useHiddenIds();
  const saved = mealCourses(stored)
    .filter((course) => hidden[`${stored.id}/${course.id}`])
    .reduce((left, course) => withoutCourse(left, course.id), stored);
  const items = draftItems(saved.items, draft);
  const meal: Meal = {
    ...saved,
    title: draft.title ?? saved.title,
    mealType: draft.mealType ?? saved.mealType,
    eatenAt: draft.eatenAt ?? saved.eatenAt,
    localDate: draft.localDate ?? saved.localDate,
    favorite: draft.favorite ?? saved.favorite,
  };
  // « ½ » and « ×2 » start from the first estimate, however many times they are tapped.
  const [knownBases, setBases] = useState(() => portionBases({}, saved.items));
  const bases = portionBases(knownBases, saved.items);
  if (bases !== knownBases) setBases(bases);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [correction, setCorrection] = useState('');
  const dictation = useDictation(correction, setCorrection);
  const [allValues, setAllValues] = useState(false);

  const onError = (e: unknown) => {
    haptics.warning();
    setError(errorMessage(e, t('common.error'), t('common.offline')));
  };

  const refine = useMutation({
    // The AI corrects the meal as it stands on screen: what was just changed is saved first.
    mutationFn: async (text: string) => ((await flush()) ? api.refineMeal(meal.id, text) : null),
    onSuccess: (updated) => {
      // Not saved, so not sent: the page says why, and the words are still there.
      if (!updated) return;
      haptics.soft();
      setCorrection('');
      apply(updated);
    },
    onError,
  });
  // Gone at once, back with « Annuler »: the server hears about it when the toast leaves.
  const deleteMeal = useDeleteMeal();
  const remove = () => {
    discard();
    deleteMeal(saved);
    dismiss();
  };
  // Courses: one moved out as a meal of its own, or deleted with « Annuler » (the meal is judged again on the server).
  const courses = mealCourses(meal);
  const separate = useSeparateCourse();
  // The page's spinner turns while the server moves the course out and judges both meals.
  const split = useMutation({ mutationFn: async (course: MealCourse) => ((await flush()) ? separate(meal, course) : null) });
  const removeLater = useUndoableDelete();
  const deleteCourse = (course: MealCourse, name: string) => {
    removeLater({
      id: `${meal.id}/${course.id}`,
      message: `${t('courses.deleted')} · ${name}`,
      // After what was changed on the page: one answer never brings the other's foods back.
      commit: () => flush().then(() => api.deleteCourse(meal.id, course.id)).then(apply),
    });
  };
  // A course on its way to this meal, from « Ajouter un plat »: it shows here while the AI looks.
  const arriving = usePending((s) => s.items).filter((p) => typeof p.input.course === 'object' && p.input.course.mealId === meal.id && p.status === 'analyzing');
  const addCourse = () => router.push({ pathname: '/capture', params: { into: meal.id, date: meal.localDate } });

  // Sent, or kept for later without network (the logger says which); other errors stay on screen.
  const relog = useMutation({
    mutationFn: async () => {
      if (!(await flush())) return false;
      await logger.relog(meal, { eatenAt: toLocalDateTime(), localDate: toLocalDate() });
      return true;
    },
    onSuccess: (sent) => {
      if (sent) dismiss();
    },
    onError,
  });

  /** One food taken off; the last one takes the meal with it, back with « Annuler ». */
  const removeItem = (item: FoodItem) => {
    haptics.tap();
    const left = items.filter((i) => i.id !== item.id);
    if (left.length) change({ removed: [item.id] });
    else remove();
  };

  const totals = mealTotals(items);
  const insight = meal.insight;
  const busy = refine.isPending;
  // One correction at a time: a chip tapped twice asks once.
  const ask = (text: string) => {
    if (!busy) refine.mutate(text);
  };

  // Foods changed by hand: the sentence cited numbers that no longer hold. It is written again once the changes settle.
  const outdated = Boolean(insight?.outdated);
  const { mutate: assess, ...assessment } = useMutation({ mutationFn: (_version: string) => api.assessMeal(saved.id), onSuccess: apply });
  const settled = outdated && !busy && !saving && !Object.keys(draft).length;
  const version = saved.updatedAt;
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => assess(version), 1200);
    return () => clearTimeout(timer);
  }, [settled, version, assess]);
  const rereading = outdated && (assessment.isPending || assessment.variables !== version);
  const headline = outdated ? '' : (insight?.headline ?? '');
  const tips = outdated ? [] : (insight?.tips ?? []);

  const itemRow = (item: FoodItem) => (
    <ItemRow
      key={item.id}
      item={item}
      baseGrams={bases[item.id] ?? item.grams}
      expanded={expanded === item.id}
      hideCalories={hideCalories}
      metric={itemMetric}
      // The AI is correcting this very list: a portion changed now would be lost.
      locked={busy}
      onToggle={() => setExpanded(expanded === item.id ? null : item.id)}
      onChange={(grams) => change({ grams: { [item.id]: grams } })}
      onRemove={() => removeItem(item)}
    />
  );

  return (
    <KeyboardAvoiding style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + Space.xxxl }}>
        <Header meal={meal} nutrient={goalNutrient(plan, hideCalories)} />

        <View style={{ paddingHorizontal: Space.lg, gap: Space.lg, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={{ gap: Space.sm, marginTop: Space.lg }}>
            <MealTitle title={meal.title} locked={busy} onChange={(title) => change({ title })} />
            <MealWhen meal={meal} onChange={change} busy={busy || saving || split.isPending ? <ActivityIndicator /> : null} />
            {courses.length === 1 && courses[0]!.basedOn ? <BasedOn basedOn={courses[0]!.basedOn} mealDate={meal.localDate} /> : null}
          </View>

          {insight && (headline || tips.length || insight.fruitSugar || rereading) ? (
            <Card style={{ gap: Space.md }}>
              {rereading ? (
                <Animated.View entering={FadeIn.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
                  <ActivityIndicator size="small" color={colors.text3} />
                  <Txt tone="secondary">{t('detail.rereading')}</Txt>
                </Animated.View>
              ) : null}
              {headline ? (
                <Row gap={Space.sm} style={{ alignItems: 'flex-start' }}>
                  <View style={{ marginTop: 6 }}>
                    <Dot color={verdictColor(insight.verdict, colors)} size={10} />
                  </View>
                  <Txt variant="label" style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>
                    <InlineProse text={headline} />
                  </Txt>
                </Row>
              ) : null}
              {tips.map((tip) => (
                <Txt key={tip} tone="secondary" style={{ marginLeft: 18 }}>
                  {'→ '}
                  <InlineProse text={tip} />
                </Txt>
              ))}
              {/* Juice, smoothies, dried fruit: the app's own gentle note, never a warning. */}
              {insight.fruitSugar ? (
                <Row gap={Space.sm} style={{ alignItems: 'flex-start', marginLeft: headline ? 18 : 0 }}>
                  <View style={{ marginTop: 7 }}>
                    <Dot color={NUTRIENT_COLORS.sugar} size={6} />
                  </View>
                  <Txt tone="secondary" style={{ flex: 1 }}>
                    {t('sugars.fruit', { grams: Math.round(insight.fruitSugar.grams), sources: insight.fruitSugar.sources.map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join(', ') })}
                  </Txt>
                </Row>
              ) : null}
            </Card>
          ) : null}

          {insight?.clarification ? (
            <Card style={{ gap: Space.md, backgroundColor: colors.accentSoft, borderColor: 'transparent' }}>
              <Row gap={Space.sm}>
                <Sparkles size={18} color={colors.accent} />
                <Txt variant="label" style={{ flex: 1 }}>
                  {insight.clarification.question}
                </Txt>
              </Row>
              <Row gap={Space.sm} style={{ flexWrap: 'wrap' }}>
                {insight.clarification.options.map((option) => {
                  const reply = `${insight.clarification!.question} → ${option}`;
                  const chosen = busy && refine.variables === reply;
                  return <Chip key={option} label={option} selected={chosen} disabled={busy && !chosen} icon={chosen ? <ActivityIndicator size="small" color={colors.onInverted} /> : undefined} onPress={() => ask(reply)} />;
                })}
              </Row>
            </Card>
          ) : null}

          {/* What this meal means for the person's own guardrails. */}
          {insight?.flags.filter((f) => f.nutrient !== 'kcal').length ? (
            <Card style={{ gap: Space.lg }}>
              {insight.flags
                .filter((f) => f.nutrient !== 'kcal')
                .map((flag) => {
                  const heavy = flag.kind === 'max' && flag.share >= 0.5;
                  return (
                    <View key={flag.nutrient} style={{ gap: 8 }}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Row gap={8}>
                          <Dot color={NUTRIENT_COLORS[flag.nutrient]} />
                          <Txt variant="label">{nutrient(flag.nutrient)}</Txt>
                        </Row>
                        <Txt variant="label" tone={heavy ? 'warning' : 'secondary'}>
                          {formatAmount(flag.nutrient, totals[flag.nutrient], locale)}
                        </Txt>
                      </Row>
                      <Bar progress={flag.share} color={heavy ? colors.warning : NUTRIENT_COLORS[flag.nutrient]} />
                      <Txt variant="caption" tone={heavy ? 'warning' : 'tertiary'}>
                        {t('detail.ofDaily', {
                          pct: Math.round(flag.share * 100),
                          kind: t(flag.kind !== 'max' ? 'detail.goal' : isReferenceTarget(plan, flag.nutrient) ? 'sugars.yourReference' : 'detail.limit'),
                        })}
                      </Txt>
                    </View>
                  );
                })}
            </Card>
          ) : null}

          <Card style={{ gap: Space.lg }}>
            <Row style={{ justifyContent: 'space-between' }}>
              {(['protein', 'carbs', 'fat', 'fiber'] as const).map((key) => (
                <View key={key} style={{ gap: 2 }}>
                  <Txt variant="caption" tone="secondary">
                    {nutrientShort(key)}
                  </Txt>
                  <Txt variant="number" style={{ fontSize: 18 }}>
                    {formatAmount(key, totals[key], locale)}
                  </Txt>
                </View>
              ))}
              {!hideCalories ? (
                <View style={{ gap: 2, alignItems: 'flex-end' }}>
                  <Txt variant="caption" tone="secondary">
                    kcal
                  </Txt>
                  <Txt variant="number" style={{ fontSize: 18 }}>
                    {formatNumber(totals.kcal, locale)}
                  </Txt>
                </View>
              ) : null}
            </Row>
            {totals.carbs >= 1 ? <SugarLadder nutrients={totals} /> : null}
            <Pressy onPress={() => setAllValues(!allValues)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Txt variant="caption" tone="secondary">
                {t('detail.allValues')}
              </Txt>
              <ChevronDown size={14} color={colors.text3} style={{ transform: [{ rotate: allValues ? '180deg' : '0deg' }] }} />
            </Pressy>
            {allValues ? (
              <View style={{ gap: Space.sm }}>
                {NUTRIENT_KEYS.filter((k) => k !== 'kcal').map((key) => {
                  const nested = NESTED[key];
                  return (
                    <Row key={key} style={{ justifyContent: 'space-between', paddingLeft: (nested?.depth ?? 0) * 14 }}>
                      <Row gap={8}>
                        <Dot color={NUTRIENT_COLORS[key]} size={6} />
                        <Txt variant="caption" tone={nested ? 'secondary' : 'primary'}>
                          {nested ? t(nested.label) : nutrient(key)}
                        </Txt>
                      </Row>
                      <Txt variant="caption" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
                        {formatAmount(key, totals[key], locale)}
                      </Txt>
                    </Row>
                  );
                })}
              </View>
            ) : null}
          </Card>

          {courses.length > 1 ? (
            <>
              {/* The courses in order, on a light thread: each with its items; one insight above for the whole meal. */}
              <SectionTitle>{plural('courses.count', courses.length)}</SectionTitle>
              <View style={{ marginTop: -Space.sm }}>
                {courses.map((course, index) => (
                  <CourseBlock
                    key={course.id}
                    course={course}
                    name={courseName(t, course, index)}
                    mealDate={meal.localDate}
                    onSeparate={() => split.mutate(course)}
                    onDelete={() => deleteCourse(course, courseName(t, course, index))}>
                    {courseItems({ ...meal, items }, course.id).map(itemRow)}
                  </CourseBlock>
                ))}
                {arriving.map((p) => (
                  <Arriving key={p.id} label={p.label} threaded />
                ))}
                <AddCourse onPress={addCourse} threaded />
              </View>
            </>
          ) : (
            <>
              <SectionTitle>{t('detail.items')}</SectionTitle>
              <View style={{ gap: Space.sm, marginTop: -Space.sm }}>
                {items.map(itemRow)}
                {arriving.map((p) => (
                  <Arriving key={p.id} label={p.label} />
                ))}
                <AddCourse onPress={addCourse} />
              </View>
            </>
          )}

          {/* One sentence fixes everything: "no sugar in the coffee", "half the fries". */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: Space.sm, backgroundColor: colors.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: colors.border, padding: 6, paddingLeft: Space.lg }}>
            <Sparkles size={18} color={colors.accent} style={{ marginBottom: 13 }} />
            <TextInput
              value={correction}
              onChangeText={setCorrection}
              placeholder={busy ? t('detail.fixing') : dictation.listening ? t('dictation.listening') : t('detail.fixPlaceholder')}
              placeholderTextColor={colors.text3}
              multiline
              editable={!busy}
              {...webSingleRow}
              style={[{ flex: 1, minHeight: 44, maxHeight: 120, color: colors.text, fontSize: 16, lineHeight: 20, paddingTop: 12, paddingBottom: 12 }, webInput]}
            />
            {busy ? null : <MicButton dictation={dictation} size={44} />}
            <IconButton
              label={t('detail.fix')}
              variant="inverted"
              icon={busy ? <ActivityIndicator color={colors.onInverted} /> : <ArrowUp size={20} color={colors.onInverted} />}
              onPress={() => correction.trim() && ask(correction.trim())}
            />
          </View>

          {error ? (
            <Txt variant="caption" tone="warning">
              {error}
            </Txt>
          ) : null}

          <Row gap={Space.sm} style={{ marginTop: Space.sm }}>
            <Action
              icon={<SwapIcon on={meal.favorite} onIcon={<Star size={20} color="#F5B83D" fill="#F5B83D" />} offIcon={<Star size={20} color={colors.text} />} />}
              label={t('detail.favorite')}
              onPress={() => change({ favorite: !meal.favorite })}
            />
            <Action icon={<RotateCcw size={20} color={colors.text} />} label={t('detail.relog')} onPress={() => relog.mutate()} />
            <Action icon={<Trash2 size={20} color={colors.danger} />} label={t('detail.delete')} onPress={remove} />
          </Row>
          {/* The shares of the day and the feedback rest on the plan's limits: where those come from. */}
          <ReferencesLink center style={{ marginTop: Space.md }} />
        </View>
      </ScrollView>
    </KeyboardAvoiding>
  );
}

const PHOTO_HEIGHT = 300;
const PHOTO_EDGE = { borderBottomLeftRadius: Radius.xl, borderBottomRightRadius: Radius.xl, borderCurve: 'continuous', overflow: 'hidden' } as const;

/** Each course's photo, one page each, with its name: a meal in courses is told in pictures first. */
function CoursePhotos({ photos, page, onPage }: { photos: { course: MealCourse; name: string }[]; page: number; onPage: (page: number) => void }) {
  const api = useApi();
  const { width } = useWindowDimensions();
  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => onPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {photos.map(({ course, name }) => (
          <View key={course.id} style={{ width, height: PHOTO_HEIGHT }}>
            <Image source={{ uri: api.photoUrl(course.photoId!), headers: api.authHeaders }} style={{ width, height: PHOTO_HEIGHT }} contentFit="cover" transition={200} />
            <View style={{ position: 'absolute', left: Space.lg, bottom: Space.lg, height: 28, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center' }}>
              <Txt variant="caption" style={{ color: '#fff', fontWeight: '600' }}>
                {name}
              </Txt>
            </View>
          </View>
        ))}
      </ScrollView>
      <Row gap={5} style={{ position: 'absolute', bottom: Space.lg + 10, right: Space.lg }} pointerEvents="none">
        {photos.map(({ course }, i) => (
          <View key={course.id} style={{ width: i === page ? 14 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? '#fff' : 'rgba(255,255,255,0.5)' }} />
        ))}
      </Row>
    </View>
  );
}

/** How far under the photo its light goes. */
const LIGHT = 280;

/** The plate's own colours, spilling out of the photo onto the page. */
function PhotoLight({ photoId }: { photoId: string }) {
  const api = useApi();
  const { colors, scheme } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: PHOTO_HEIGHT - 60, left: 0, right: 0, height: LIGHT + 60, overflow: 'hidden' }}>
      <Image
        source={{ uri: api.photoUrl(photoId), headers: api.authHeaders }}
        blurRadius={50}
        style={{ position: 'absolute', left: -40, right: -40, top: -40, bottom: -40, opacity: scheme === 'dark' ? 0.8 : 0.62 }}
        contentFit="cover"
        transition={500}
      />
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="photo-light" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.bg} stopOpacity={0.4} />
              <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#photo-light)" />
        </Svg>
      </View>
    </View>
  );
}

/** The meal's photos, or its emoji in the light of the nutrient it is read by. */
function Header({ meal, nutrient }: { meal: Meal; nutrient: NutrientKey }) {
  const api = useApi();
  const [page, setPage] = useState(0);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t } = useI18n();
  const top = Platform.OS === 'ios' ? Space.md : insets.top + Space.sm;
  const photos = mealCourses(meal).flatMap((course, i) => (course.photoId ? [{ course, name: courseName(t, course, i) }] : []));
  const lit = photos.length > 1 ? photos[Math.min(page, photos.length - 1)]?.course.photoId : meal.photoId;
  return (
    <View>
      {lit ? <PhotoLight photoId={lit} /> : <Aura nutrients={[nutrient]} depth={440} />}
      {photos.length > 1 ? (
        <View style={PHOTO_EDGE}>
          <CoursePhotos photos={photos} page={page} onPage={setPage} />
        </View>
      ) : meal.photoId ? (
        <Image source={{ uri: api.photoUrl(meal.photoId), headers: api.authHeaders }} style={[{ width: '100%', height: PHOTO_HEIGHT }, PHOTO_EDGE]} contentFit="cover" transition={200} />
      ) : (
        <View style={{ height: 160, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: Space.md }}>
          <Txt style={{ fontSize: 64 }}>{meal.items.find((i) => i.emoji)?.emoji ?? '🍽️'}</Txt>
        </View>
      )}
      <IconButton
        label={t('common.close')}
        variant={meal.photoId ? 'glass' : 'surface'}
        icon={<X size={20} color={meal.photoId ? '#fff' : colors.text} />}
        onPress={() => dismiss()}
        style={{ position: 'absolute', top, right: Space.lg }}
      />
    </View>
  );
}

/** « D'après ton dîner d'hier »: the past meal an analysis reused; a tap opens it. */
function BasedOn({ basedOn, mealDate }: { basedOn: MealReference; mealDate: string }) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  return (
    <Pressy
      onPress={() => router.push({ pathname: '/meal/[id]', params: { id: basedOn.mealId } })}
      accessibilityRole="link"
      hitSlop={6}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <History size={13} color={colors.text3} />
      <Txt variant="caption" tone="tertiary">
        {basedOnLabel(t, locale, basedOn, mealDate)}
      </Txt>
    </Pressy>
  );
}

const THREAD = 18;

/** The thread's mark for one step: a dot, hollow for what comes next. */
function ThreadDot({ hollow }: { hollow?: boolean }) {
  const { colors } = useTheme();
  return <View style={{ position: 'absolute', left: 0, top: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: hollow ? colors.border : colors.text3, backgroundColor: hollow ? colors.bg : colors.text3 }} />;
}

/** One course: its name and time, a quiet « ⋯ » for « Séparer » and « Supprimer », its items. */
function CourseBlock({ course, name, mealDate, onSeparate, onDelete, children }: { course: MealCourse; name: string; mealDate: string; onSeparate: () => void; onDelete: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Animated.View layout={LinearTransition.duration(220)} exiting={FadeOut.duration(150)} style={{ paddingLeft: THREAD, paddingBottom: Space.lg }}>
      <View style={{ position: 'absolute', left: 4, top: 11, bottom: 0, width: 2, borderRadius: 1, backgroundColor: colors.border }} />
      <ThreadDot />
      <Row style={{ justifyContent: 'space-between', minHeight: 32 }}>
        <Row gap={Space.sm} style={{ flex: 1 }}>
          <Txt variant="label" numberOfLines={1}>
            {name}
          </Txt>
          <Txt variant="caption" tone="tertiary" style={{ fontVariant: ['tabular-nums'] }}>
            {localTime(course.eatenAt)}
          </Txt>
        </Row>
        <IconButton label={t('courses.options', { course: name })} variant="plain" size={32} icon={<Ellipsis size={18} color={colors.text3} />} onPress={() => setOpen(!open)} />
      </Row>
      {open ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}>
          <Row gap={Space.sm} style={{ marginBottom: Space.sm }}>
            <SmallAction icon={<Split size={15} color={colors.text} />} label={t('courses.separate')} onPress={onSeparate} />
            <SmallAction icon={<Trash2 size={15} color={colors.danger} />} label={t('common.delete')} onPress={onDelete} />
          </Row>
        </Animated.View>
      ) : null}
      {course.basedOn ? (
        <View style={{ marginBottom: Space.sm }}>
          <BasedOn basedOn={course.basedOn} mealDate={mealDate} />
        </View>
      ) : null}
      <View style={{ gap: Space.sm }}>{children}</View>
    </Animated.View>
  );
}

function SmallAction({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
      {icon}
      <Txt variant="caption" style={{ fontWeight: '600' }}>
        {label}
      </Txt>
    </Pressy>
  );
}

/** « + Ajouter un plat »: a photo, words or a scan, into this meal. Threaded, it ends the courses' sequence. */
function AddCourse({ onPress, threaded }: { onPress: () => void; threaded?: boolean }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <Pressy onPress={onPress} accessibilityRole="button" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingLeft: threaded ? THREAD : 2, paddingRight: Space.md }}>
      {threaded ? <ThreadDot hollow /> : null}
      <Plus size={16} color={colors.text2} />
      <Txt variant="label" tone="secondary">
        {t('courses.add')}
      </Txt>
    </Pressy>
  );
}

/** A course on its way from « Ajouter un plat »: a spinner while the AI looks. */
function Arriving({ label, threaded }: { label: string; threaded?: boolean }) {
  const { t } = useI18n();
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingLeft: threaded ? THREAD : 2, paddingBottom: Space.md }}>
      {threaded ? <ThreadDot hollow /> : null}
      <ActivityIndicator size="small" />
      <Txt variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
        {t('analyzing.1')} · {label}
      </Txt>
    </Animated.View>
  );
}

function Action({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: Space.lg, borderRadius: Radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
      {icon}
      <Txt variant="caption" tone="secondary">
        {label}
      </Txt>
    </Pressy>
  );
}
