import { MALL_GAMES } from '../../../tirana-mall/mallCatalog.mjs';

// Public walk nodes in the Career WORLD metre frame. The player arrives at
// street level, clear of dispatch stops, even when the landmark has a roof.
function venue(id, name, x, z, home, ...guestHalls) {
  // Branches share a home club's game list and can also host a second club.
  // Keep the physical entrance distinct from the club that owns the games.
  const clubs = [home ?? id, ...guestHalls];
  const games = MALL_GAMES.filter(game => clubs.includes(game.careerVenue));
  return Object.freeze({ id, name, x, z, home, radius: 8, games: Object.freeze(games) });
}

export const CITY_VENUES = Object.freeze([
  venue('blloku', 'Blloku · Billiards Club', -194.54, 822.7),
  venue('pazari', 'Pazari i Ri · Board Café', 442.48, -279.12),
  venue('liqeni', 'Liqeni · Tennis Club', -525.49, 1727.06),
  venue('piramida', 'Piramida · Gaming Mall', 193.52, 504.12),
  venue('lounge', 'Rinia · Social Lounge', -124.37, 318.46),
  venue('racing', 'Kavaja · Racing Garage', -683.78, 119.06),

  // Fictional TonPlayGram branches along mapped roads and footways.
  venue('skenderbej', 'Skënderbej · TPG Game Club', -43.09, 56.03, 'piramida', 'racing'),
  venue('mother', 'Nënë Tereza · TPG Courts', 224.01, 983.73, 'liqeni'),
  venue('ali', 'Ali Demi · TPG Billiards', 1518.14, -107.33, 'blloku'),
  venue('todi', 'Todi Shkurti · TPG Tables', 1551.26, 424.65, 'pazari'),
  venue('komuna', 'Komuna e Parisit · TPG Game Club', -844.63, 881.45, 'racing', 'piramida'),
  venue('kodra', 'Kodra e Diellit · TPG Tables', -1472.08, 1513.77, 'pazari'),
  venue('sauk', 'Sauk · TPG Lounge', 1639.18, 2203.36, 'lounge', 'pazari'),
  venue('fuat', 'Fuat Toptani · TPG Sports', 2437.18, 967.2, 'liqeni', 'blloku'),
  venue('shkoze', 'Shkozë · TPG Racing', 2954.4, -836.02, 'racing'),
  venue('fresku', 'Fresku · TPG Courts', 3153.62, -1897.98, 'liqeni'),
  venue('kinostudio', 'Kinostudio · TPG Game Club', 2359.32, -2118.03, 'piramida'),
  venue('maji', '5 Maji · TPG Tables', 454.57, -1789.28, 'pazari', 'piramida'),
  venue('bulevardi', 'Bulevardi i Ri · TPG Billiards', -414.92, -1861, 'blloku'),
  venue('bosko', 'Don Bosko · TPG Lounge', -1342.79, -1308.38, 'lounge', 'pazari'),
  venue('lapraka', 'Lapraka · TPG Sports', -2428.1, -1446.6, 'blloku', 'liqeni'),
  venue('kastriotet', 'Kastriotët · TPG Racing', -3936.87, -2551.03, 'racing'),
  venue('mezez', 'Mëzez · TPG Game Club', -4274.24, -1682.58, 'piramida', 'pazari'),
  venue('astir', 'Astir · TPG Racing', -2923.31, -433.93, 'racing', 'piramida'),
  venue('yzberisht', 'Yzberisht · TPG Courts', -3383.9, 374.8, 'liqeni'),
  venue('kombinat', 'Kombinat · TPG Sports', -4346.35, 1512.33, 'blloku', 'racing')
].filter(place => place.games.length));

export function nearbyVenue(player) {
  if (!Number.isFinite(player?.x) || !Number.isFinite(player.z) || player.carId || player.aircraftId) return null;
  return CITY_VENUES.find(place =>
    Math.hypot(player.x - place.x, player.z - place.z) <= place.radius
  ) ?? null;
}

// The regular poker lobby offers live stakes. Visit its local table directly
// and use the separate points-only configuration in TexasHoldem instead.
export function careerLaunchRoute(game) {
  return game.slug === 'texasholdem'
    ? game.route.replace(/\/lobby$/, '?mode=local&practice=career')
    : game.route;
}

export function careerReturnRoute(venueId, slug) {
  const base = '/games/tiranastreets?mode=ai&activity=street-career&returnVenue=' + encodeURIComponent(venueId);
  const hall = CITY_VENUES.find(place => place.id === venueId);
  return hall?.games.some(game => game.slug === slug)
    ? base + '&returnGame=' + encodeURIComponent(slug)
    : base;
}

// Restore only a table that belongs to the player's saved entrance.
// Never transport the player or open a lobby from a URL.
export function returningTable(player, params) {
  const place = nearbyVenue(player);
  if (!place || place.id !== params.get('returnVenue')) return null;
  const slug = params.get('returnGame');
  const index = place.games.findIndex(game => game.slug === slug);
  return index < 0 ? null : {place, index};
}
