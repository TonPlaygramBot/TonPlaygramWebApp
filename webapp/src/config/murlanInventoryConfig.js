import { CARD_THEMES } from '../utils/cardThemes.js';
import { MURLAN_CHARACTER_THEMES } from './murlanCharacterThemes.js';
import { MURLAN_OUTFIT_THEMES } from './murlanThemes.js';
import {
  BATTLE_ROYALE_SHARED_CHAIR_THEME_OPTIONS as MURLAN_STOOL_THEMES,
  BATTLE_ROYALE_SHARED_HDRI_VARIANTS as MURLAN_HDRI_OPTIONS,
  BATTLE_ROYALE_SHARED_TABLE_CLOTH_OPTIONS as MURLAN_TABLE_CLOTH_OPTIONS,
  BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS,
  BATTLE_ROYALE_SHARED_TABLE_THEME_OPTIONS as MURLAN_TABLE_THEMES
} from './battleRoyaleSharedInventory.js';
import { swatchThumbnail } from './storeThumbnails.js';

// Append, never renumber previously saved appearance choices.
export const MURLAN_COLLECTOR_FINISH_ID = 'murlanRoyalWalnut';
export const MURLAN_TABLE_FINISH_OPTIONS = Object.freeze([
  ...BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS,
  Object.freeze({ id: MURLAN_COLLECTOR_FINISH_ID, label: 'Royal Walnut Satin', price: 0,
    description: 'Warm satin walnut for the original Murlan arena.',
    swatches: ['#765840', '#b39a79'], thumbnail: swatchThumbnail(['#765840', '#b39a79']),
    woodOption: Object.freeze({ id: MURLAN_COLLECTOR_FINISH_ID, label: 'Royal Walnut Satin', presetId: 'walnut', grainId: 'wood_table_001' }) })
]);

const mapLabels = (options) =>
  Object.freeze(
    options.reduce((acc, option) => {
      acc[option.id] = option.label;
      return acc;
    }, {})
  );

const DEFAULT_MURLAN_SHARED_IDS = Object.freeze({
  stool: 'dining_chair_02',
  table: 'murlan-default',
  tableCloth: 'emerald',
  tableFinish: MURLAN_COLLECTOR_FINISH_ID
});


const DEFAULT_UNLOCKED_CHARACTER_IDS = Object.freeze(
  MURLAN_CHARACTER_THEMES.filter((theme, index) => index === 0 || theme?.price === 0 || theme?.sourceUrl?.includes('sketchfab.com/3d-models/'))
    .map((theme) => theme.id)
    .filter(Boolean)
);

export const MURLAN_ROYALE_DEFAULT_UNLOCKS = Object.freeze({
  outfit: [MURLAN_OUTFIT_THEMES[0].id],
  cards: [CARD_THEMES[0].id],
  stools: [DEFAULT_MURLAN_SHARED_IDS.stool],
  tables: [DEFAULT_MURLAN_SHARED_IDS.table],
  tableCloth: [DEFAULT_MURLAN_SHARED_IDS.tableCloth],
  tableFinish: [DEFAULT_MURLAN_SHARED_IDS.tableFinish, 'peelingPaintWeathered'],
  characters: DEFAULT_UNLOCKED_CHARACTER_IDS,
  environmentHdri: MURLAN_HDRI_OPTIONS.map((variant) => variant.id)
});

export const MURLAN_ROYALE_OPTION_LABELS = Object.freeze({
  outfit: mapLabels(MURLAN_OUTFIT_THEMES),
  cards: mapLabels(CARD_THEMES),
  stools: mapLabels(MURLAN_STOOL_THEMES),
  tables: mapLabels(MURLAN_TABLE_THEMES),
  tableCloth: mapLabels(MURLAN_TABLE_CLOTH_OPTIONS),
  tableFinish: mapLabels(MURLAN_TABLE_FINISH_OPTIONS),
  characters: mapLabels(MURLAN_CHARACTER_THEMES),
  environmentHdri: mapLabels(
    MURLAN_HDRI_OPTIONS.map((variant) => ({
      id: variant.id,
      label: `${variant.name} HDRI`
    }))
  )
});

