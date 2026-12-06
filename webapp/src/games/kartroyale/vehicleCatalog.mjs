import { FUTURE_KART_CONCEPTS } from './futureKartConcepts.mjs';

/** One kart-only roster, shared by the garage, AI and authoritative server.
 * Old car selections are migrated by normalizeKart; city traffic is independent. */
export const KARTS = [
  { id: 'apex', name: 'Apex Sprint', detail: 'Balanced · Your first podium', speed: 1, handling: 1.06, brake: 1, shield: 0, ammunition: 0 },
  { id: 'oobi', name: 'Eagle Shifter', detail: 'Speed · Own the straight', speed: 1.08, handling: .96, brake: .96, shield: 0, ammunition: 0 },
  { id: 'oodi', name: 'Illyrian Drift', detail: 'Handling · Chase the perfect drift', speed: .98, handling: 1.18, brake: 1.05, shield: 0, ammunition: 0 },
  { id: 'ooli', name: 'Besa Endurance', detail: 'Control · Smooth through every turn', speed: .96, handling: 1.1, brake: 1.15, shield: 0, ammunition: 0 },
  { id: 'oopi', name: 'Dajti Cross', detail: 'Acceleration · Quick off the grid', speed: 1.03, handling: 1.02, brake: 1.02, shield: 0, ammunition: 0 },
  { id: 'photon', name: 'Photon GT', detail: 'Electric sprint · Responsive acceleration', speed: 1.10, handling: 1.02, brake: 1.02, shield: 0, ammunition: 0 },
  { id: 'vortex', name: 'Vortex R', detail: 'Electric sport · Built for drift', speed: 1.02, handling: 1.23, brake: 1.04, shield: 0, ammunition: 0 },
  { id: 'aegis', name: 'Aegis XR', detail: 'Electric endurance · Fast launch', speed: 1.04, handling: 1.08, brake: 1.18, shield: 0, ammunition: 0 },
  ...FUTURE_KART_CONCEPTS
];

// Adding player choices must not change seeded AI identities or stat defaults.
const stockKartRoster=KARTS.slice(0,8);
export function defaultKartForSlot(slot=0){
  const index=Number.isFinite(slot)?Math.max(0,Math.floor(slot)):0;
  return stockKartRoster[index % stockKartRoster.length];
}
