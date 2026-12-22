import type { FoodItem } from '@symbiose/shared';
import { describe, expect, it } from 'vitest';

import { afterSave, draftItems, portionBases, toPatch, withChanges } from './meal-draft-logic';

const items = (...grams: number[]) => grams.map((g, i) => ({ id: `i${i}`, grams: g }) as FoodItem);

describe('afterSave', () => {
  it('drops what was saved', () => {
    expect(afterSave({ grams: { i0: 100 }, removed: ['i1'], title: 'Gratin' }, { grams: { i0: 100 }, removed: ['i1'], title: 'Gratin' })).toEqual({});
  });

  it('keeps what changed again while it was being saved', () => {
    expect(afterSave({ grams: { i0: 200, i1: 50 }, favorite: true }, { grams: { i0: 100, i1: 50 }, favorite: true })).toEqual({ grams: { i0: 200 } });
    expect(afterSave({ title: 'Gratin', removed: ['i0', 'i1'] }, { title: 'Grat', removed: ['i0'] })).toEqual({ title: 'Gratin', removed: ['i1'] });
  });
});

describe('the foods of a draft', () => {
  const draft = withChanges({ grams: { i0: 50 }, removed: ['i1'] }, { grams: { i2: 80 }, title: 'Goûter' });

  it('gathers the changes, the later winning', () => {
    expect(draft).toEqual({ grams: { i0: 50, i2: 80 }, removed: ['i1'], title: 'Goûter' });
    expect(withChanges(draft, { grams: { i0: 60 }, removed: ['i3'] })).toMatchObject({ grams: { i0: 60, i2: 80 }, removed: ['i1', 'i3'] });
  });

  it('go over the foods the meal has now: a course that landed meanwhile stays', () => {
    expect(draftItems(items(100, 100, 100, 30), draft).map((i) => [i.id, i.grams])).toEqual([
      ['i0', 50],
      ['i2', 80],
      ['i3', 30],
    ]);
    expect(toPatch(draft, items(100, 100))).toEqual({ title: 'Goûter', items: [{ id: 'i0', grams: 50 }] });
    expect(toPatch({ title: 'Goûter' }, items(100))).toEqual({ title: 'Goûter' });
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
