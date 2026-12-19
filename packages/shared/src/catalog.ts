export type PackKind =
  | 'loaf' | 'eggs' | 'tub' | 'sack' | 'pillow' | 'case' | 'slim' | 'bottle' | 'jug'
  | 'tin' | 'box' | 'pouch' | 'can' | 'carton' | 'bale' | 'bar' | 'tube' | 'rolls';

export type Product = {
  id: string;
  name: string;
  short: string;
  size: string;
  amount: number;
  unit: 'kg' | 'litre' | 'egg' | 'pack' | 'roll' | 'bottle' | 'bag' | 'piece';
  price: number;
  aisle: string;
  kind: PackKind;
  tone: string;
  label: string;
  words: string[];
  barcode: string;
  swap?: string;
  scale?: number;
};

export const aisles = [
  { id: 'bread', name: 'Bread and eggs' },
  { id: 'grains', name: 'Rice and swallow' },
  { id: 'noodles', name: 'Noodles and pasta' },
  { id: 'cooking', name: 'Oil and seasoning' },
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'drinks', name: 'Drinks' },
  { id: 'washing', name: 'Washing' },
  { id: 'bath', name: 'Bathroom' },
] as const;

function ean(n: number): string {
  const base = `615000000${String(n).padStart(3, '0')}`;
  const sum = [...base].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return base + ((10 - (sum % 10)) % 10);
}

type Row = Omit<Product, 'barcode'>;

