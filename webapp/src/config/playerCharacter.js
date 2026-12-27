export const READY_PLAYER_ME_MODEL_URL = '/assets/pool-royale/readyplayer.me.glb';

// This descriptor pins the current approved Career identity, not a wardrobe variant.
export const CAREER_TURI = Object.freeze({
  id:'turi',
  url:'/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',
  size:11783172,
  sha256:'c99d2b79bfce81d707e347d39ed71fb143d347acedb1bd714ca0f4a6128870fa'
});
export const TURI_CHARACTER_ID = CAREER_TURI.id;
export const TURI_MODEL_URL = CAREER_TURI.url;
export const TURI_CHARACTER = Object.freeze({
  id: TURI_CHARACTER_ID,
  label: 'Turi',
  name: 'Turi',
  modelUrl: TURI_MODEL_URL,
  modelUrls: Object.freeze([TURI_MODEL_URL]),
  preserveMaterials: true,
  price: 0
});
