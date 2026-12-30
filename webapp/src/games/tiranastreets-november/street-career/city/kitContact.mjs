import { reportCrime } from '../../shared/cityLife.mjs';
import { careerKits as kits } from '../../revolucion/arcade.mjs';
import { districts, toWorld } from '../../revolucion/cityWalk.mjs';
import { traceShot } from '../shotCore.mjs';

// Both sides of a district boundary use the same civilian, fire and glass
// systems. Keep one target ledger per action across all fireworks pulses.
export function applyStreetHit(sim,a,hit,target,dir,car) {
  const kind=a.kind;
  if (kind==='bloom') return;
  if (target) {
    // Use Career's existing hit reactions, dispatch, and arrest system.
    // A single fireworks volley only scores once against a given person.
    const key='npc:'+target.id;
    if (a.targets.includes(key)) return;
    a.targets.push(key);
    sim.arrest.provoke(target,kind);
    const amount=kind==='flare'?14:kind==='nova'?9:kits[kind].points;
    if (amount) sim.damage(target,amount,sim.player);
    reportCrime(sim.state,sim.player,target.kind==='gang'?4:55);
  } else if (hit.kind!=='air') {
    if (car) {
      const key='car:'+car.id;
      if (a.targets.includes(key)) return;
      a.targets.push(key);
      sim.combat.damageVehicle(car,kits[kind].points||1,sim.player,'bullet');
    }
    if (kind!=='pad') sim.combat.streetImpact(hit,kind,dir,car);
  }
}

// District actors and props live in the march frame. Test the exact same
// segment in the host world before committing either impact.
export function marchSweep(sim,district,from,to,local,a,streetCars) {
  const start=toWorld(district,from),end=toWorld(district,to);
  const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z;
  const length=Math.hypot(dx,dy,dz);
  if (length<1e-6) return;
  const dir={x:dx/length,y:dy/length,z:dz/length};
  const cars=sim.cars();
  const {hit,target}=traceShot(sim.world,start,dir,length,cars,sim.state.npcs);
  const t=hit.distance/length;
  if (hit.kind==='air' || hit.kind==='ground' || t>1 || local && t>=local.t) return;
  // Preserve the district's own ignition, suppression and feedback for
  // cars already registered there. Never debit the same car twice.
  if (local?.streetCar!=null && hit.kind==='car' && streetCars?.[local.streetCar]?.id===hit.objectId) return;
  const car=hit.kind==='car' && cars.find(v=>v.id===hit.objectId);
  const x=to.x-from.x,z=to.z-from.z;
  const planar=Math.hypot(x,z) || 1;
  const yaw=districts[district].yaw,c=Math.cos(yaw),s=Math.sin(yaw);
  const normal=hit.normal ?? {x:-dir.x,z:-dir.z};
  return {x:from.x+x*t,y:from.y+dy*t,z:from.z+z*t,t,dx:x/planar,dz:z/planar,
    nx:c*normal.x-s*normal.z,nz:s*normal.x+c*normal.z,material:target?'body':car?'metal':'wall',target:null,
    cityContact:()=>applyStreetHit(sim,a,hit,target,dir,car)};
}
