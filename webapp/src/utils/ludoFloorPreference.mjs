// The existing refresh choice can be automatic. Only an explicit user click
// can opt into the optional, bounded shared floor detail on the next visit.
const KEY='tpg:ludo:explicit-floor:v1';
const valid=id=>['hd50','fhd60','qhd90','uhd120','uhd144'].includes(id);
export function readLudoEntryFloorPreset(initialGraphics,storage){
  try{
    const picked=(storage??globalThis.localStorage)?.getItem(KEY);
    if(picked!==initialGraphics)return undefined;
    return picked==='qhd90'?'qhd90':picked==='uhd120'||picked==='uhd144'?'uhd120':undefined;
  }catch{return undefined;}
}
export function saveLudoFloorPreference(id,storage){
  if(!valid(id))return false;
  try{
    const target=storage??globalThis.localStorage;
    if(!target)return false;
    target.setItem(KEY,id);
    return true;
  }catch{return false;}
}
