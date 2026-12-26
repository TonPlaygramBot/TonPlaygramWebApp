// The legacy graphics key may contain restored automatic/default values.
const KEY='tpg:checkers:explicit-floor:v1';
const valid=id=>id==='hz60_fhd'||id==='hz90_2k'||id==='hz120_4k'||id==='hz144_6k';
export function readCheckersEntryFloorPreset(initialGraphics,storage) {
  try {
    const picked=(storage??globalThis.localStorage)?.getItem(KEY);
    if(picked!==initialGraphics)return undefined;
    return picked==='hz90_2k'?'qhd90':picked==='hz120_4k'||picked==='hz144_6k'?'uhd120':undefined;
  } catch { return undefined; }
}
export function saveCheckersFloorPreference(id,storage) {
  if(!valid(id))return false;
  try {
    const target=storage??globalThis.localStorage;
    if(!target)return false;
    target.setItem(KEY,id);
    return true;
  } catch { return false; }
}
