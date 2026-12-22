import type { RecapRef } from '@symbiose/shared';

import type { HorizonLight } from '@/components/ui/horizon';
import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import type { RecapPage } from '@/lib/recap-logic';

/**
 * One light per page, in the order of the spectrum, so that each page's melts
 * into the next one's: from cyan through violet to the warm end. The first and
 * last pages have the recap's own (`MOMENT_LIGHTS`), the photos the only grey:
 * the colours are theirs.
 */
export const PAGE_LIGHTS: Record<Exclude<RecapPage, 'intro' | 'end'>, HorizonLight> = {
  meals: { core: '#D2FFFB', mid: '#12D8E6', deep: '#1550F5' },
  foods: { core: '#D5EBFF', mid: '#3E9BFF', deep: '#3A2BF0' },
  dish: { core: '#E0DAFF', mid: '#7B6BFF', deep: '#7A1FE8' },
  rhythm: { core: '#F3DBFF', mid: '#B055FF', deep: '#B013B8' },
  strength: { core: '#FFDBF2', mid: '#FF4FB0', deep: '#8A1BE0' },
  shift: { core: '#FFE0D9', mid: '#FF5468', deep: '#B3128F' },
  beside: { core: '#FFEBC4', mid: '#FF8A1F', deep: '#D3134F' },
  photos: { core: '#FFFFFF', mid: '#8FA3AD', deep: '#2A3A48' },
};

/** « Tes 50 premiers jours », « Jours 31 à 45 », and the days it covers. */
export function useRecapWords() {
  const { t, plural, locale } = useI18n();
  return {
    title: (recap: RecapRef) => (recap.kind === 'every' ? t('recap.title.every', { from: recap.value - recap.days + 1, to: recap.value }) : plural(`recap.title.${recap.kind}`, recap.value)),
    dates: (recap: RecapRef, month: 'long' | 'short' = 'long') => `${formatDate(recap.from, locale, { day: 'numeric', month })} – ${formatDate(recap.to, locale, { day: 'numeric', month })}`,
  };
}
