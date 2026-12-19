import { MURLAN_STOOL_THEMES, MURLAN_TABLE_THEMES } from './murlanThemes.js';

const polyHavenModelIds = collection => new Set(collection.filter(
  item => item.source === 'polyhaven' && item.assetId && Number.isFinite(item.price)
).map(item => item.id));
const chairs = polyHavenModelIds(MURLAN_STOOL_THEMES);
const tables = polyHavenModelIds(MURLAN_TABLE_THEMES);
const categories = new Map([
  ['domino-royal', new Map([['tableTheme', tables], ['chairTheme', chairs]])],
  ['snake', new Map([['tables', tables], ['stools', chairs]])],
  ['murlanroyale', new Map([['tables', tables], ['stools', chairs]])],
  ['texasholdem', new Map([['tableTheme', tables], ['chairTheme', chairs]])],
  ['ludobattleroyal', new Map([['tables', tables], ['stools', chairs]])]
]);

// Only old imported furniture models are retired; distinct still-rendered
// procedural colors/materials, and all ownership records, are preserved.
export const isRetiredArenaFurniture = item =>
  categories.get(item?.slug)?.get(item.type)?.has(item.optionId) === true;
