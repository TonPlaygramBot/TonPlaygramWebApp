// Device-local, explicitly selected rendering preference; no player identity.
const KEY='tpg:four-in-row:graphics:v1';
const DEFAULT='fhd60';
const valid=value=>value==='hd50'||value==='fhd60'||value==='qhd90'||value==='uhd120';

export function readFourGraphicsPreference(storage) {
  try {
    const value=(storage??globalThis.localStorage)?.getItem(KEY);
    return valid(value)?value:DEFAULT;
  } catch { return DEFAULT; }
}

export function writeFourGraphicsPreference(value,storage) {
  if(!valid(value)) return false;
  try {
    const target=storage??globalThis.localStorage;
    if(!target) return false;
    target.setItem(KEY,value);
    return true;
  } catch { return false; }
}

export function fourFloorPreset(value) {
  return value==='qhd90'||value==='uhd120'?value:undefined;
}
