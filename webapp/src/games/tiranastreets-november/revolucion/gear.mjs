// Wearables only last for this attempt. Their IDs are independent of the
// collectible print indices in existing campaign saves.
export const armorCapacity = 30;
export const blurFactor = .3;
export const staggerFactor = .5;
export const mistFactor = .5;

/** @typedef {'mask' | 'goggles' | 'helmet' | 'vest' | 'motorbike'} GearId */
/** @type {{id: GearId, name: string, benefit: string, color: string}[]} */
export const gear = [
  { id: 'mask', name: 'Gas mask', benefit: 'Blocks spray blindness · 50% less mist & drone damage', color: '#55f5bd' },
  { id: 'goggles', name: 'Ski goggles', benefit: '70% shorter blur', color: '#62cdff' },
  { id: 'helmet', name: 'Builder’s helmet', benefit: '50% shorter stagger', color: '#ffcc4a' },
  { id: 'vest', name: 'Bulletproof vest', benefit: '+' + armorCapacity + ' armor', color: '#c19bff' },
  { id: 'motorbike', name: 'Motorbike helmet', benefit: 'Includes all three headgear bonuses', color: '#ff865f' }
];

// Keep the full-face option beside the starting point, opposite the cheer pickup.
const locations = [
  [[-3, -6], [0, -18], [3.5, -30], [3, -42], [-2.45, -1.8]],
  [[2, -9], [1, -16], [-.5, -30], [-4, -38], [2.45, -1.8]],
  [[-3.5, -6], [-2.5, -18], [1, -30], [5, -41], [-2.45, -1.8]],
  [[2.5, -8], [2, -22], [-1.5, -30], [-.5, -41], [2.45, -1.8]],
  [[-3, -6], [-3, -20], [1.5, -30], [2, -44], [-2.45, -1.8]]
];

// Keep the helmet on the approach side of the starting line so it can
// be collected without making immediate contact with a truck attendant.
const squareLocations = [[-5.2, -6.5], [5.4, -9.5], [-4.7, -10], [4, -15], [-3.5, -2]];

/** @param {GearId} id */
export function coveredByMotorbike(id) {
  return id === 'mask' || id === 'goggles' || id === 'helmet';
}

// Keep actual pickups separate from their benefits so collecting an individual
// piece later can never apply the same timer reduction a second time.
/** @param {Record<GearId, boolean>} equipped @param {GearId} id */
export function hasBonus(equipped, id) {
  return equipped[id] || (equipped.motorbike && coveredByMotorbike(id));
}

// The original arcade pickup clears the mist. In Career it protects
// the hands during a return, never the eyes or breathing.
export function gloveFiltersMist(s) {
  return !s.session?.config?.career && !!s.starMist?.glove.taken;
}

export function gearFor(stage, live = false, career = false) {
  const points = live ? squareLocations : locations[stage];
  return gear.map((item, i) => {
    const [x, z] = points[i];
    const benefit = career && item.id === 'mask' ? 'Blocks spray · 50% less gas damage & stamina loss'
      : career && item.id === 'goggles' ? 'Prevents gas eye irritation · 70% shorter spray blur'
      : item.benefit;
    return { ...item, benefit, x, z, taken: false };
  });
}
