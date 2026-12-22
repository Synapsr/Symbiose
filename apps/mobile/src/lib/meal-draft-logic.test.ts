import type { FoodItem } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { afterSave, portionBases } from './meal-draft-logic';

const items = (...grams: number[]) => grams.map((g, i) => ({ id: `i${i}`, grams: g }) as FoodItem);

describe('afterSave', () => {
  it('drops what was saved', () => {
    const list = items(100);
    expect(afterSave({ items: list, title: 'Gratin' }, { items: list, title: 'Gratin' })).toEqual({});
  });

  it('keeps what changed again while it was being saved', () => {
    const later = items(200);
    expect(afterSave({ items: later, favorite: true }, { items: items(100), favorite: true })).toEqual({ items: later });
  });
});

describe('portionBases', () => {
  it('keeps the first portion of a food, however it changes', () => {
    const first = portionBases({}, items(320, 50));
    expect(portionBases(first, items(160, 50))).toBe(first);
  });

  it('starts a food that came later from its own portion', () => {
    expect(portionBases({ i0: 320 }, [...items(160), { id: 'new', grams: 80 }])).toEqual({ i0: 320, new: 80 });
  });
});
