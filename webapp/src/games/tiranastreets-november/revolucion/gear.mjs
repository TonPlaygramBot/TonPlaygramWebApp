// Wearables only last for this attempt. Their IDs are independent of the
// collectible print indices in existing campaign saves.
export const armorCapacity = 30;
export const blurFactor = .3;
export const staggerFactor = .5;
export const mistFactor = .5;

/** @typedef {'mask' | 'goggles' | 'helmet' | 'vest'} GearId */
/** @type {{id: GearId, name: string, benefit: string, color: string}[]} */
export const gear = [
  { id: 'mask', name: 'Gas mask', benefit: '50% less mist & drone damage', color: '#55f5bd' },
  { id: 'goggles', name: 'Ski goggles', benefit: '70% shorter blur', color: '#62cdff' },
  { id: 'helmet', name: 'Builder’s helmet', benefit: '50% shorter stagger', color: '#ffcc4a' },
  { id: 'vest', name: 'Bulletproof vest', benefit: '+' + armorCapacity + ' armor', color: '#c19bff' }
];

// Four spots per route in walking order. Keep clear of the six prints,
// objective circles and waiting marchers, including on the narrow bridge.
const locations = [
  [[-3, -6], [0, -18], [3.5, -30], [3, -42]],
  [[2, -9], [1, -16], [-.5, -30], [-4, -38]],
  [[-3.5, -6], [-2.5, -18], [1, -30], [5, -41]],
  [[2.5, -8], [2, -22], [-1.5, -30], [-.5, -41]],
  [[-3, -6], [-3, -20], [1.5, -30], [2, -44]]
];

export function gearFor(stage) {
  return gear.map((item, i) => {
    const [x, z] = locations[stage][i];
    return { ...item, x, z, taken: false };
  });
}
