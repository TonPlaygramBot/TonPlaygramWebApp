import { atClubDoor, CLUB_DOORS } from './clubDoors.mjs';
import { COURTS } from '../../../tirana-environment/courtSites.mjs';
import { PARK_GAMES, VENUE_SITES, WEST_COURT } from './venueSites.mjs';
import { MALL_GAMES } from '../../../tirana-mall/mallCatalog.mjs';

// Keep host IDs stable for jobs, investments and saved return trips. Featured
// stations open first and can invite a title from a different home club.
const courts = [
  ['west', WEST_COURT],
  ['liqeni-clay', COURTS.find(site => site.way === 477566384)]
];
const billiards = ['poolroyale', 'snookerroyale'];
function venue(id, name, x, z, { home, guest, first = [], outdoor = false, neighbourhood = false } = {}) {
  const clubs = [home ?? id, guest];
  const slugs = new Set([
    ...first,
    ...MALL_GAMES.filter(game => !outdoor && clubs.includes(game.careerVenue)).map(game => game.slug),
    ...(neighbourhood ? billiards : [])
  ]);
  const games = [...slugs].map(slug => MALL_GAMES.find(game => game.slug === slug)).filter(Boolean);
  return Object.freeze({ id, name, x, z, home, outdoor, door: CLUB_DOORS[id], radius: id === 'rinia' ? 10 : 8, games: Object.freeze(games) });
}

// District clubs share the local billiards rooms in addition to their specialities.
const branch = (id, name, x, z, home, guest) =>
  venue(id, name, x, z, { home, guest, neighbourhood: true });

export const CITY_VENUES = Object.freeze([
  venue('blloku', 'Blloku · Billiards Club', -194.54, 822.7),
  venue('pazari', 'Pazari i Ri · Board Café', 442.48, -279.12, { neighbourhood: true }),
  venue('liqeni', 'Liqeni · Tennis Club', -519.79, 1731.13, { first: ['tennisroyal'] }),
  venue('piramida', 'Piramida · Gaming Mall', 191.84, 504.54, {
    first: ['poolroyale', 'tabletennisroyal', 'snake', 'ludobattleroyal']
  }),
  venue('lounge', 'Tajvani · Poker', -124.37, 318.46),
  venue('racing', 'Kavaja · Racing Garage', -683.78, 119.06),
  venue('skenderbej', 'Sheshi Skënderbej · Racing Royal', -43.09, 56.03, {
    home: 'piramida', first: ['kartroyale']
  }),
  venue('mother', 'Sheshi Nënë Tereza · Racing Royal', 248.3, 1056.08, {
    home: 'liqeni', first: ['kartroyale']
  }),
  venue('rinia', 'Parku Rinia · Cards & Domino', -46.9, 258.74, {
    home: 'pazari', outdoor: true, first: ['murlanroyale', 'domino-royal']
  }),
  venue('west', 'West · Laguna Tennis', 35.71, 485.1, {
    home: 'liqeni', outdoor: true, first: ['tennisroyal']
  }),
  // Pedestrian park path beside the existing clay court (OSM way 477566384).
  venue('liqeni-clay', 'Liqeni · Clay Court', 239.13, 1786.46, {
    home: 'liqeni', outdoor: true, first: ['tennisroyal']
  }),

  branch('ali', 'Ali Demi · TPG Billiards', 1518.14, -107.33, 'blloku'),
  branch('todi', 'Todi Shkurti · TPG Tables', 1551.26, 424.65, 'pazari'),
  branch('komuna', 'Komuna e Parisit · TPG Game Club', -844.63, 881.45, 'racing', 'piramida'),
  branch('kodra', 'Kodra e Diellit · TPG Tables', -1472.08, 1513.77, 'pazari'),
  branch('sauk', 'Sauk · TPG Lounge', 1639.18, 2203.36, 'lounge', 'pazari'),
  branch('fuat', 'Fuat Toptani · TPG Sports', 2437.18, 967.2, 'liqeni', 'blloku'),
  branch('shkoze', 'Shkozë · TPG Racing', 2954.4, -836.02, 'racing'),
  branch('fresku', 'Fresku · TPG Courts', 3153.62, -1897.98, 'liqeni'),
  branch('kinostudio', 'Kinostudio · TPG Game Club', 2359.32, -2118.03, 'piramida'),
  branch('maji', '5 Maji · TPG Tables', 454.57, -1789.28, 'pazari', 'piramida'),
  branch('bulevardi', 'Bulevardi i Ri · TPG Billiards', -414.92, -1861, 'blloku'),
  branch('bosko', 'Don Bosko · TPG Lounge', -1342.79, -1308.38, 'lounge', 'pazari'),
  branch('lapraka', 'Lapraka · TPG Sports', -2428.1, -1446.6, 'blloku', 'liqeni'),
  branch('kastriotet', 'Kastriotët · TPG Racing', -3936.87, -2551.03, 'racing'),
  branch('mezez', 'Mëzez · TPG Game Club', -4274.24, -1682.58, 'piramida', 'pazari'),
  branch('astir', 'Astir · TPG Racing', -2923.31, -433.93, 'racing', 'piramida'),
  branch('yzberisht', 'Yzberisht · TPG Courts', -3383.9, 374.8, 'liqeni'),
  branch('kombinat', 'Kombinat · TPG Sports', -4346.35, 1512.33, 'blloku', 'racing'),
  ...PARK_GAMES.map(({id,name,x,z})=>venue(id,name,x,z,{
    home:'pazari',outdoor:true,first:['murlanroyale','domino-royal']
  }))
].filter(place => place.games.length));

