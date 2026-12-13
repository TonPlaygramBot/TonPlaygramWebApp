import { POOL_ROYALE_CLOTH_VARIANTS } from './poolRoyaleClothPresets.js';
import { polyHavenThumb, swatchThumbnail } from './storeThumbnails.js';
import { POOL_ROYALE_CHARACTER_THEMES } from './murlanCharacterThemes.js';
import { SHARED_ROOM_RECEIPTS } from './retiredRoomReceipts.js';

export const POOL_ROYALE_HDRI_VARIANTS = SHARED_ROOM_RECEIPTS;

const TABLE_FINISH_THUMBNAILS = Object.freeze({
  peelingPaintWeathered: polyHavenThumb('wood_peeling_paint_weathered'),
  oakVeneer01: polyHavenThumb('oak_veneer_01'),
  woodTable001: polyHavenThumb('wood_table_001'),
  darkWood: polyHavenThumb('dark_wood'),
  rosewoodVeneer01: polyHavenThumb('rosewood_veneer_01')
});

const POCKET_LINER_THUMBNAILS = Object.freeze({
  'plastic-black': swatchThumbnail(['#0b0d10', '#1f2937', '#4b5563']),
  'plastic-dark-grey': swatchThumbnail(['#1f2328', '#374151', '#6b7280']),
  'plastic-grey': swatchThumbnail(['#4b5563', '#6b7280', '#9ca3af']),
  'plastic-light-grey': swatchThumbnail(['#9ca3af', '#d1d5db', '#f3f4f6']),
  'plastic-magnolia': swatchThumbnail(['#efe9dc', '#f4f0e6', '#fff7ed'])
});

const CUE_STYLE_THUMBNAILS = Object.freeze({
  'redwood-ember': swatchThumbnail(['#7f1d1d', '#b91c1c', '#fde68a']),
  'birch-frost': swatchThumbnail(['#f8fafc', '#e2e8f0', '#bae6fd']),
  'wenge-nightfall': swatchThumbnail(['#0f172a', '#1f2937', '#64748b']),
  'mahogany-heritage': swatchThumbnail(['#7c2d12', '#b45309', '#fbbf24']),
  'walnut-satin': swatchThumbnail(['#5b3a29', '#8b5e34', '#f3d9b1']),
  'carbon-matrix': swatchThumbnail(['#0b0f16', '#111827', '#94a3b8']),
  'maple-horizon': swatchThumbnail(['#f5e6c8', '#d4b790', '#fde68a']),
  'graphite-aurora': swatchThumbnail(['#1f2937', '#4b5563', '#c7d2fe'])
});

const BASE_VARIANT_THUMBNAILS = Object.freeze({
  classicCylinders: swatchThumbnail(['#8f6243', '#6f3a2f', '#fef3c7']),
  openPortal: swatchThumbnail(['#f8fafc', '#e5e7eb', '#93c5fd']),
  coffeeTableRound01: polyHavenThumb('coffee_table_round_01')
});

export const POOL_ROYALE_HDRI_VARIANT_MAP = Object.freeze(
  POOL_ROYALE_HDRI_VARIANTS.reduce((acc, variant) => {
    acc[variant.id] = variant;
    return acc;
  }, {})
);

export const POOL_ROYALE_BASE_VARIANTS = Object.freeze([
  {
    id: 'classicCylinders',
    name: 'Classic Cylinders',
    description: 'Rounded skirt with six cylinder legs and subtle foot pads.',
    swatches: ['#8f6243', '#6f3a2f']
  },
  {
    id: 'openPortal',
    name: 'Open Portal',
    description: 'Twin portal legs with angled sides and negative space.',
    swatches: ['#f8fafc', '#e5e7eb']
  },
  {
    id: 'coffeeTableRound01',
    name: 'Coffee Table Round 01 Base',
    description: 'Rounded Poly Haven coffee table legs tucked beneath the pool table.',
    swatches: ['#c5a47e', '#7a5534']
  }
].map((variant) => ({
  ...variant,
  thumbnail: BASE_VARIANT_THUMBNAILS[variant.id]
})));


