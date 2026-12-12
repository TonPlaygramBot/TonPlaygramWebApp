import { serviceTruck, suspendTruck, truckFlashSeconds, truckStatus } from './waterCycle.mjs';

// Free Protest uses one arcade meter per entity, independent of its mesh,
// paint material, model and orientation. Never infer real component state.
export const novaStock = 9;
export const novaPulses = 20;
export const pulseInterval = .18;

export function createDroneState(live) {
  return { x:0, y:5.1, z:-14, yaw:0, active:live, painted:false, energy:3 };
}

export function moveDrone(s,dt) {
  const d=s.duel.drone;
  if (!d.active || !d.energy || d.painted) return;
  const focus=s.session.director.focus;
  const follow=1-Math.exp(-dt*1.45);
  d.x+=(Math.sin(s.elapsed*.47)*4.25-d.x)*follow;
  d.z+=(Math.max(-62,Math.min(-8,focus.z-4))-d.z)*follow;
  d.y=5.1+.28*Math.sin(s.elapsed*2);
  d.yaw=s.elapsed*.56;
}

// One mark per actor, independent of the short-lived impact particle pool.
// Store only values keyed by stable district-local IDs, never render objects.
export function rememberStreet(s) {
  return {
    supplies: s.duel.actors.filter(a=>a.faction==='marcher').map(a=>({id:a.id,ammo:{...a.duel.ammo}})),
    actors: s.duel.actors.filter(a=>a.duel.painted).map(a=>a.id),
    trucks: s.trucks.map(({id, painted, energy, colour, recovery, reserve, exitZ, scored}) =>
      ({id, painted, energy, colour, recovery, reserve, exitZ, scored})),
    drone:{painted:s.duel.drone.painted,energy:s.duel.drone.energy}
  };
}

export function restoreStreet(s,record) {
  if (!record) return;
  Object.assign(s.duel.drone,record.drone);
  s.duel.drone.active=record.drone.energy>0;
  for (const {id,ammo} of record.supplies ?? []) {
    const actor=s.duel.actors[id];
    if (actor?.faction==='marcher') Object.assign(actor.duel.ammo,ammo);
  }
  for (const id of record.actors) {
    const actor=s.duel.actors[id];
    if (actor) actor.duel.painted=true;
  }
  for (const t of s.trucks) {
    const saved=record.trucks.find(entry=>entry.id===t.id);
    if (!saved) continue;
    Object.assign(t,saved);
    if (t.painted) {
      t.z=t.exitZ;
      suspendTruck(t,s.hazards);
    } else if (t.recovery>0) serviceTruck(t,t.recovery);
  }
  if (record.actors.length || record.drone.painted) s.duel.engaged=true;
}

/** @param {any} state @param {any} action @param {any} hit */
export function markStreet(state,action,hit) {
  if (state.session?.mode!=='free') return false;
  const d=state.duel;
  const truck=hit.vehicle!=null ? state.trucks[hit.vehicle] : null;
  if (truck && (truck.visible===false || truck.offStreet || truck.state==='refill')) return false;
  // Per-unit caps. Later pulses still collide but cannot repeatedly spend
  // the meter. Round IDs increase with the simulation's action serial.
  if (action.group) {
    if (!truck || d.actors[action.author]?.faction!=='marcher' || !Number.isInteger(action.round)) return false;
    if (action.round<=truck.lastRound) return true;
    truck.lastRound=action.round;
  } else if (action.author!==-1) return false;
  if (truck && !action.group && action.volley) {
    if (truck.lastVolley>=action.volley.id) return true;
    truck.lastVolley=action.volley.id;
  }
  const prop=hit.drone ? d.drone : truck;
  const bin=hit.obstacle!=null && d.obstacles.find(b=>b.id===hit.obstacle && b.active);
  const key=truck?.id ?? (bin && 'bin-'+bin.id);
  if (action.kind==='flare' && key) {
    const point=truck || bin;
    const old=d.zones.find(z=>z.owner===key);
    if (old) d.zones.splice(d.zones.indexOf(old),1);
    if (d.zones.length>=6) d.zones.shift();
    d.zones.push({kind:'flare',attached:truck?'vehicle':'bin',author:action.author,id:action.id,
      owner:key,x:point.x,z:point.z,yaw:point.yaw ?? 0,y:.015,age:0,
      radius:truck?2.7:.88,life:9,cosmetic:true});
    if (bin) return true;
  }
  if (!prop) return false;
  if (truck) {
    truck.flash=truckFlashSeconds;
    // The player earns festival livery in arcade. Support adds colour
    // without a second player reward. No contact extends a service clock.
    if (action.kind==='bloom') {
      if (action.group) truck.colour=Math.min(3,truck.colour+1);
      return true;
    }
    if (truck.painted || truck.recovery>0) return true;
  }
  const before=prop.energy;
  // Both mineral sizes use the same bounded condition effect. Historical
  // marks may still be restored, but new contacts cannot leave paint.
  const chip = action.kind==='chalk' || action.kind==='ink';
  if (action.kind==='flare' || chip ||
    (truck && (action.kind==='pad' || action.kind==='nova'))) {
    // Keep group echoes and drone contacts on their own smaller meters.
    const cost = action.group ? 1 : action.kind === 'flare' ? (truck ? 3 : 2)
      : chip && truck ? 2 : 1;
    prop.energy = Math.max(0,prop.energy-cost);
  } else return false;
  if (truck && (!truck.energy || truck.painted)) suspendTruck(truck,state.hazards);
  else if (!prop.energy) prop.active=false;
  if (before && !prop.energy && !action.group && !truck?.scored && !action.volley?.scored) {
    if (truck) truck.scored=true;
    if (action.volley) action.volley.scored=true;
    d.score++;
    state.events.push('objective');
  }
  return true;
}

export function followBursts(d,trucks) {
  for (const z of d.zones) {
    if (!z.attached) continue;
    const prop=z.attached==='bin'
      ? d.obstacles.find(b=>b.active && 'bin-'+b.id===z.owner)
      : trucks.find(t=>t.id===z.owner && !t.offStreet && t.state!=='refill');
    if (!prop) { z.age=z.life; continue; }
    z.x=prop.x; z.z=prop.z; z.yaw=prop.yaw ?? 0;
  }
}

export function statusLabel(s,c) {
  const truck=c.vehicle!=null && s.trucks?.[c.vehicle];
  if (truck) return 'Ujë · '+truckStatus(truck);
  if (c.drone) {
    const unit=s.duel.drone;
    return 'Dron · '+(!unit.energy?'Jashtë loje':unit.painted?'Me bojë':unit.energy+'/3');
  }
  if (c.obstacle!=null) return 'Kosh';
  const actor=c.target!=null && s.duel.actors[c.target];
  if (actor?.duel?.painted) return 'Me bojë';
  if (s.session?.mode==='free' && actor?.faction==='police' && actor.duel) {
    if (actor.duel.withdraw>0) return 'Tërheqje';
    if (actor.duel.guard>.2 && c.material==='shield') return 'Mburojë';
    if (actor.resolve<65 && c.material==='body') return 'Qëndresa · '+Math.round(actor.resolve)+'%';
  }
  return '';
}
