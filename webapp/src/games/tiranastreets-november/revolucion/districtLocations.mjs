import { routeFor } from './route.mjs';

// Authored in CityRenderer metres, following the game's centralWorld streets
// and plazas. Each local -Z axis runs down the playable length of the street.
const point = (x, z, y = .11) => ({ x, y, z });
const street = (name, short, x, z, dx, dz, y) =>
  ({ name, short, ...point(x, z, y), yaw: Math.atan2(-dx, -dz) });

export const districts = [
  { name: 'Sheshi Skënderbej', short: 'Skënderbej', ...routeFor(0) },
  street('Bulevardi Dëshmorët e Kombit · Piramida dhe Kullat Binjake', 'Piramida', 89, 500, .208, 1),
  street('Bulevardi Dëshmorët e Kombit · Hotel Dajti dhe Parku Rinia', 'Dajti', 41.85, 270, .207, 1),
  street('Selia e PS dhe Teatri i Kukullave', 'Teatri', -122, 2.3, 1, -.209, .08),
  street('Rruga George W. Bush · Toptani dhe Parlamenti', 'Toptani', 351, 11.9, 1, .596),
  street('Bulevardi Dëshmorët e Kombit · Bashkia dhe rruga e Kalasë', 'Bashkia', 9.25, 99, .207, 1),
  street('Rruga e Durrësit · Ministria e Arsimit', 'Durrësit', -558, -315.25, 1, .463)
];
