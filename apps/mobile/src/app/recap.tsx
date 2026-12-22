import { RECAP_EVERY, type Recap } from '@symbiose/shared';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Share2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import type Svg from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PAGE_LIGHTS, useRecapWords } from '@/components/recap/look';
import { RecapPageBody } from '@/components/recap/pages';
import { RecapCard } from '@/components/recap/recap-card';
import { Button, IconButton, Txt } from '@/components/ui';
import { Confetti } from '@/components/ui/celebration';
import { MOMENT_LIGHTS, Skyline } from '@/components/ui/horizon';
import { useI18n } from '@/i18n';
import { feedback } from '@/lib/feedback';
import { haptics } from '@/lib/haptics';
import { dismiss } from '@/lib/nav';
import { isNetworkError } from '@/lib/outbox';
import { useProgress, useRecap } from '@/lib/progress';
import { daysToNext, recapPages } from '@/lib/recap-logic';
import { useApi } from '@/lib/session';
import { CAPTURE, shareCardImage } from '@/lib/share-image';
import { useSettings, useToast } from '@/lib/stores';
import { NIGHT, Space } from '@/theme';

/** How long a page stays before the next one. */
const PAGE_MS = 7000;

/**
 * « Ta rétro », full screen, like the stories it borrows its gestures from:
 * the pages turn by themselves, a tap goes on (or back, on the left), a finger
 * held pauses. The last one stays: the card to share.
 */
export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const query = useRecap(id);
  const recap = query.data;
  // Where the days stand, for the last page (« Prochaine rétro dans… »).
  const logged = useProgress().data?.families.find((f) => f.family === 'days')?.count ?? null;
  useEffect(() => {
    if (!id) dismiss();
  }, [id]);

  return (
    <View style={{ flex: 1, backgroundColor: NIGHT.bg }}>
      <StatusBar style="light" />
      {recap ? (
        <Story key={recap.id} recap={recap} logged={logged} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.xxl }}>
          {query.error ? (
            <Txt color="#FFFFFF" style={{ textAlign: 'center' }}>
              {t(isNetworkError(query.error) ? 'common.offline' : 'recap.failed')}
            </Txt>
          ) : (
            <ActivityIndicator color="#FFFFFF" />
          )}
        </View>
      )}
      <IconButton label={t('common.close')} variant="glass" size={38} icon={<X size={20} color="#FFFFFF" />} onPress={dismiss} style={{ position: 'absolute', top: insets.top + 24, right: Space.lg }} />
    </View>
  );
}

/** Whether the pages may turn by themselves: never for someone listening to them, or who asked for less motion. */
function useTurning(): boolean {
  const reduced = useReducedMotion();
  const [listening, setListening] = useState(false);
  useEffect(() => {
    // A browser can't tell (react-native-web always answers yes).
    if (Platform.OS === 'web') return;
    let here = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => here && setListening(on));
    const change = AccessibilityInfo.addEventListener('screenReaderChanged', setListening);
    return () => {
      here = false;
      change.remove();
    };
  }, []);
  return !reduced && !listening;
}

