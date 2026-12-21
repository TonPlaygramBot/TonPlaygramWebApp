import { Capacitor } from '@capacitor/core';
import { resolveRoyalePreview, ROYALE_PREVIEW_GAMES } from './royalePreviewPolicy.mjs';

export { ROYALE_PREVIEW_GAMES };
// The game-pack generator imports the catalog directly in Node, which has no Vite env.
const gates = {
  'bowling-royale': import.meta.env?.VITE_ENABLE_BOWLING_ROYALE,
  'rooftop-royale': import.meta.env?.VITE_ENABLE_ROOFTOP_ROYALE
};
const policy = resolveRoyalePreview(gates, Capacitor.isNativePlatform());
export const royalePreviewEnabled = (id) => policy.some((item) => item.id === id);
export const royalePreviewCards = () => policy.map(({ id, route, title, image, description }) => ({
  name: title, route, slug: id, image, description,
  category: 'Arcade', badge: 'Local Play', multiplayer: false, offlinePack: false,
  modes: ['VS AI', 'Career'], launchLabel: 'Open Lobby'
}));