// Sample range and sample prices. Replace with the real product feed.
const rows: Row[] = [
  { id: 'bread', name: 'Family loaf', short: 'bread', size: '800 g', amount: 0.8, unit: 'kg', price: 1500, aisle: 'bread', kind: 'loaf', tone: '#C9772B', label: 'Bread', words: ['bread', 'loaf', 'agege', 'buredi'] },
  { id: 'eggs', name: 'Eggs, half crate', short: 'eggs', size: '15 eggs', amount: 15, unit: 'egg', price: 2900, aisle: 'bread', kind: 'eggs', tone: '#B98B5E', label: 'Eggs', words: ['egg', 'eggs', 'crate', 'eyin'] },
  { id: 'butter', name: 'Table spread', short: 'spread', size: '450 g', amount: 0.45, unit: 'kg', price: 1850, aisle: 'bread', kind: 'tub', tone: '#F2B705', label: 'Spread', words: ['butter', 'margarine', 'spread', 'blueband'] },

  { id: 'rice5', name: 'Long grain rice', short: 'rice', size: '5 kg', amount: 5, unit: 'kg', price: 8900, aisle: 'grains', kind: 'sack', tone: '#D8432B', scale: 0.8, label: 'Rice', words: ['rice', 'iresi', 'shinkafa'] },
  { id: 'rice10', name: 'Long grain rice', short: 'big rice', size: '10 kg', amount: 10, unit: 'kg', price: 17200, aisle: 'grains', kind: 'sack', tone: '#A92A1B', label: 'Rice', words: ['rice', 'iresi', 'shinkafa', 'big'], swap: 'rice5' },
  { id: 'beans', name: 'Brown beans', short: 'beans', size: '2 kg', amount: 2, unit: 'kg', price: 3400, aisle: 'grains', kind: 'pouch', tone: '#8C4A2F', label: 'Beans', words: ['beans', 'ewa', 'oloyin'] },
  { id: 'garri', name: 'Ijebu garri', short: 'garri', size: '2 kg', amount: 2, unit: 'kg', price: 2100, aisle: 'grains', kind: 'pouch', tone: '#E3A51B', label: 'Garri', words: ['garri', 'gari', 'ijebu', 'eba'] },
  { id: 'semo', name: 'Semolina', short: 'semo', size: '2 kg', amount: 2, unit: 'kg', price: 2950, aisle: 'grains', kind: 'sack', tone: '#2E7D4F', label: 'Semo', words: ['semo', 'semolina', 'semovita', 'swallow'] },
  { id: 'elubo', name: 'Yam flour', short: 'yam flour', size: '1 kg', amount: 1, unit: 'kg', price: 2600, aisle: 'grains', kind: 'pouch', tone: '#6B4A3A', label: 'Elubo', words: ['elubo', 'amala', 'yam', 'flour'] },

  { id: 'noodle', name: 'Chicken noodles', short: 'noodles', size: '70 g', amount: 1, unit: 'pack', price: 250, aisle: 'noodles', kind: 'pillow', tone: '#E2571E', label: 'Noodles', words: ['noodle', 'noodles', 'indomie'] },
  { id: 'noodles40', name: 'Chicken noodles', short: 'carton of noodles', size: 'Carton of 40', amount: 40, unit: 'pack', price: 9200, aisle: 'noodles', kind: 'case', tone: '#C08A52', label: 'Noodles', words: ['noodle', 'noodles', 'indomie', 'carton'] },
  { id: 'spaghetti', name: 'Spaghetti', short: 'spaghetti', size: '500 g', amount: 0.5, unit: 'kg', price: 980, aisle: 'noodles', kind: 'slim', tone: '#1F5FBF', label: 'Spaghetti', words: ['spaghetti', 'spag', 'pasta', 'macaroni'] },

  { id: 'oil1', name: 'Vegetable oil', short: 'oil', size: '1 litre', amount: 1, unit: 'litre', price: 3100, aisle: 'cooking', kind: 'bottle', tone: '#F0B400', label: 'Oil', words: ['oil', 'vegetable', 'groundnut', 'kings', 'epo'] },
  { id: 'oil3', name: 'Vegetable oil', short: 'big oil', size: '3 litres', amount: 3, unit: 'litre', price: 8700, aisle: 'cooking', kind: 'jug', tone: '#F0B400', label: 'Oil', words: ['oil', 'vegetable', 'groundnut', 'kings', 'big'], swap: 'oil1' },
  { id: 'palmoil', name: 'Palm oil', short: 'palm oil', size: '1 litre', amount: 1, unit: 'litre', price: 2300, aisle: 'cooking', kind: 'bottle', tone: '#C8371A', label: 'Palm oil', words: ['palm', 'red', 'oil', 'epo', 'pupa'] },
  { id: 'tomato', name: 'Tomato paste', short: 'tomato paste', size: '210 g', amount: 0.21, unit: 'kg', price: 750, aisle: 'cooking', kind: 'tin', tone: '#CF2E24', label: 'Tomato', words: ['tomato', 'tomatoes', 'paste', 'gino', 'derica'] },
  { id: 'cubes', name: 'Seasoning cubes', short: 'seasoning', size: '48 cubes', amount: 48, unit: 'piece', price: 930, aisle: 'cooking', kind: 'pouch', tone: '#D9A400', label: 'Cubes', words: ['cubes', 'cube', 'seasoning', 'maggi', 'knorr'] },
  { id: 'salt', name: 'Table salt', short: 'salt', size: '1 kg', amount: 1, unit: 'kg', price: 480, aisle: 'cooking', kind: 'pouch', tone: '#2C6FB7', label: 'Salt', words: ['salt', 'iyo'] },

  { id: 'milkpowder', name: 'Milk powder', short: 'milk', size: '360 g', amount: 0.36, unit: 'kg', price: 4300, aisle: 'breakfast', kind: 'pouch', tone: '#2F6FD0', label: 'Milk', words: ['milk', 'powder', 'peak', 'dano', 'wara'], swap: 'evap' },
  { id: 'evap', name: 'Evaporated milk', short: 'tin milk', size: '160 g', amount: 0.16, unit: 'kg', price: 850, aisle: 'breakfast', kind: 'tin', tone: '#2F6FD0', label: 'Milk', words: ['evaporated', 'tin', 'milk', 'liquid'] },
  { id: 'cornflakes', name: 'Corn flakes', short: 'corn flakes', size: '350 g', amount: 0.35, unit: 'kg', price: 2400, aisle: 'breakfast', kind: 'box', tone: '#E8830C', label: 'Flakes', words: ['cornflakes', 'corn', 'flakes', 'cereal'] },
  { id: 'cocoa', name: 'Chocolate drink', short: 'chocolate drink', size: '400 g', amount: 0.4, unit: 'kg', price: 3600, aisle: 'breakfast', kind: 'tin', tone: '#6A3A22', label: 'Choco', words: ['milo', 'bournvita', 'ovaltine', 'chocolate', 'cocoa', 'choco'] },
  { id: 'tea', name: 'Black tea', short: 'tea', size: '26 bags', amount: 26, unit: 'bag', price: 930, aisle: 'breakfast', kind: 'box', tone: '#B5341F', label: 'Tea', words: ['tea', 'lipton', 'teabags'] },
  { id: 'sugar', name: 'White sugar', short: 'sugar', size: '500 g', amount: 0.5, unit: 'kg', price: 950, aisle: 'breakfast', kind: 'pouch', tone: '#3E8FB0', label: 'Sugar', words: ['sugar', 'suga', 'dangote'] },

  { id: 'water', name: 'Table water', short: 'water', size: '12 bottles', amount: 12, unit: 'bottle', price: 2000, aisle: 'drinks', kind: 'bale', tone: '#4AA3DF', label: 'Water', words: ['water', 'omi', 'eva'] },
  { id: 'malt', name: 'Malt drink', short: 'malt', size: '33 cl', amount: 0.33, unit: 'litre', price: 600, aisle: 'drinks', kind: 'can', tone: '#5C2A1C', label: 'Malt', words: ['malt', 'maltina', 'amstel'] },
  { id: 'juice', name: 'Orange juice', short: 'juice', size: '1 litre', amount: 1, unit: 'litre', price: 1600, aisle: 'drinks', kind: 'carton', tone: '#F08A00', label: 'Juice', words: ['juice', 'orange', 'chivita', 'hollandia'] },

  { id: 'detergent', name: 'Detergent', short: 'detergent', size: '850 g', amount: 0.85, unit: 'kg', price: 1650, aisle: 'washing', kind: 'pouch', tone: '#1C8A72', label: 'Wash', words: ['detergent', 'omo', 'ariel', 'waw', 'washing', 'powder'] },
  { id: 'bleach', name: 'Bleach', short: 'bleach', size: '1 litre', amount: 1, unit: 'litre', price: 850, aisle: 'washing', kind: 'bottle', tone: '#3A66C4', label: 'Bleach', words: ['bleach', 'hypo', 'jik'] },
  { id: 'dish', name: 'Dish liquid', short: 'dish liquid', size: '750 ml', amount: 0.75, unit: 'litre', price: 1300, aisle: 'washing', kind: 'bottle', tone: '#4C9A2A', label: 'Dishes', words: ['dish', 'plate', 'liquid', 'mama', 'lemon', 'morning', 'fresh'] },

  { id: 'tissue', name: 'Toilet tissue', short: 'tissue', size: '4 rolls', amount: 4, unit: 'roll', price: 1400, aisle: 'bath', kind: 'rolls', tone: '#7C9BD6', label: 'Tissue', words: ['tissue', 'toilet', 'roll', 'rolls', 'paper'] },
  { id: 'soap', name: 'Bath soap', short: 'soap', size: '110 g', amount: 0.11, unit: 'kg', price: 520, aisle: 'bath', kind: 'bar', tone: '#D4588A', label: 'Soap', words: ['soap', 'lux', 'dettol', 'joy', 'bath', 'ose'] },
  { id: 'toothpaste', name: 'Toothpaste', short: 'toothpaste', size: '130 g', amount: 0.13, unit: 'kg', price: 1150, aisle: 'bath', kind: 'tube', tone: '#D4332F', label: 'Mint', words: ['toothpaste', 'closeup', 'oral', 'macleans', 'paste', 'tooth'] },
];

export const products: Product[] = rows.map((r, i) => ({ ...r, barcode: ean(i + 1) }));

const byId = new Map(products.map((p) => [p.id, p]));
const byCode = new Map(products.map((p) => [p.barcode, p]));

export function product(id: string): Product {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown product ${id}`);
  return p;
}
export const maybeProduct = (id: string) => byId.get(id);
export const productByBarcode = (code: string) => byCode.get(code.trim());

export type Level = 'none' | 'few' | 'plenty';

/** Puts today's prices from the server onto the built in range. */
export function applyPrices(feed: { id: string; price: number }[]): void {
  for (const f of feed) {
    const p = byId.get(f.id);
    if (p && Number.isInteger(f.price) && f.price > 0) p.price = f.price;
  }
}

// Same thing in another size that costs less per unit.
export function betterSize(p: Product): { other: Product; savedPerUnit: number } | null {
  let best: Product | null = null;
  for (const o of products) {
    if (o.id === p.id || o.name !== p.name || o.unit !== p.unit) continue;
    if (o.price / o.amount < (best ? best.price / best.amount : p.price / p.amount)) best = o;
  }
  return best ? { other: best, savedPerUnit: p.price / p.amount - best.price / best.amount } : null;
}
