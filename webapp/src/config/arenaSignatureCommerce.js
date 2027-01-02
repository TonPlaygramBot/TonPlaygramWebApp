/** Stable SKU contract shared by Store, API and arena scene integration. */
export const ARENA_SIGNATURE_DEFAULT_ID = 'arena-signature-midnight';
export const ARENA_SIGNATURE_SKUS = Object.freeze([
  ['midnight', 'Midnight'], ['cognac', 'Cognac'], ['emerald', 'Emerald'],
  ['ivory', 'Ivory'], ['bordeaux', 'Bordeaux'], ['slate', 'Slate'],
  ['royal-blue', 'Royal Blue'], ['obsidian', 'Obsidian'],
  ['champagne', 'Champagne'], ['walnut', 'Walnut']
].map(([slug, label]) => Object.freeze({ id: 'arena-signature-' + slug, label })));
export const isArenaSignatureSetId = id =>
  typeof id === 'string' && ARENA_SIGNATURE_SKUS.some(set => set.id === id);