export const POOL_ROYALE_HUMAN_CHARACTER_OPTIONS = Object.freeze(
  POOL_ROYALE_CHARACTER_THEMES.map((theme) => ({
    id: theme.id,
    label: theme.label,
    price: theme.price ?? 0,
    description:
      theme.description || 'Domino Royal shared GLTF human character with original texture maps preserved for Pool Royale.',
    thumbnail: theme.thumbnail,
    url: theme.url,
    modelUrls: theme.modelUrls,
    source: theme.source,
    sourceUrl: theme.sourceUrl,
    license: theme.license,
    requiresAttribution: theme.requiresAttribution,
    nonCommercialOnly: theme.nonCommercialOnly,
    scale: theme.scale,
    poolShooterScaleMultiplier: 1.16,
    poolShooterUpperBodyBend: 'opposite-cue-side-grounded-feet'
  }))
);
const DEFAULT_POOL_ROYALE_HUMAN_CHARACTER_ID = POOL_ROYALE_HUMAN_CHARACTER_OPTIONS[0]?.id;

export const POOL_ROYALE_DEFAULT_HDRI_ID = 'colorfulStudio';

export const POOL_ROYALE_DEFAULT_UNLOCKS = Object.freeze({
  tableFinish: ['peelingPaintWeathered'],
  chromeColor: ['gold', 'black'],
  chromePlateStyle: ['showood-rounded', 'royal-classic'],
  railMarkerColor: ['gold'],
  clothColor: [POOL_ROYALE_CLOTH_VARIANTS[0].id],
  cueStyle: ['birch-frost'],
  pocketLiner: ['plastic-black', 'brown-showood'],
  environmentHdri: [POOL_ROYALE_DEFAULT_HDRI_ID],
  tableBase: POOL_ROYALE_BASE_VARIANTS.map((variant) => variant.id),
  humanCharacter: POOL_ROYALE_HUMAN_CHARACTER_OPTIONS.map((option) => option.id)
});

export const POOL_ROYALE_OPTION_LABELS = Object.freeze({
  environmentHdri: Object.freeze(
    POOL_ROYALE_HDRI_VARIANTS.reduce((acc, variant) => {
      acc[variant.id] = variant.name;
      return acc;
    }, {})
  ),
  tableFinish: Object.freeze({
    peelingPaintWeathered: 'Wood Peeling Paint Weathered',
    oakVeneer01: 'Oak Veneer 01',
    woodTable001: 'Wood Table 001',
    darkWood: 'Dark Wood',
    rosewoodVeneer01: 'Rosewood Veneer 01',
  }),
  chromeColor: Object.freeze({
    chrome: 'Chrome',
    gold: 'Gold',
    black: 'Black'
  }),
  chromePlateStyle: Object.freeze({
    'royal-classic': 'Royal Classic Plates',
    'showood-rounded': 'Showood Rounded Plates'
  }),
  railMarkerColor: Object.freeze({
    chrome: 'Chrome',
    pearl: 'Pearl',
    gold: 'Gold'
  }),
  clothColor: Object.freeze(
    POOL_ROYALE_CLOTH_VARIANTS.reduce((acc, variant) => {
      acc[variant.id] = variant.name;
      return acc;
    }, {})
  ),
  cueStyle: Object.freeze({
    'redwood-ember': 'Redwood Ember',
    'birch-frost': 'Birch Frost',
    'wenge-nightfall': 'Wenge Nightfall',
    'mahogany-heritage': 'Mahogany Heritage',
    'walnut-satin': 'Walnut Satin',
    'carbon-matrix': 'Carbon Matrix',
    'maple-horizon': 'Maple Horizon',
    'graphite-aurora': 'Graphite Aurora'
  }),
  tableBase: Object.freeze(
    POOL_ROYALE_BASE_VARIANTS.reduce((acc, variant) => {
      acc[variant.id] = variant.name;
      return acc;
    }, {})
  ),
  humanCharacter: Object.freeze(
    POOL_ROYALE_HUMAN_CHARACTER_OPTIONS.reduce((acc, option) => {
      acc[option.id] = option.label;
      return acc;
    }, {})
  ),
  pocketLiner: Object.freeze({
    'plastic-black': 'Plastic Black Pocket Jaws',
    'plastic-dark-grey': 'Plastic Dark Grey Pocket Jaws',
    'plastic-grey': 'Plastic Grey Pocket Jaws',
    'plastic-light-grey': 'Plastic Light Grey Pocket Jaws',
    'plastic-magnolia': 'Plastic Magnolia Pocket Jaws',
    'brown-showood': 'Brown Showood Pocket Jaws'
  })
});

