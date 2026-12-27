import { burnSeconds } from '../revolucion/vehicleFire.mjs';

/** Mechanical wear preserves paint. Soot belongs to a vehicle exposed to fire. */
export function vehicleDamageAppearance(car,fireAge=0){
  const wear=Math.max(0,Math.min(1,car.destroyed?1:1-(car.health??140)/140));
  const charred=!!(car.charred||car.exploded||car.burning);
  const soot=car.charred ? 1 : Math.min(1,fireAge/burnSeconds);
  const brightness=1-Math.max(wear*(charred ? .78 : .14),soot*.957);
  return {brightness,roughness:Math.max(wear,soot)*(charred ? .95 : .62),charred};
}
