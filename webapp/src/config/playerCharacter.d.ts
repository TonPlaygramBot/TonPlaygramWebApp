export const READY_PLAYER_ME_MODEL_URL: '/assets/pool-royale/readyplayer.me.glb';
export const TURI_CHARACTER_ID: 'turi';
export const CAREER_TURI: Readonly<{
  id: typeof TURI_CHARACTER_ID;
  url: '/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb';
  size: number;
  sha256: string;
}>;
export const TURI_MODEL_URL: typeof CAREER_TURI.url;
export const TURI_CHARACTER: Readonly<{
  id: 'turi';
  label: 'Turi';
  name: 'Turi';
  modelUrl: typeof TURI_MODEL_URL;
  modelUrls: readonly [typeof TURI_MODEL_URL];
  preserveMaterials: true;
  price: 0;
}>;
