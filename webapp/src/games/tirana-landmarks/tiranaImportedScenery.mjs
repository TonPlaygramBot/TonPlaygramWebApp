// These three unique rows in the stock imported fleet are static scenery.
// Keep the shared inventory and active vehicle/model registries unchanged.
const REMOVED_STATIC_PROPS = new Set(['helicopter', 'f15', 'support-truck']);

/**
 * @template {{ assetId?: string, racingAsset?: string }} Placement
 * @param {readonly Placement[]} fleet
 * @returns {Placement[]}
 */
export function tiranaImportedScenery(fleet) {
  const counts = new Map();
  for (const {assetId} of fleet) {
    if (REMOVED_STATIC_PROPS.has(assetId)) counts.set(assetId, (counts.get(assetId) ?? 0) + 1);
  }
  // Retain new or ambiguous instances rather than removing them by model type.
  return fleet.filter(({assetId}) => counts.get(assetId) !== 1);
}