const indoor = CITY_VENUES.filter(v => v.door);

// Jobs and social contacts stay on their original meeting points. New
// visits to these rooms start on foot on the street side of the actual wall.
export function streetVenue(player) {
  if (!player || player.carId || player.aircraftId) return null;
  const hall = indoor.find(v => atClubDoor(v.door, player));
  if (hall) return hall;
  const meeting = nearbyVenue(player);
  return meeting?.door ? null : meeting;
}

// Old saves can still reopen the table from the previous entrance.
export function visitingVenue(player) {
  return streetVenue(player) ?? nearbyVenue(player);
}

export function clubDestination(place) {
  const d = place.door;
  return d ? {id:'club-'+place.id, name:place.name, x:d.x+d.nx*1.65, z:d.z+d.nz*1.65} : place;
}

export function nearbyVenue(player) {
  if (!Number.isFinite(player?.x) || !Number.isFinite(player.z) || player.carId || player.aircraftId) return null;
  const entrance = CITY_VENUES.find(place =>
    (player.x-place.x)**2 + (player.z-place.z)**2 <= place.radius**2
  );
  if (entrance) return entrance;
  // Keep the play prompt available across both halves of the court, even
  // when the pedestrian route to the park ends just outside a baseline.
  for (const [id, court] of courts) {
    if (!court) continue;
    const dx = player.x - court.x, dz = player.z - court.z;
    const c = Math.cos(court.yaw), s = Math.sin(court.yaw);
    if (Math.abs(dx*c - dz*s) < court.w/2 + .5 && Math.abs(dx*s + dz*c) < court.d/2 + .5)
      return CITY_VENUES.find(place => place.id === id) ?? null;
  }
  return null;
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
  const place = visitingVenue(player);
  if (!place || place.id !== params.get('returnVenue')) return null;
  const slug = params.get('returnGame');
  const index = place.games.findIndex(game => game.slug === slug);
  return index < 0 ? null : {place, index};
}

// Walking up to a particular table selects that game. An explicit saved
// station on the return trip still takes priority over proximity.
export function entranceStation(place, player) {
  let index = 0, distance = 3.8;
  for (const site of VENUE_SITES) {
    if (site.id !== place.id) continue;
    const next = Math.hypot(player.x - site.x, player.z - site.z);
    if (next >= distance) continue;
    const station = place.games.findIndex(game => game.slug === site.slug);
    if (station >= 0) {
      index = station;
      distance = next;
    }
  }
  return index;
}