export const POOL_ROYALE_STORE_ITEMS = [
  {
    id: 'finish-peelingPaintWeathered',
    type: 'tableFinish',
    optionId: 'peelingPaintWeathered',
    name: 'Wood Peeling Paint Weathered Finish',
    price: 980,
    description: 'Weathered peeling paint wood rails with a reclaimed finish.',
    thumbnail: '/store-thumbs/poolRoyale/tableFinish/peelingPaintWeathered.png'
  },
  {
    id: 'finish-oakVeneer01',
    type: 'tableFinish',
    optionId: 'oakVeneer01',
    name: 'Oak Veneer 01 Finish',
    price: 990,
    description: 'Warm oak veneer rails with smooth satin polish.',
    thumbnail: '/store-thumbs/poolRoyale/tableFinish/oakVeneer01.png'
  },
  {
    id: 'finish-woodTable001',
    type: 'tableFinish',
    optionId: 'woodTable001',
    name: 'Wood Table 001 Finish',
    price: 1000,
    description: 'Balanced walnut-brown rails inspired by classic table slabs.',
    thumbnail: '/store-thumbs/poolRoyale/tableFinish/woodTable001.png'
  },
  {
    id: 'finish-darkWood',
    type: 'tableFinish',
    optionId: 'darkWood',
    name: 'Dark Wood Finish',
    price: 1010,
    description: 'Deep espresso rails with strong grain contrast.',
    thumbnail: TABLE_FINISH_THUMBNAILS.darkWood
  },
  {
    id: 'finish-rosewoodVeneer01',
    type: 'tableFinish',
    optionId: 'rosewoodVeneer01',
    name: 'Rosewood Veneer 01 Finish',
    price: 1020,
    description: 'Rosewood veneer rails with rich, reddish undertones.',
    thumbnail: TABLE_FINISH_THUMBNAILS.rosewoodVeneer01
  },
  {
    id: 'chrome-chrome',
    type: 'chromeColor',
    optionId: 'chrome',
    name: 'Mirror Chrome Fascias',
    price: 360,
    description: 'Polished chrome plates to swap in for the fascia set.',
    thumbnail: swatchThumbnail(['#e2e8f0', '#94a3b8', '#f8fafc'])
  },
  {
    id: 'chrome-black',
    type: 'chromeColor',
    optionId: 'black',
    name: 'Black Fascias',
    price: 360,
    description: 'Gloss black hardware for rail sights, apron accents, feet, rims, and fascia details.',
    thumbnail: swatchThumbnail(['#050505', '#171717', '#3f3f46'])
  },
  {
    id: 'chromeStyle-showoodRounded',
    type: 'chromePlateStyle',
    optionId: 'showood-rounded',
    name: 'Showood Rounded Chrome Plates',
    price: 420,
    description: 'Rounded showroom-style chrome plates for the Showood GLB table.',
    thumbnail: swatchThumbnail(['#f6d56f', '#d6d8dc', '#2f2418'])
  },
  {
    id: 'railMarkers-pearl',
    type: 'railMarkerColor',
    optionId: 'pearl',
    name: 'Pearl Diamonds',
    price: 280,
    description: 'Pearlescent diamond markers with soft sheen.',
    thumbnail: swatchThumbnail(['#f8fafc', '#cbd5f5', '#e2e8f0'])
  },
  {
    id: 'railMarkers-chrome',
    type: 'railMarkerColor',
    optionId: 'chrome',
    name: 'Chrome Diamonds',
    price: 240,
    description: 'Chrome-lined diamond markers that match fascia shine.',
    thumbnail: swatchThumbnail(['#e2e8f0', '#94a3b8', '#f8fafc'])
  },
  ...POOL_ROYALE_CLOTH_VARIANTS.map((variant) => ({
    id: `cloth-${variant.id}`,
    type: 'clothColor',
    optionId: variant.id,
    name: variant.name,
    price: variant.price,
    description: variant.description,
    thumbnail: variant.thumbnail
  })),
  {
    id: 'training-attempts-1',
    type: 'poolTrainingAttempt',
    optionId: '1',
    name: 'Training Attempts · 1 Heart',
    price: 100,
    description: 'Adds 1 Pool Royale training attempt to your attempt bank instantly.',
    thumbnail: swatchThumbnail(['#fb7185', '#fecdd3', '#881337'])
  },
  {
    id: 'training-attempts-5',
    type: 'poolTrainingAttempt',
    optionId: '5',
    name: 'Training Attempts · 5 Hearts',
    price: 450,
    description: 'Adds 5 Pool Royale training attempts to your attempt bank instantly.',
    thumbnail: swatchThumbnail(['#f43f5e', '#fda4af', '#9f1239'])
  },
  {
    id: 'training-attempts-12',
    type: 'poolTrainingAttempt',
    optionId: '12',
    name: 'Training Attempts · 12 Hearts',
    price: 960,
    description: 'Adds 12 Pool Royale training attempts to your attempt bank instantly.',
    thumbnail: swatchThumbnail(['#e11d48', '#fecdd3', '#4c0519'])
  },
  {
    id: 'training-attempts-30',
    type: 'poolTrainingAttempt',
    optionId: '30',
    name: 'Training Attempts · 30 Hearts',
    price: 2100,
    description: 'Adds 30 Pool Royale training attempts to your attempt bank instantly.',
    thumbnail: swatchThumbnail(['#be123c', '#fda4af', '#3f0f1f'])
  },
  {
    id: 'pocket-plastic-black',
    type: 'pocketLiner',
    optionId: 'plastic-black',
    name: 'Plastic Black Pocket Jaws',
    price: 520,
    description: 'Matte black monoblock plastic jaws with subtle molded sheen.',
    thumbnail: POCKET_LINER_THUMBNAILS['plastic-black']
  },
  {
    id: 'pocket-plastic-dark-grey',
    type: 'pocketLiner',
    optionId: 'plastic-dark-grey',
    name: 'Plastic Dark Grey Pocket Jaws',
    price: 530,
    description: 'Charcoal plastic jaws that match the Murlan Royale monoblock finish.',
    thumbnail: POCKET_LINER_THUMBNAILS['plastic-dark-grey']
  },
  {
    id: 'pocket-plastic-grey',
    type: 'pocketLiner',
    optionId: 'plastic-grey',
    name: 'Plastic Grey Pocket Jaws',
    price: 540,
    description: 'Balanced mid-grey plastic jaws with a soft molded texture.',
    thumbnail: POCKET_LINER_THUMBNAILS['plastic-grey']
  },
  {
    id: 'pocket-plastic-light-grey',
    type: 'pocketLiner',
    optionId: 'plastic-light-grey',
    name: 'Plastic Light Grey Pocket Jaws',
    price: 560,
    description: 'Light grey plastic jaws with a crisp monoblock finish.',
    thumbnail: POCKET_LINER_THUMBNAILS['plastic-light-grey']
  },
  {
    id: 'pocket-plastic-magnolia',
    type: 'pocketLiner',
    optionId: 'plastic-magnolia',
    name: 'Plastic Magnolia Pocket Jaws',
    price: 590,
    description: 'Warm magnolia plastic jaws inspired by Murlan Royale seating.',
    thumbnail: POCKET_LINER_THUMBNAILS['plastic-magnolia']
  },
  {
    id: 'pocket-brown-showood',
    type: 'pocketLiner',
    optionId: 'brown-showood',
    name: 'Brown Showood Pocket Jaws',
    price: 260,
    description: 'Dark brown pocket jaws matching the Showood GLB reference mapping option.',
    thumbnail: swatchThumbnail(['#2a1207', '#5a2608', '#020202'])
  },
  {
    id: 'cue-redwood',
    type: 'cueStyle',
    optionId: 'redwood-ember',
    name: 'Redwood Ember Cue',
    price: 310,
    description: 'Rich redwood cue butt with ember accents.',
    thumbnail: CUE_STYLE_THUMBNAILS['redwood-ember']
  },
  {
    id: 'cue-wenge',
    type: 'cueStyle',
    optionId: 'wenge-nightfall',
    name: 'Wenge Nightfall Cue',
    price: 340,
    description: 'Deep wenge finish with high-contrast stripes.',
    thumbnail: CUE_STYLE_THUMBNAILS['wenge-nightfall']
  },
  {
    id: 'cue-mahogany',
    type: 'cueStyle',
    optionId: 'mahogany-heritage',
    name: 'Mahogany Heritage Cue',
    price: 325,
    description: 'Classic mahogany cue with heritage grain highlights.',
    thumbnail: CUE_STYLE_THUMBNAILS['mahogany-heritage']
  },
  {
    id: 'cue-walnut',
    type: 'cueStyle',
    optionId: 'walnut-satin',
    name: 'Walnut Satin Cue',
    price: 295,
    description: 'Satin walnut cue butt with balanced contrast.',
    thumbnail: CUE_STYLE_THUMBNAILS['walnut-satin']
  },
  {
    id: 'cue-carbon',
    type: 'cueStyle',
    optionId: 'carbon-matrix',
    name: 'Carbon Matrix Cue',
    price: 380,
    description: 'Carbon fiber cue with metallic weave highlights.',
    thumbnail: CUE_STYLE_THUMBNAILS['carbon-matrix']
  },
  {
    id: 'cue-maple',
    type: 'cueStyle',
    optionId: 'maple-horizon',
    name: 'Maple Horizon Cue',
    price: 300,
    description: 'Bright maple cue with horizon banding.',
    thumbnail: CUE_STYLE_THUMBNAILS['maple-horizon']
  },
  {
    id: 'cue-graphite',
    type: 'cueStyle',
    optionId: 'graphite-aurora',
    name: 'Graphite Aurora Cue',
    price: 360,
    description: 'Graphite weave cue with aurora-inspired tint.',
    thumbnail: CUE_STYLE_THUMBNAILS['graphite-aurora']
  },
  ...POOL_ROYALE_HUMAN_CHARACTER_OPTIONS.map((option, idx) => ({
    id: `pool-human-${option.id}`,
    type: 'humanCharacter',
    optionId: option.id,
    name: `${option.label} Shooter`,
    price: option.price || 580 + idx * 35,
    description:
      option.description || 'Domino Royal GLTF human character reused as a grounded Pool Royale shooter with original textures.',
    thumbnail: option.thumbnail
  })),
  ...POOL_ROYALE_BASE_VARIANTS.map((variant) => ({
    id: `base-${variant.id}`,
    type: 'tableBase',
    optionId: variant.id,
    name: `${variant.name} Base`,
    price: 0,
    description: variant.description,
    thumbnail: BASE_VARIANT_THUMBNAILS[variant.id]
  }))
];

