import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {equipmentZoom} from '../shared/equipment.mjs';

const nonOpticalCategories=new Set(['melee','throwable','explosive','launcher','drone','equipment']);

// Presentation only: this does not adjust the game's hit ray or simulation.
const normal=Object.freeze({mode:'none',zoom:1,hideHeldProp:false});
const iron=Object.freeze({mode:'iron',zoom:1,hideHeldProp:false});
const binoculars=Object.freeze({mode:'binoculars',zoom:5,hideHeldProp:true});
export function streetOpticalView(player,body,access,inVehicle=false) {
  if(!player||!body||inVehicle||player.carId||player.aircraftId||
    player.health<=0||access?.parachute?.open)return normal;
  if(access?.binoculars)return binoculars;
  const item=WEAPON_BY_ID.get(player.weapon);
  if(!item||nonOpticalCategories.has(item.category)||!body.aim||body.action||!(body.wall>=.8))return normal;
  const zoom=equipmentZoom(player);
  return zoom>1?{mode:'scope',zoom,hideHeldProp:true}:iron;
}