function Story({ recap: opened, logged }: { recap: Recap; logged: number | null }) {
  const { t } = useI18n();
  const api = useApi();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Told as it was when it opened: a meal sent meanwhile must not change the pages under the finger.
  const [recap] = useState(opened);
  const pages = recapPages(recap);
  const last = pages.length - 1;
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const turning = useTurning();
  const page = pages[index]!;
  const go = (step: 1 | -1) => setIndex((i) => Math.min(last, Math.max(0, i + step)));

  // Opened is seen: Today stops offering it, and the ones before it.
  useEffect(() => {
    const { recapSeenTo, set } = useSettings.getState();
    if (recap.to > recapSeenTo) set({ recapSeenTo: recap.to });
  }, [recap.to]);
  useEffect(() => feedback.recapOpened(), []);

  // The photos of the pages to come, fetched ahead (a browser would ask for them without the account's headers).
  const ahead = [recap.dish?.photoId, ...recap.photos].flatMap((photo) => (photo ? [api.photoUrl(photo)] : [])).join('\n');
  const { authHeaders } = api;
  useEffect(() => {
    const remote = Platform.OS === 'web' ? [] : ahead.split('\n').filter((url) => url.startsWith('http'));
    if (remote.length) void Image.prefetch(remote, { headers: authHeaders }).catch(() => undefined);
  }, [ahead, authHeaders]);

  // The page's time, and the bar that shows it. A finger held stops both; they pick up where they were.
  const fill = useSharedValue(0);
  const spent = useRef({ index: -1, ms: 0 });
  useEffect(() => {
    if (spent.current.index !== index) {
      spent.current = { index, ms: 0 };
      fill.set(0);
    }
    if (!turning || index === last) {
      fill.set(1);
      return;
    }
    if (held) return;
    const left = Math.max(0, PAGE_MS - spent.current.ms);
    const start = Date.now();
    fill.set(withTiming(1, { duration: left, easing: Easing.linear }));
    const timer = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), left);
    return () => {
      clearTimeout(timer);
      cancelAnimation(fill);
      if (spent.current.index === index) spent.current.ms += Date.now() - start;
    };
  }, [index, held, turning, last, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const tapped = (step: 1 | -1) => {
    haptics.tap();
    go(step);
  };
  const light = page === 'intro' || page === 'end' ? MOMENT_LIGHTS[recap.kind] : PAGE_LIGHTS[page];

  return (
    <View style={{ flex: 1 }}>
      <Skyline light={light} x={0.14 + (0.72 * index) / Math.max(1, last)} width={width} height={height} />

      {/* The taps, under the page: only the last one has something of its own to press. */}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('recap.previous')}
          disabled={index === 0}
          onPress={() => tapped(-1)}
          onLongPress={() => setHeld(true)}
          onPressOut={() => setHeld(false)}
          delayLongPress={200}
          style={{ flex: 3 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('recap.next')}
          disabled={index === last}
          onPress={() => tapped(1)}
          onLongPress={() => setHeld(true)}
          onPressOut={() => setHeld(false)}
          delayLongPress={200}
          style={{ flex: 7 }}
        />
      </View>

      {/* Above the horizon, where the light is the strongest. */}
      <Animated.View
        key={`${page}-body`}
        pointerEvents={page === 'end' ? 'box-none' : 'none'}
        exiting={FadeOut.duration(140)}
        style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 72, paddingBottom: page === 'end' ? insets.bottom + Space.xxl : Math.max(insets.bottom + Space.xxl, height * 0.08 + Space.lg), paddingHorizontal: Space.xxl, alignItems: 'center' }]}>
        <View pointerEvents={page === 'end' ? 'box-none' : 'none'} style={{ flex: 1, width: '100%', maxWidth: 460, alignItems: 'center', justifyContent: 'center', gap: Space.lg }}>
          {page === 'end' ? <End recap={recap} logged={logged} /> : <RecapPageBody page={page} recap={recap} light={light} />}
        </View>
      </Animated.View>

      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: insets.top + 10, left: Space.md, right: Space.md, flexDirection: 'row', gap: 4 }}>
        {pages.map((p, i) => (
          <View key={p} style={{ flex: 1, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' }}>
            {i < index ? <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} /> : i === index ? <Animated.View style={[{ height: '100%', backgroundColor: '#FFFFFF' }, fillStyle]} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** The last page: the card lands with its confetti, ready to be shared. */
function End({ recap, logged }: { recap: Recap; logged: number | null }) {
  const { t, plural } = useI18n();
  const words = useRecapWords();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const showToast = useToast((s) => s.show);
  const capture = useRef<Svg>(null);
  const [sharing, setSharing] = useState(false);
  const [landed, setLanded] = useState(false);
  const light = MOMENT_LIGHTS[recap.kind];

  const land = useSharedValue(0);
  useEffect(() => {
    land.set(withDelay(120, withSpring(1, { damping: 12, stiffness: 130 })));
    const timer = setTimeout(() => {
      setLanded(true);
      haptics.success();
    }, 320);
    return () => clearTimeout(timer);
  }, [land]);
  const landStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, land.value * 2), transform: [{ translateY: (1 - land.value) * 160 }, { scale: 0.75 + 0.25 * land.value }] }));

  const share = async () => {
    const message = t('milestone.shareText', { title: words.title(recap) });
    setSharing(true);
    try {
      await shareCardImage(capture.current, { name: `symbiose-recap-${recap.id.replace('.', '-')}`, title: t('recap.shareTitle'), message });
    } catch {
      // No image (an older build, a browser without it): the words alone.
      await Share.share({ message }).catch(() => showToast({ message: t('milestone.shareFailed') }));
    } finally {
      setSharing(false);
    }
  };

  // What the words and the buttons leave.
  const cardWidth = Math.min(width - Space.xxxl * 2, (height - insets.top - insets.bottom - 370) * 0.8, 340);
  return (
    <>
      {/* The card as it is shared, laid out at the image's own size (`CAPTURE`), out of sight. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, left: -CAPTURE.width - width }}>
        <RecapCard ref={capture} recap={recap} width={CAPTURE.width} />
      </View>
      <View pointerEvents="none" style={{ alignItems: 'center', justifyContent: 'center' }}>
        {/* The shadow outside, the rounded clip inside: one view can't do both on iOS. */}
        <Animated.View style={[{ borderRadius: 24, boxShadow: '0 18px 44px rgba(0,0,0,0.3)' }, landStyle]}>
          <View style={{ borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' }}>
            <RecapCard recap={recap} width={cardWidth} />
          </View>
        </Animated.View>
        {landed ? <Confetti colors={['#FFFFFF', '#FFD066', light.core, light.mid, light.deep]} /> : null}
      </View>
      <Animated.View pointerEvents="none" entering={FadeInDown.delay(420).duration(380)} style={{ alignItems: 'center', gap: 4 }}>
        <Txt variant="title" color="#FFFFFF" style={{ fontSize: 26, lineHeight: 33, textAlign: 'center' }}>
          {t('recap.end.lead')}
        </Txt>
        {logged ? (
          <Txt variant="accent" color="rgba(255,255,255,0.92)" style={{ fontSize: 18, lineHeight: 24, textAlign: 'center' }}>
            {plural('recap.end.next', daysToNext(logged, RECAP_EVERY))}
          </Txt>
        ) : null}
      </Animated.View>
      <Animated.View entering={FadeIn.delay(620).duration(300)} style={{ alignSelf: 'stretch', gap: Space.xs }}>
        <Button title={t('recap.share')} palette={NIGHT} icon={<Share2 size={18} color={NIGHT.onInverted} />} loading={sharing} onPress={() => void share()} />
        <Pressable onPress={dismiss} accessibilityRole="button" style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="label" color="#FFFFFF" style={{ fontSize: 16 }}>
            {t('common.done')}
          </Txt>
        </Pressable>
      </Animated.View>
    </>
  );
}
