/**
 * Single source of truth for PENNY garment color swatches and filter families.
 * Every color name maps to a true-to-fabric hex value (and optional pattern style)
 * so swatches stay consistent across Shop filters, ProductCard, ProductModal, and Admin.
 */

export const COLOR_PALETTE_MAP = {
  // Core Neutrals
  black: '#1A1A1A',
  'washed black': '#2F3032',
  charcoal: '#36393F',
  white: '#FFFFFF',
  'off-white': '#F7F5EE',
  'off white': '#F7F5EE',
  ivory: '#FAF6E9',
  cream: '#F3ECD8',
  linen: '#EAE0D0',
  oatmeal: '#DFD5C3',
  bone: '#DFD5C3',
  beige: '#D8C7AE',
  ecru: '#D5C8B0',
  sand: '#C8B598',
  taupe: '#8B7D70',
  'ash/grey': '#A8ABB0',
  'ash / grey': '#A8ABB0',
  'ash/gray': '#A8ABB0',
  ash: '#A8ABB0',
  'heather grey': '#A8ABB0',
  'heather gray': '#A8ABB0',
  grey: '#80848A',
  gray: '#80848A',
  'slate grey': '#64748B',
  'slate gray': '#64748B',
  silver: '#C4C7CC',

  // Earth Tones
  olive: '#556B2F',
  'army green': '#4B5320',
  sage: '#9CAF88',
  'forest green': '#1B4332',
  'hunter green': '#264B38',
  green: '#2D6A4F',
  emerald: '#1E7F5C',
  khaki: '#B6A27E',
  tan: '#C9A47B',
  camel: '#C19A6B',
  'natural wood': '#B5895A',
  'coffee brown': '#4B3121',
  coffee: '#4B3121',
  brown: '#6B4423',
  mocha: '#6F4E37',
  chocolate: '#3D2314',
  espresso: '#2C1B12',
  terracotta: '#C9684B',
  clay: '#B66A50',
  rust: '#A8421B',
  brick: '#9E3A2F',

  // Seasonal Accents
  burgundy: '#6B1D2F',
  wine: '#722F37',
  maroon: '#5C111E',
  red: '#B91C1C',
  crimson: '#991B1B',
  'burnt orange': '#C8501A',
  orange: '#E86F1C',
  amber: '#D97706',
  mustard: '#C9971B',
  gold: '#C59B27',
  yellow: '#EAB308',
  'baby pink': '#F4B8C4',
  pink: '#F29CB0',
  blush: '#DDA0A8',
  'dusty pink': '#DDA0A8',
  rose: '#C85A72',
  coral: '#EE7A68',
  peach: '#F6C1A0',
  'sky blue': '#87CEEB',
  'striped sky blue': '#87CEEB',
  'baby blue': '#9AD1F0',
  'washed blue': '#6D8BA6',
  blue: '#2B5EA7',
  'royal blue': '#2653B8',
  navy: '#162447',
  'navy blue': '#162447',
  'dark navy': '#111C38',
  'raw indigo': '#1E2B48',
  indigo: '#2B3A67',
  plum: '#673147',
  mauve: '#9E7B8C',
  lilac: '#C4A5D0',
  lavender: '#C8BFE7',
};

const STRIPED_COLORS = new Set(['striped sky blue']);

