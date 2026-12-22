import { describe, expect, it } from 'vitest';

import { foodKey } from './meals';

describe('foodKey', () => {
  it('is the same however a food is written', () => {
    expect(foodKey('Bœuf bourguignon')).toBe('boeuf bourguignon');
    expect(foodKey('ŒUFS brouillés')).toBe(foodKey('oeufs brouilles'));
  });
});