export const POOL_ROYALE_DEFAULT_LOADOUT = [
  {
    type: 'tableFinish',
    optionId: 'peelingPaintWeathered',
    label: 'Wood Peeling Paint Weathered Finish'
  },
  { type: 'chromeColor', optionId: 'gold', label: 'Gold Chrome Plates' },
  { type: 'chromeColor', optionId: 'black', label: 'Black Fascias' },
  { type: 'chromePlateStyle', optionId: 'showood-rounded', label: 'Showood Rounded Chrome Plates' },
  { type: 'railMarkerColor', optionId: 'gold', label: 'Gold Diamond Markers' },
  {
    type: 'clothColor',
    optionId: POOL_ROYALE_CLOTH_VARIANTS[0].id,
    label: POOL_ROYALE_CLOTH_VARIANTS[0].name
  },
  { type: 'cueStyle', optionId: 'birch-frost', label: 'Birch Frost Cue' },
  { type: 'pocketLiner', optionId: 'plastic-black', label: 'Plastic Black Pocket Jaws' },
  { type: 'pocketLiner', optionId: 'brown-showood', label: 'Brown Showood Pocket Jaws' },
  {
    type: 'humanCharacter',
    optionId: DEFAULT_POOL_ROYALE_HUMAN_CHARACTER_ID,
    label: POOL_ROYALE_OPTION_LABELS.humanCharacter[DEFAULT_POOL_ROYALE_HUMAN_CHARACTER_ID]
  },
  {
    type: 'tableBase',
    optionId: POOL_ROYALE_BASE_VARIANTS[0].id,
    label: POOL_ROYALE_BASE_VARIANTS[0].name
  }
];