export const MURLAN_ROYALE_STORE_ITEMS = [
  ...BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS.map((finish, idx) => ({
    id: `table-finish-${finish.id}`,
    type: 'tableFinish',
    optionId: finish.id,
    name: finish.label,
    price: finish.price ?? 980 + idx * 40,
    description: finish.description,
    swatches: finish.swatches,
    thumbnail: finish.thumbnail,
    previewShape: 'table'
  })),
  ...CARD_THEMES.slice(1).map((option, idx) => ({
    id: `murlan-card-${option.id}`,
    type: 'cards',
    optionId: option.id,
    name: `${option.label} Cards`,
    price: 460 + idx * 35,
    description: 'Add a fresh premium deck style to the arena.',
    thumbnail: option.thumbnail
  }))
].concat(
  MURLAN_TABLE_CLOTH_OPTIONS.map((cloth, idx) => ({
    id: `cloth-${cloth.id}`,
    type: 'tableCloth',
    optionId: cloth.id,
    name: cloth.label,
    price: cloth.price ?? 640 + idx * 20,
    description: cloth.description,
    swatches: cloth.swatches,
    thumbnail: cloth.thumbnail,
    previewShape: 'table'
  })),
  MURLAN_TABLE_THEMES.filter((theme, idx) => idx > 0).map((theme, idx) => ({
    id: `table-${theme.id}`,
    type: 'tables',
    optionId: theme.id,
    name: theme.label,
    price: theme.price ?? 980 + idx * 40,
    description: theme.description || `${theme.label} table with preserved Poly Haven materials.`,
    thumbnail: theme.thumbnail
  })),
  MURLAN_STOOL_THEMES.filter((theme, idx) => idx > 0).map((theme, idx) => ({
    id: `stool-${theme.id}`,
    type: 'stools',
    optionId: theme.id,
    name: theme.label,
    price: theme.price ?? 300 + idx * 20,
    description: theme.description || `Premium ${theme.label} seating with original finish.`,
    thumbnail: theme.thumbnail
  })),
  MURLAN_CHARACTER_THEMES.filter((theme, idx) => idx > 0).map((theme, idx) => ({
    id: `character-${theme.id}`,
    type: 'characters',
    optionId: theme.id,
    name: theme.label,
    price: theme.price ?? 360 + idx * 30,
    description: theme.description,
    thumbnail: theme.thumbnail
  }))
);

export const MURLAN_ROYALE_DEFAULT_LOADOUT = [
  { type: 'outfit', optionId: MURLAN_OUTFIT_THEMES[0].id, label: MURLAN_OUTFIT_THEMES[0].label },
  { type: 'cards', optionId: CARD_THEMES[0].id, label: CARD_THEMES[0].label },
  {
    type: 'tables',
    optionId: MURLAN_TABLE_THEMES.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.table)?.id || MURLAN_TABLE_THEMES[0].id,
    label: (MURLAN_TABLE_THEMES.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.table) || MURLAN_TABLE_THEMES[0]).label
  },
  {
    type: 'stools',
    optionId: MURLAN_STOOL_THEMES.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.stool)?.id || MURLAN_STOOL_THEMES[0].id,
    label: (MURLAN_STOOL_THEMES.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.stool) || MURLAN_STOOL_THEMES[0]).label
  },
  {
    type: 'characters',
    optionId: 'turi',
    label: 'Turi'
  },
  {
    type: 'tableCloth',
    optionId: MURLAN_TABLE_CLOTH_OPTIONS.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.tableCloth)?.id || MURLAN_TABLE_CLOTH_OPTIONS[0].id,
    label: (MURLAN_TABLE_CLOTH_OPTIONS.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.tableCloth) || MURLAN_TABLE_CLOTH_OPTIONS[0]).label
  },
  {
    type: 'tableFinish',
    optionId: MURLAN_TABLE_FINISH_OPTIONS.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.tableFinish)?.id || MURLAN_TABLE_FINISH_OPTIONS[0].id,
    label: (MURLAN_TABLE_FINISH_OPTIONS.find((option) => option.id === DEFAULT_MURLAN_SHARED_IDS.tableFinish) || MURLAN_TABLE_FINISH_OPTIONS[0]).label
  }
];

