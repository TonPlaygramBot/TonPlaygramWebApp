import {equipmentZoom} from '../shared/equipment.mjs';

// Presentation only: this does not adjust the game's hit ray or simulation.
const normal=Object.freeze({mode:'none',zoom:1,hideHeldProp:false});
const iron=Object.freeze({mode:'iron',zoom:1,hideHeldProp:false});
const binoculars=Object.freeze({mode:'binoculars',zoom:5,hideHeldProp:true});
export function streetOpticalView(player,body,access,inVehicle=false) {
  if(!player||!body||inVehicle||player.carId||player.aircraftId||
    player.health<=0||access?.parachute?.open)return normal;
  if(access?.binoculars)return binoculars;
  if(!player.weapon||player.weapon==='punch'||!body.aim||body.action||!(body.wall>=.8))return normal;
  const zoom=equipmentZoom(player);
  return zoom>1?{mode:'scope',zoom,hideHeldProp:false}:iron;
}

// Keep zoom targets and sensitivity intact; shorten only the local Royale
// presentation blend on foot, for both pressing and releasing Aim.
export function streetOpticalBlend(dt,quick=false){
  return dt>0&&Number.isFinite(dt)?1-Math.exp(-dt*(quick?26:12)):1;
}
