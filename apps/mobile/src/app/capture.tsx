import { mealTotals, mealTypeForHour, shortId, toLocalDate, toLocalDateTime, type CourseTarget, type FoodItem, type Meal } from '@symbiose/shared';
import { useQuery } from '@tanstack/react-query';
import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowUp, CloudOff, Images, Star, X, Zap, ZapOff } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourseChip } from '@/components/meal/course-chip';
import { DescribeButton, DescribeHint, usePhotoWords, WordsCaption } from '@/components/meal/photo-words';
import { PortionStepper } from '@/components/meal/portion-stepper';
import { WhenChips, WhenPill } from '@/components/meal/when-chips';
import { Button, IconButton, Pressy, Row, Txt, webInput } from '@/components/ui';
import { KeyboardAvoiding } from '@/components/ui/keyboard-avoiding';
import { MicButton } from '@/components/ui/mic-button';
import { dismiss } from '@/lib/nav';
import { useI18n, type TranslationKey } from '@/i18n';
import { ApiError } from '@/lib/api';
import { useCourseTarget, yourMeal } from '@/lib/courses';
import { useDictation } from '@/lib/dictation';
import { formatAmount, onDayLabel } from '@/lib/format';
import { foodsFor, habitsFor, narrowed } from '@/lib/habit-logic';
import { haptics } from '@/lib/haptics';
import { errorMessage, useMealLogger } from '@/lib/hooks';
import { preparePhoto } from '@/lib/image';
import { isNetworkError } from '@/lib/outbox';
import { useApi } from '@/lib/session';
import { useSettings, useToast } from '@/lib/stores';
import { missingMoment, photoMoment, timePresets, type TimePreset } from '@/lib/when-logic';
import { NIGHT, Radius, Space, useTheme } from '@/theme';

type Mode = 'photo' | 'barcode' | 'text';
const BARCODES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
const WHITE = '#FFFFFF';
const DIM = 'rgba(255,255,255,0.6)';

/** Where a capture goes, and when it was eaten: what every way of logging below shares. */
interface Destination {
  course?: CourseTarget;
  /** « ton déjeuner », for the waiting card and the toast. */
  joining: string | null;
  at: () => { eatenAt: string; localDate: string };
}

const stamp = (when = new Date()) => ({ eatenAt: toLocalDateTime(when), localDate: toLocalDate(when) });

