/**
 * « Ta rétro » on the phone, kept free of React Native so it can be unit
 * tested on its own: which pages a recap has, when it is offered on Today,
 * and what its shared card says.
 */
import { addDays, type Recap, type RecapRef } from '@symbiose/shared';

export type RecapPage = 'intro' | 'meals' | 'foods' | 'dish' | 'rhythm' | 'strength' | 'shift' | 'beside' | 'photos' | 'end';

/** Fewer photos than this don't make an album. */
const ALBUM = 4;

/** The recap's pages, in order: only those with something to say. */
export function recapPages(recap: Recap): RecapPage[] {
  const beside = recap.cravingsResisted > 0 || recap.activity !== null || recap.waterMl !== null;
  const pages: [RecapPage, boolean][] = [
    ['intro', true],
    ['meals', recap.meals > 0],
    ['foods', recap.topFoods.length > 0],
    ['dish', recap.dish !== null],
    ['rhythm', recap.rhythm !== null],
    ['strength', recap.strength !== null],
    ['shift', recap.shift !== null],
    ['beside', beside],
    ['photos', recap.photos.length >= ALBUM],
    ['end', true],
  ];
  return pages.filter(([, there]) => there).map(([page]) => page);
}

/** The recaps as « Ta progression » lists them: two milestones that tell the very same days show once. */
export function shownRecaps(recaps: readonly RecapRef[]): RecapRef[] {
  return recaps.filter((recap, i) => recaps.findIndex((r) => r.from === recap.from && r.to === recap.to) === i);
}

/** Offered on Today for this long, unless it is opened or waved away first. */
const INVITE_DAYS = 14;

/**
 * The recap Today offers: the latest one, until it has been opened. A
 * milestone's as soon as it is reached (its own page offers it too); the
 * others from the next morning, once their last day is over.
 */
export function recapInvite(recaps: readonly RecapRef[] | undefined, today: string, seenTo: string): RecapRef | null {
  const ready = recaps?.find((r) => r.kind !== 'every' || r.to < today);
  return ready && ready.to > seenTo && ready.to >= addDays(today, -INVITE_DAYS) ? ready : null;
}

export type CardStat = 'meals' | 'foods' | 'cravings' | 'sessions';

/** The shared card's figures, four at most: what was done, never what it weighed. */
export function cardStats(recap: Recap): { stat: CardStat; value: number }[] {
  const stats: { stat: CardStat; value: number }[] = [
    { stat: 'meals', value: recap.meals },
    { stat: 'foods', value: recap.foods },
    { stat: 'cravings', value: recap.cravingsResisted },
    { stat: 'sessions', value: recap.activity?.sessions ?? 0 },
  ];
  return stats.filter((s) => s.value > 0);
}

/** A title drawn in the card, where text doesn't wrap by itself: lines of about `max` characters, never cutting a word. */
export function wrapWords(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Days left to log before the next recap that comes every `every` days. */
export function daysToNext(logged: number, every: number): number {
  return every - (logged % every);
}