const normalizeColorName = (colorName) =>
  String(colorName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/**
 * Resolves a color name to an accurate hex string.
 * Prioritizes the curated palette over stale saved hex values so known colors
 * always match their true shade.
 */
export function getColorHex(colorName, fallbackHex = null) {
  if (!colorName || typeof colorName !== 'string') {
    return fallbackHex && fallbackHex.startsWith('#') ? fallbackHex : '#CCCCCC';
  }

  const trimmed = colorName.trim();
  if (trimmed.startsWith('#')) return trimmed;

  const lower = normalizeColorName(trimmed);
  if (COLOR_PALETTE_MAP[lower]) {
    return COLOR_PALETTE_MAP[lower];
  }

  // Handle labels like "Cream / Beige" or "Baby Pink (Custom Color)"
  const withoutParen = lower.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (COLOR_PALETTE_MAP[withoutParen]) {
    return COLOR_PALETTE_MAP[withoutParen];
  }

  if (withoutParen.includes('/')) {
    const firstPart = withoutParen.split('/')[0].trim();
    if (COLOR_PALETTE_MAP[firstPart]) {
      return COLOR_PALETTE_MAP[firstPart];
    }
  }

  // Substring match against longest palette keys first (e.g., "navy blue" before "blue")
  const sortedKeys = Object.keys(COLOR_PALETTE_MAP).sort((a, b) => b.length - a.length);
  const partialKey = sortedKeys.find((key) => withoutParen.includes(key));
  if (partialKey) {
    return COLOR_PALETTE_MAP[partialKey];
  }

  if (fallbackHex && typeof fallbackHex === 'string' && fallbackHex.startsWith('#')) {
    return fallbackHex;
  }

  return '#CCCCCC';
}

/**
 * Returns inline CSS properties for rendering a color swatch.
 * Supports solid hex swatches and patterned colors like "Striped Sky Blue".
 */
export function getColorSwatchStyle(colorName, fallbackHex = null) {
  const lower = normalizeColorName(colorName);
  const hex = getColorHex(colorName, fallbackHex);

  if (STRIPED_COLORS.has(lower) || lower.includes('striped sky blue')) {
    return {
      backgroundColor: '#87CEEB',
      backgroundImage:
        'repeating-linear-gradient(90deg, #87CEEB 0px, #87CEEB 2.5px, #FFFFFF 2.5px, #FFFFFF 4.5px)',
    };
  }

  return { backgroundColor: hex };
}

/**
 * Shared Shop color family filter definitions using the exact calibrated hex codes.
 */
export const COLOR_FAMILIES = [
  {
    id: 'core-neutrals',
    label: 'Core Neutrals',
    description: 'Black, White, Cream/Beige, Ash/Grey',
    colors: ['Black', 'Washed Black', 'White', 'Cream', 'Beige', 'Ash/Grey', 'Ash', 'Grey', 'Gray', 'Charcoal', 'Taupe', 'Sand', 'Off-White'],
    swatches: [
      { name: 'Black', hex: COLOR_PALETTE_MAP['black'] },
      { name: 'White', hex: COLOR_PALETTE_MAP['white'], border: true },
      { name: 'Cream / Beige', hex: COLOR_PALETTE_MAP['cream'], border: true },
      { name: 'Ash / Grey', hex: COLOR_PALETTE_MAP['ash/grey'] },
    ],
  },
  {
    id: 'earth-tones',
    label: 'Earth Tones',
    description: 'Olive, Forest Green, Camel, Coffee Brown',
    colors: ['Olive', 'Forest Green', 'Green', 'Camel', 'Coffee Brown', 'Brown', 'Khaki', 'Tan', 'Natural Wood'],
    swatches: [
      { name: 'Olive', hex: COLOR_PALETTE_MAP['olive'] },
      { name: 'Forest Green', hex: COLOR_PALETTE_MAP['forest green'] },
      { name: 'Camel', hex: COLOR_PALETTE_MAP['camel'] },
      { name: 'Coffee Brown', hex: COLOR_PALETTE_MAP['coffee brown'] },
    ],
  },
  {
    id: 'seasonal-accents',
    label: 'Seasonal Accents',
    description: 'Burgundy, Burnt Orange, Baby Pink, Sky Blue, Striped Sky Blue, Navy',
    colors: ['Burgundy', 'Burnt Orange', 'Baby Pink', 'Pink', 'Sky Blue', 'Striped Sky Blue', 'Blue', 'Navy', 'Navy Blue', 'Raw Indigo', 'Indigo'],
    swatches: [
      { name: 'Burgundy', hex: COLOR_PALETTE_MAP['burgundy'] },
      { name: 'Burnt Orange', hex: COLOR_PALETTE_MAP['burnt orange'] },
      { name: 'Baby Pink', hex: COLOR_PALETTE_MAP['baby pink'] },
      { name: 'Sky Blue', hex: COLOR_PALETTE_MAP['sky blue'] },
      { name: 'Navy', hex: COLOR_PALETTE_MAP['navy'] },
    ],
  },
];
