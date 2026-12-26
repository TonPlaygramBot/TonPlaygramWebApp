// Existing frame-rate storage contains automatic choices. A separate marker
// records only the user's explicit graphics click; never opt in implicitly.
const KEY='tpg:murlan:explicit-floor:v1';
const valid=id=>id==='fhd60'||id==='smooth90'||id==='uhd120';
export function readMurlanEntryFloorPreset(initialGraphics,storage) {
  try {
    const picked=(storage??globalThis.localStorage)?.getItem(KEY);
    if(picked!==initialGraphics)return undefined;
    return picked==='smooth90'?'qhd90':picked==='uhd120'?'uhd120':undefined;
  } catch { return undefined; }
}
export function saveMurlanFloorPreference(id,storage) {
  if(!valid(id))return false;
  try {
    const target=storage??globalThis.localStorage;
    if(!target)return false;
    target.setItem(KEY,id);
    return true;
  } catch { return false; }
}
