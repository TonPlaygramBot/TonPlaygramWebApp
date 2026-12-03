export const WEAPON_QUICK_LIMIT=4;
export const WEAPON_QUICK_PREFS='tonplaygram.tirana-streets.quick-inventory.v1';

export function cleanWeaponPins(value){
  return [...new Set(Array.isArray(value)
    ?value.slice(0,32).filter(id=>typeof id==='string'&&(id===''||/^[\w-]{1,64}$/.test(id)))
    :[])].slice(0,WEAPON_QUICK_LIMIT);
}
export function loadWeaponPins(){
  try{return cleanWeaponPins(JSON.parse(globalThis.localStorage.getItem(WEAPON_QUICK_PREFS)||'[]'));}
  catch{return [];}
}
export function saveWeaponPins(pins){
  try{globalThis.localStorage.setItem(WEAPON_QUICK_PREFS,JSON.stringify(cleanWeaponPins(pins)));}
  catch{/* unavailable or full storage does not disable the HUD */}
}
export function toggleWeaponPin(pins,id){
  const clean=cleanWeaponPins(pins);
  if(clean.includes(id))return clean.filter(pin=>pin!==id);
  return clean.length<WEAPON_QUICK_LIMIT?cleanWeaponPins([...clean,id]):clean;
}
/** This only builds visual slots. It cannot add equipment to the game inventory. */
export function quickWeaponSlots(weapons,selected,pins){
  const owned=new Map(weapons.map(slot=>[slot.id,slot]));
  const eligible=weapons.filter(s=>s.id&&!['melee','throwable'].includes(s.category));
  const ids=[...new Set([...cleanWeaponPins(pins),...eligible.map(s=>s.id),...weapons.map(s=>s.id)])]
    .filter(id=>owned.has(id)).slice(0,WEAPON_QUICK_LIMIT);
  // Keep the rail stable while switching visible slots. From the full bag, show
  // a newly equipped non-pinned item in the last slot without changing saved pins.
  if(owned.has(selected)&&!ids.includes(selected)){
    if(ids.length>=WEAPON_QUICK_LIMIT)ids[WEAPON_QUICK_LIMIT-1]=selected;
    else ids.push(selected);
  }
  return ids.map(id=>owned.get(id));
}
