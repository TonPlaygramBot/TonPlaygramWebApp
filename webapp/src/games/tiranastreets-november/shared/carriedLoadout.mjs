/** Slots are local gameplay state. Ownership and ammo stay in inventory. */
export const CARRY_SLOT_COUNT=3;

export function carryEligible(id,inventory,catalog){
  if(typeof id!=='string'||!id||id==='fpsGunAttack'||!inventory||!Object.hasOwn(inventory,id))return false;
  const item=catalog.get(id);
  return !!item&&item.category!=='equipment';
}

export function normalizeCarriedSlots(saved,inventory,catalog,active){
  const valid=id=>carryEligible(id,inventory,catalog);
  const unique=new Set();
  const supplied=Array.isArray(saved);
  const slots=Array.from({length:CARRY_SLOT_COUNT},(_,index)=>{
    const id=supplied?saved[index]:null;
    if(!valid(id)||unique.has(id))return null;
    unique.add(id);return id;
  });
  // A legacy save retains its selected item. Prefer core kit over utility gear.
  const entries=Object.keys(inventory||{}).filter(valid);
  const extra=entries.filter(id=>['melee','throwable'].includes(catalog.get(id)?.category));
  const preferred=[...(!supplied&&valid(active)?[active]:[]),...entries.filter(id=>!extra.includes(id)),...extra];
  for(const id of preferred){
    const vacancy=slots.indexOf(null);if(vacancy<0)break;
    if(unique.has(id))continue;
    slots[vacancy]=id;unique.add(id);
  }
  return slots;
}

export function assignCarriedSlot(player,index,id,catalog){
  if(!Array.isArray(player.carriedSlots)||!Number.isInteger(index)||index<0||index>=CARRY_SLOT_COUNT||
     !carryEligible(id,player.inventory,catalog))return false;
  const slots=normalizeCarriedSlots(player.carriedSlots,player.inventory,catalog,player.weapon);
  const existing=slots.indexOf(id);
  if(existing>=0&&existing!==index)slots[existing]=slots[index];
  slots[index]=id;
  player.carriedSlots=slots;return true;
}

export function pickCarriedItem(player,id,catalog){
  if(!carryEligible(id,player.inventory,catalog))return false;
  if(!Array.isArray(player.carriedSlots)||player.carriedSlots.includes(id))return true;
  // Loot never evicts gear or cancels a reload when all three slots are filled.
  const hole=player.carriedSlots.indexOf(null);
  if(hole<0)return false;
  const slots=player.carriedSlots.slice(0,CARRY_SLOT_COUNT);slots[hole]=id;player.carriedSlots=slots;
  return true;
}

export function canSelectCarriedItem(player,id,catalog){
  return id===''||carryEligible(id,player.inventory,catalog)&&
    (!Array.isArray(player.carriedSlots)||player.carriedSlots.includes(id));
}

export function equipCarriedItem(player,id,catalog){
  if(!canSelectCarriedItem(player,id,catalog))return false;
  if(!id&&player.weapon)player.holsteredWeapon=player.weapon;
  player.weapon=id;
  if(id)player.holsteredWeapon=id;
  player.reloadAt=0;
  return true;
}

export function holsterCarriedItem(player,catalog){
  const id=player.weapon?'':canSelectCarriedItem(player,player.holsteredWeapon,catalog)&&player.holsteredWeapon
    ?player.holsteredWeapon:player.carriedSlots?.find(id=>canSelectCarriedItem(player,id,catalog)&&id)||'';
  return equipCarriedItem(player,id,catalog);
}
