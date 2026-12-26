// Pool and Snooker retain their legacy (shared and automatically populated)
// frame-rate key. Only an explicit click in the corresponding game opts in.
const keys = Object.freeze({
  pool: 'tpg:pool:explicit-native-floor:v1',
  snooker: 'tpg:snooker:explicit-native-floor:v1'
});
const valid = Object.freeze({
  pool: new Set(['fhd60', 'qhd90', 'uhd120']),
  snooker: new Set(['hd50', 'fhd60', 'fhd90', 'qhd90', 'uhd120'])
});
// A failed storage update must not reinstate an old marker within this runtime.
const failed = new Set();
export function readCueArenaEntryNativeFloor(game, initialGraphics, storage) {
  if (!Object.hasOwn(keys, game) || initialGraphics !== 'uhd120' || failed.has(game)) return false;
  try { return (storage ?? globalThis.localStorage)?.getItem(keys[game]) === 'uhd120'; }
  catch { return false; }
}
export function saveCueArenaFloorPreference(game, id, storage) {
  if (!Object.hasOwn(keys, game) || !valid[game].has(id)) return false;
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) throw new Error('Storage unavailable');
    const marker = id === 'uhd120' ? 'uhd120' : 'off';
    target.setItem(keys[game], marker);
    if (target.getItem(keys[game]) !== marker) throw new Error('Storage did not retain marker');
    failed.delete(game);
    return true;
  } catch {
    failed.add(game);
    return false;
  }
}
