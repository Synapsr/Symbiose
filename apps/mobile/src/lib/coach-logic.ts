import type { CoachMessage } from '@symbiose/shared';

import type { TranslationKey } from '@/i18n';

/** Questions ready to send, for this moment of the day: the first ones are about what comes next. */
export function coachIdeas(hour: number): TranslationKey[] {
  if (hour >= 5 && hour < 10) return ['coach.idea.breakfast', 'coach.idea.lunch', 'coach.idea.week', 'coach.idea.goals'];
  if (hour >= 10 && hour < 14) return ['coach.idea.lunch', 'coach.idea.dinner', 'coach.idea.week', 'coach.idea.goals'];
  if (hour >= 14 && hour < 18) return ['coach.idea.snack', 'coach.idea.dinner', 'coach.idea.sugar', 'coach.idea.week'];
  if (hour >= 18 && hour < 21) return ['coach.idea.dinner', 'coach.idea.day', 'coach.idea.week', 'coach.idea.goals'];
  return ['coach.idea.day', 'coach.idea.hungry', 'coach.idea.week', 'coach.idea.goals'];
}

/** A conversation left this long is over: opening the coach again starts another. */
const QUIET_MS = 60 * 60_000;

/** Whether the ideas come back above the composer: nothing said for a while, or the coach spoke first. */
export function ideasAreBack(messages: readonly Pick<CoachMessage, 'role' | 'kind' | 'createdAt'>[], now: number): boolean {
  const last = messages.at(-1);
  return Boolean(last && (last.kind === 'morning' || now - Date.parse(last.createdAt) > QUIET_MS));
}
