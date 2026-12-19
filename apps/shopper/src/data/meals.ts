import { product } from '@bokku/shared/catalog';

// How much of each thing one person eats, in the unit the product is sold by.
export type Meal = { id: string; name: string; needs: [string, number][] };

export const meals: Meal[] = [
  { id: 'jollof', name: 'Jollof rice', needs: [['rice5', 0.15], ['tomato', 0.07], ['oil1', 0.04], ['cubes', 0.5], ['salt', 0.004]] },
  { id: 'beans', name: 'Beans and garri', needs: [['beans', 0.12], ['garri', 0.1], ['palmoil', 0.04], ['cubes', 0.5], ['salt', 0.004]] },
  { id: 'noodles', name: 'Noodles and eggs', needs: [['noodle', 1.5], ['eggs', 1], ['oil1', 0.02]] },
  { id: 'breakfast', name: 'Bread, eggs and tea', needs: [['bread', 0.16], ['eggs', 2], ['tea', 1], ['milkpowder', 0.02], ['sugar', 0.015], ['butter', 0.015]] },
  { id: 'spaghetti', name: 'Spaghetti and stew', needs: [['spaghetti', 0.11], ['tomato', 0.08], ['oil1', 0.04], ['cubes', 0.5]] },
];

/** Whole packs to buy for this many people. */
export const shopFor = (m: Meal, people: number) =>
  m.needs.map(([id, each]) => ({ id, qty: Math.max(1, Math.ceil((each * people) / product(id).amount - 0.02)) }));
