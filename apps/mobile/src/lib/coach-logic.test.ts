import { describe, expect, it } from 'vitest';

import { coachIdeas, ideasAreBack } from './coach-logic';

describe('coachIdeas', () => {
  it('starts with the next meal, and the day once it is over', () => {
    expect([8, 11, 16, 19, 23, 2].map((hour) => coachIdeas(hour)[0])).toEqual([
      'coach.idea.breakfast',
      'coach.idea.lunch',
      'coach.idea.snack',
      'coach.idea.dinner',
      'coach.idea.day',
      'coach.idea.day',
    ]);
  });
});

describe('ideasAreBack', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const at = (time: string, kind?: 'morning') => ({ role: 'assistant' as const, createdAt: `2026-12-22T${time}:00Z`, ...(kind ? { kind } : {}) });

  it('waits for the conversation to go quiet', () => {
    expect(ideasAreBack([], now)).toBe(false);
    expect(ideasAreBack([at('11:30')], now)).toBe(false);
    expect(ideasAreBack([at('08:00'), at('10:30')], now)).toBe(true);
  });

  it('offers them under a check-in the coach wrote on its own', () => {
    expect(ideasAreBack([at('11:55', 'morning')], now)).toBe(true);
    expect(ideasAreBack([at('08:00', 'morning'), at('11:55')], now)).toBe(false);
  });
});
