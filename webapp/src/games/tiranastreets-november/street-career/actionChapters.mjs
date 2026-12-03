// Fictional solo jobs. Coordinates reuse playable road points in the game;
// they do not represent real institutions, targets or security arrangements.
export const ACTION_CHAPTERS = Object.freeze([
  Object.freeze({
    id: 'echo-vault', title: 'Vault of Echoes', district: 'LANA → BLLOKU',
    type: 'combat', soloOnly: true, operation: true, enemies: 5, time: 660, reward: 750,
    description: 'A fictional arcade vault is running on a decoy core. Drive to the set, disarm the Echo crew, recover the core and make it back to the safe point.',
    approachPoint: [-60.62, 430, 'Studio staging point'],
    encounterPoint: [85.38, 678.17, 'Echo set'],
    stopPoints: [[-262.46, 887.09, 'Studio safe point']],
    intel: Object.freeze({ label: 'TAKE THE CORE', item: 'decoy core', cue: 'mission-flash', alarmDamage: 20, alarmHold: 7 })
  }),
  Object.freeze({
    id: 'relay-delivery', title: 'Relay under pressure', district: 'QENDËR → ALI DEMI',
    type: 'delivery', soloOnly: true, time: 480, reward: 560,
    description: 'Collect the relay case and deliver it to two fictional contacts. The case loses integrity from impacts or damage; finish the entire route with it intact.',
    stopPoints: [[-99.7, 75.53, 'Relay pickup'], [479.91, -180.97, 'Relay contact'], [1613.26, 73.99, 'Final relay']],
  }),
  Object.freeze({
    id: 'silent-beacon', title: 'Silent Beacon', district: 'ALI DEMI → QENDËR',
    type: 'combat', soloOnly: true, operation: true, enemies: 7, time: 900, reward: 1000, escapeHold: 5,
    description: 'The rival Beacon crew has the relay key. Drive to the designated game marker, secure the staging area against the fictional crew, recover the key and return to the safe point.',
    approachPoint: [1613.26, 73.99, 'Beacon staging point'],
    encounterPoint: [1688.02, -17.12, 'Beacon set'],
    stopPoints: [[479.91, -180.97, 'Beacon safe point']],
    intel: Object.freeze({ label: 'TAKE THE KEY', item: 'relay key' })
  })
]);
export const ACTION_CHAPTER_IDS = Object.freeze(ACTION_CHAPTERS.map(({id}) => id));
export function instantiateActionChapters(roadPoint) {
  const point = ([x,z,name]) => ({...roadPoint(x,z), name});
  return ACTION_CHAPTERS.map(({approachPoint,encounterPoint,stopPoints,...chapter}) => ({
    ...chapter, stops: stopPoints.map(point),
    ...(approachPoint ? {approach: point(approachPoint), combatZone: point(encounterPoint)} : {})
  }));
}
