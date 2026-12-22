import { describe, expect, it } from 'vitest';

import { productToItem } from './openfoodfacts';

const kcalOf = (nutriments: Record<string, number>) => productToItem('3000000000000', { product_name: 'Test', nutriments }, 'fr')?.per100g.kcal;

describe('barcode products', () => {
  it('keeps the energy printed on a sweet wine or a sugar-free sweet', () => {
    expect(kcalOf({ 'energy-kcal_100g': 150, carbohydrates_100g: 14, sugars_100g: 14, alcohol_100g: 17 })).toBe(150);
    expect(kcalOf({ 'energy-kcal_100g': 0, carbohydrates_100g: 100, polyols_100g: 100 })).toBe(0);
    expect(kcalOf({ 'energy-kcal_100g': 240, carbohydrates_100g: 98, polyols_100g: 97 })).toBe(240);
  });

  it('still corrects an energy its macros can’t explain', () => {
    // Kilojoules typed as kilocalories.
    expect(kcalOf({ 'energy-kcal_100g': 1550, proteins_100g: 6, carbohydrates_100g: 60, fat_100g: 12, fiber_100g: 3 })).toBe(378);
  });
});