export default function Capture() {
  // `into`: « Ajouter un plat » from a meal's page.
  const params = useLocalSearchParams<{ date?: string; mode?: Mode; into?: string }>();
  const date = params.date ?? toLocalDate();
  const { t, locale } = useI18n();
  // A capture that closely follows a meal joins it, unless the chip says otherwise.
  const choice = useCourseTarget(date, params.into);
  const [joined, setJoined] = useState(true);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const api = useApi();
  // When it was eaten: now, or on a past day the part of it that still misses a meal. Another moment can be chosen.
  const [opened] = useState(() => new Date());
  const past = date !== toLocalDate(opened);
  const day = useQuery({ queryKey: ['day', date], queryFn: () => api.day(date), enabled: past && !params.into });
  const presets = timePresets(date, opened);
  const [chosen, setChosen] = useState<TranslationKey | null>(null);
  const preset = presets.find((p) => p.key === chosen) ?? presets[past ? missingMoment((day.data?.meals ?? []).map((m) => m.mealType)) : 0]!;
  const moment = preset.key === 'journal.time.now' ? null : preset.at;
  const following = choice && (params.into || !moment) ? choice : null;
  const course = following && joined ? following.target : undefined;
  const destination: Destination = {
    course,
    joining: following && course ? yourMeal(t, following.mealType) : null,
    at: () => (course && following?.at ? following.at : stamp(moment ?? undefined)),
  };
  const into = course ? { course } : null;
  const { log, queueBarcode } = useMealLogger();
  const showToast = useToast((s) => s.show);
  const hideCalories = useSettings((s) => s.hideCalories);
  const [mode, setMode] = useState<Mode>(params.mode ?? 'photo');
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [torch, setTorch] = useState(false);
  // Said or typed before the shot, the words go with the photo.
  const words = usePhotoWords();
  const [busy, setBusy] = useState(false);
  const leftHanded = useSettings((s) => s.leftHanded);
  // A quick white flash confirms the shot, like a real shutter.
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  // Barcode state
  const [product, setProduct] = useState<FoodItem | null>(null);
  const [grams, setGrams] = useState(100);
  const [scanError, setScanError] = useState<string | null>(null);
  // Scanned without network: the code can wait for it.
  const [offlineCode, setOfflineCode] = useState<string | null>(null);
  const scanning = useRef(false);

  /** Closes the screen. The day behind it isn't the one the meal goes to: say where it went. */
  const close = (at?: { localDate: string }) => {
    if (at && at.localDate !== date) showToast({ message: t('capture.onDay', { day: onDayLabel(at.localDate, locale, t) }) });
    dismiss();
  };

  /** `taken`: a photo from the gallery knows when it was; the meal it follows then, if any, is found by the server. */
  const submitPhoto = async (uri: string, width: number, height: number, taken: Date | null = null) => {
    setBusy(true);
    try {
      const photo = await preparePhoto(uri, width, height);
      // Read now: words still being heard while the photo was prepared are in.
      const said = words.latest();
      const at = taken ? stamp(taken) : destination.at();
      const joins = taken ? (joined ? { course: 'auto' as const } : null) : into;
      void log({ ...at, photoBase64: photo.base64, text: said || undefined, ...joins }, { photoUri: photo.uri, label: said || t('capture.photo'), joining: taken ? null : destination.joining });
      close(at);
    } catch {
      setBusy(false);
      haptics.warning();
    }
  };

  const shoot = async () => {
    if (!camera.current || busy) return;
    haptics.impact();
    flash.set(withSequence(withTiming(0.85, { duration: 60 }), withTiming(0, { duration: 280 })));
    const picture = await camera.current.takePictureAsync({ quality: 0.85, shutterSound: false });
    if (picture) await submitPhoto(picture.uri, picture.width, picture.height);
  };

  const pickFromGallery = async () => {
    words.hush();
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, exif: true });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) await submitPhoto(asset.uri, asset.width, asset.height, params.into || chosen ? null : photoMoment(asset.exif, date, new Date()));
  };

  const onBarcode = async (code: string) => {
    if (scanning.current || product) return;
    scanning.current = true;
    haptics.success();
    setScanError(null);
    try {
      const item = await api.barcode(code);
      setProduct(item);
      setGrams(item.grams);
    } catch (e) {
      if (isNetworkError(e)) {
        setOfflineCode(code);
        return;
      }
      haptics.warning();
      setScanError(e instanceof ApiError && e.status === 404 ? t('capture.notFound') : t('common.offline'));
      setTimeout(() => (scanning.current = false), 2500);
    }
  };

  const addProduct = () => {
    if (!product) return;
    const at = destination.at();
    void log({ ...at, items: [{ ...product, grams }], ...into }, { label: product.name, joining: destination.joining });
    close(at);
  };

  const keepOfflineCode = () => {
    if (!offlineCode) return;
    queueBarcode(offlineCode, destination.at(), course);
    close();
  };

  const cameraNeeded = mode !== 'text';
  // Typing the photo's words: the shutter rides above the keyboard, ready to shoot.
  const { height: keyboard } = useReanimatedKeyboardAnimation();
  const photoMode = mode === 'photo';
  const rest = insets.bottom;
  const lift = useAnimatedStyle(() => ({ paddingBottom: (photoMode ? Math.max(-keyboard.value, rest) : rest) + Space.lg }));

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {/* Always on black: light status bar icons, whatever the app's theme. */}
      <StatusBar style="light" />
      {cameraNeeded && permission?.granted ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={mode === 'barcode' ? { barcodeTypes: BARCODES } : undefined}
          onBarcodeScanned={mode === 'barcode' && !product && !offlineCode ? ({ data }) => void onBarcode(data) : undefined}
        />
      ) : null}

      {cameraNeeded && permission && !permission.granted ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Space.xl, padding: Space.xxl }}>
          <Txt style={{ color: WHITE, textAlign: 'center' }}>{t('capture.permission')}</Txt>
          <Button title={t('capture.allow')} variant="accent" palette={NIGHT} onPress={requestPermission} />
        </View>
      ) : null}

      {mode === 'barcode' && !product && !offlineCode ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ width: 280, height: 150, borderRadius: Radius.lg, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' }} />
          <Txt variant="label" style={{ color: WHITE, marginTop: Space.lg }}>
            {scanError ?? t('capture.scanHint')}
          </Txt>
        </View>
      ) : null}

      {mode === 'text' ? <TextMode destination={destination} initial={words.text.trim()} hideCalories={hideCalories} when={params.into ? null : { presets, selected: preset, onSelect: setChosen }} onDone={close} /> : null}

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: WHITE }, flashStyle]} />

      {/* Top bar */}
      <Row style={{ position: 'absolute', top: insets.top + Space.sm, left: Space.lg, right: Space.lg, justifyContent: 'space-between' }}>
        <IconButton label={t('common.close')} variant="glass" icon={<X size={22} color={WHITE} />} onPress={() => close()} />
        {mode !== 'text' ? (
          <IconButton label={t(torch ? 'capture.torchOff' : 'capture.torchOn')} variant="glass" icon={torch ? <Zap size={20} color={WHITE} /> : <ZapOff size={20} color={WHITE} />} onPress={() => setTorch(!torch)} />
        ) : null}
      </Row>

      {/* Between the two buttons: the meal it follows, or when it was on a past day. Written meals choose under their words. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + Space.sm + 4, left: 0, right: 0, alignItems: 'center' }}>
        {following ? (
          <CourseChip choice={following} joined={joined} onToggle={() => setJoined(!joined)} />
        ) : moment && !params.into && mode !== 'text' ? (
          <WhenPill at={moment} onPress={() => setChosen(presets[(presets.indexOf(preset) + 1) % presets.length]!.key)} />
        ) : null}
      </View>

      {/* Product sheet after a barcode scan */}
      {product ? (
        <Animated.View
          entering={FadeInDown.duration(220)}
          style={{ position: 'absolute', left: Space.md, right: Space.md, bottom: insets.bottom + Space.md, backgroundColor: colors.surface, borderRadius: Radius.xl, padding: Space.xl, gap: Space.lg }}>
          <View style={{ gap: 4 }}>
            <Txt variant="heading" numberOfLines={2}>
              {product.name}
            </Txt>
            <Txt variant="caption" tone="secondary">
              {[product.brand, hideCalories ? null : formatAmount('kcal', product.per100g.kcal, locale), `${formatAmount('sugar', product.per100g.sugar, locale)} ${t('capture.per100')}`].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <ProductPortion product={product} grams={grams} hideCalories={hideCalories} onChange={setGrams} />
          <Row gap={Space.sm}>
            <Button
              title={t('common.cancel')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setProduct(null);
                scanning.current = false;
              }}
            />
            <Button title={t('capture.add')} variant="accent" style={{ flex: 1 }} onPress={addProduct} />
          </Row>
        </Animated.View>
      ) : null}

      {/* No network after a scan: keep the code, the product is added once back online */}
      {offlineCode ? (
        <Animated.View
          entering={FadeInDown.duration(220)}
          style={{ position: 'absolute', left: Space.md, right: Space.md, bottom: insets.bottom + Space.md, backgroundColor: colors.surface, borderRadius: Radius.xl, padding: Space.xl, gap: Space.lg }}>
          <View style={{ gap: Space.sm }}>
            <Row gap={Space.sm}>
              <CloudOff size={20} color={colors.text2} />
              <Txt variant="heading">{t('outbox.barcodeTitle')}</Txt>
            </Row>
            <Txt tone="secondary">{t('outbox.barcodeBody')}</Txt>
          </View>
          <Row gap={Space.sm}>
            <Button
              title={t('common.cancel')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setOfflineCode(null);
                scanning.current = false;
              }}
            />
            <Button title={t('outbox.barcodeKeep')} variant="accent" style={{ flex: 1 }} onPress={keepOfflineCode} />
          </Row>
        </Animated.View>
      ) : null}

      {/* Bottom controls */}
      {!product && !offlineCode ? (
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, gap: Space.xl, alignItems: 'center' }, lift]}>
          {mode === 'photo' ? <WordsCaption words={words} /> : null}
          {mode === 'photo' && !words.open && words.dictation.available && permission?.granted ? <DescribeHint side={leftHanded ? 'left' : 'right'} /> : null}

          {mode === 'photo' ? (
            // Left-handed: the words (used most) move under the left thumb, the gallery to the right.
            <Row style={{ width: '100%', paddingHorizontal: Space.xxxl, justifyContent: 'space-between', flexDirection: leftHanded ? 'row-reverse' : 'row' }}>
              <IconButton label={t('capture.gallery')} variant="glass" size={52} icon={<Images size={22} color={WHITE} />} onPress={pickFromGallery} />
              <Pressy
                accessibilityRole="button"
                accessibilityLabel={t('capture.photo')}
                onPress={shoot}
                disabled={busy || !permission?.granted}
                style={{ width: 82, height: 82, borderRadius: 41, borderWidth: 4, borderColor: WHITE, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center' }}>
                  {busy ? <ActivityIndicator color="#000" /> : null}
                </View>
              </Pressy>
              <DescribeButton words={words} />
            </Row>
          ) : null}

          {/* While typing, the keyboard takes the modes' place. */}
          {!(photoMode && words.typing) ? (
            <Row gap={Space.xl}>
              {(['text', 'photo', 'barcode'] as const).map((m) => (
                <Pressy
                  key={m}
                  onPress={() => {
                    words.hush();
                    setMode(m);
                    setScanError(null);
                  }}
                  style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: mode === m ? 'rgba(255,255,255,0.18)' : 'transparent' }}>
                  <Txt variant="label" style={{ color: mode === m ? '#FFD60A' : WHITE, letterSpacing: 0.5 }}>
                    {t(`capture.${m}`).toUpperCase()}
                  </Txt>
                </Pressy>
              ))}
            </Row>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function ProductPortion({ product, grams, hideCalories, onChange }: { product: FoodItem; grams: number; hideCalories: boolean; onChange: (g: number) => void }) {
  const { locale, nutrient } = useI18n();
  const totals = mealTotals([{ ...product, grams }]);
  return (
    <View style={{ gap: Space.md }}>
      <PortionStepper grams={grams} base={product.grams} onChange={onChange} />
      <Txt variant="label" tone="secondary" style={{ textAlign: 'center' }}>
        {[hideCalories ? null : formatAmount('kcal', totals.kcal, locale), ...(['addedSugar', 'protein'] as const).map((key) => `${nutrient(key)} ${formatAmount(key, totals[key], locale)}`)].filter(Boolean).join(' · ')}
      </Txt>
    </View>
  );
}

interface TextModeProps {
  destination: Destination;
  initial: string;
  hideCalories: boolean;
  /** Null when the meal it joins says when. */
  when: { presets: TimePreset[]; selected: TimePreset; onSelect: (key: TranslationKey) => void } | null;
  onDone: (at: { localDate: string }) => void;
}

/** Describe the meal in words (keyboard dictation works great), or log a usual meal or a recent food in one tap. */
function TextMode({ destination, initial, hideCalories, when, onDone }: TextModeProps) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const { log, relog } = useMealLogger();
  const showToast = useToast((s) => s.show);
  // Words said in photo mode come along.
  const [text, setText] = useState(initial);
  const dictation = useDictation(text, setText);
  const today = toLocalDate();
  const library = useQuery({ queryKey: ['library', today], queryFn: () => api.library(today) });

  const send = () => {
    if (!text.trim()) return;
    const { course, joining } = destination;
    const at = destination.at();
    void log({ ...at, text: text.trim(), ...(course ? { course } : null) }, { label: text.trim(), joining });
    onDone(at);
  };

  const relogItem = (item: FoodItem) => {
    const { course, joining } = destination;
    const at = destination.at();
    void log({ ...at, items: [{ ...item, id: shortId(), source: 'library' }], title: item.name, ...(course ? { course } : null) }, { label: item.name, joining });
    onDone(at);
  };

  // Without network the copy waits in the queue; anything else is said in a toast once the screen is closed.
  const relogMeal = (meal: Meal) => {
    const at = destination.at();
    onDone(at);
    relog(meal, at, destination.course).catch((error: unknown) => {
      haptics.warning();
      showToast({ message: errorMessage(error, t('common.error'), t('common.offline')) });
    });
  };

  // What is usually eaten at that moment comes first, and typing narrows the lists as long as something matches.
  const type = mealTypeForHour((when?.selected.at ?? new Date()).getHours());
  const usual = habitsFor(library.data?.habits, type);
  const lists = {
    usual,
    favorites: (library.data?.favoriteMeals ?? []).filter((meal) => !usual.some((u) => u.id === meal.id)),
    recent: foodsFor(library.data?.recentItems ?? [], type),
  };
  const matching = {
    usual: narrowed(lists.usual, (meal) => meal.title, text),
    favorites: narrowed(lists.favorites, (meal) => meal.title, text),
    recent: narrowed(lists.recent, (food) => food.item.name, text),
  };
  const shown = matching.usual.length || matching.favorites.length || matching.recent.length ? matching : lists;

  const mealRow = (meal: Meal, icon: ReactNode) => (
    <Pressy key={meal.id} onPress={() => relogMeal(meal)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md, borderRadius: Radius.lg, backgroundColor: NIGHT.surface }}>
      {icon}
      <Txt variant="label" style={{ color: WHITE, flex: 1 }} numberOfLines={1}>
        {meal.title}
      </Txt>
      {hideCalories ? null : (
        <Txt variant="caption" style={{ color: DIM }}>
          {formatAmount('kcal', meal.totals.kcal, locale)}
        </Txt>
      )}
    </Pressy>
  );

  return (
    <KeyboardAvoiding style={{ flex: 1, backgroundColor: NIGHT.bg, paddingTop: insets.top + 72, paddingBottom: insets.bottom + 72 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: Space.xl, gap: Space.xl }}>
        <View style={{ gap: Space.md }}>
          <View style={{ backgroundColor: NIGHT.surface, borderRadius: Radius.xl, padding: Space.lg, gap: Space.md }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={dictation.listening ? t('dictation.listening') : t('capture.textPlaceholder')}
              placeholderTextColor="rgba(255,255,255,0.35)"
              multiline
              autoFocus
              style={[{ minHeight: 82, color: WHITE, fontSize: 20, lineHeight: 27, textAlignVertical: 'top' }, webInput]}
            />
            <Row style={{ justifyContent: 'flex-end' }}>
              <MicButton dictation={dictation} size={42} tint={DIM} style={{ marginLeft: -6, marginRight: 'auto' }} />
              <Pressy
                onPress={send}
                disabled={!text.trim()}
                accessibilityLabel={t('capture.send')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: WHITE, borderRadius: Radius.pill, paddingHorizontal: Space.lg, height: 42 }}>
                <Txt variant="label" style={{ color: '#000' }}>
                  {t('capture.send')}
                </Txt>
                <ArrowUp size={18} color="#000" />
              </Pressy>
            </Row>
          </View>
          {when ? <WhenChips presets={when.presets} selected={when.selected.key} onSelect={when.onSelect} /> : null}
        </View>

        {shown.usual.length ? (
          <View style={{ gap: Space.sm }}>
            <Txt variant="overline" style={{ color: DIM }}>
              {t('usual.section')}
            </Txt>
            {shown.usual.map((meal) => mealRow(meal, <Txt style={{ fontSize: 18 }}>{meal.items.find((i) => i.emoji)?.emoji ?? '🍽️'}</Txt>))}
          </View>
        ) : null}

        {shown.favorites.length ? (
          <View style={{ gap: Space.sm }}>
            <Txt variant="overline" style={{ color: DIM }}>
              {t('capture.favorites')}
            </Txt>
            {shown.favorites.slice(0, 6).map((meal) => mealRow(meal, <Star size={16} color="#FFD60A" fill="#FFD60A" />))}
          </View>
        ) : null}

        {shown.recent.length ? (
          <View style={{ gap: Space.sm }}>
            <Txt variant="overline" style={{ color: DIM }}>
              {t('capture.recent')}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
              {shown.recent.slice(0, 18).map(({ key, item }) => (
                <Pressy key={key} onPress={() => relogItem(item)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, maxWidth: '100%', paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: NIGHT.surface }}>
                  {item.emoji ? <Txt>{item.emoji}</Txt> : null}
                  <Txt variant="label" style={{ color: WHITE, flexShrink: 1 }} numberOfLines={1}>
                    {item.name}
                  </Txt>
                  <Txt variant="caption" style={{ color: DIM }}>
                    {item.grams} g
                  </Txt>
                </Pressy>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoiding>
  );
}
