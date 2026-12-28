import { ignition } from './vehicleFire.mjs';
import { localGlassContact, recordGlass, markVan, vanLabel } from './parkedVan.mjs';
import { flareLimit, serviceTruck, stopTruck, suspendTruck, truckFlashSeconds, truckStatus } from './waterCycle.mjs';
import { cancelDroneSignal } from './mistLight.mjs';
import { landingOffset } from './streetObstacles.mjs';
import { symptomLabel } from './recovery.mjs';

// Free Protest uses one arcade meter per entity, independent of its mesh,
// paint material, model and orientation. Never infer real component state.
export const novaStock = 9;
export { novaPulses, pulseInterval } from './nova.mjs';

// Local height of the runners on the cast mesh. Land in the same street
// frame the camera and contacts use, even after leaving the district.
export const droneRestY = .43;
const descent = .88;
const settle = .24;
// The district owns one flying slot and two replacements for this encounter.
// Reuse the same scene object only after the falling wreck has settled.
export const droneReserve = 2;
export const droneDelay = 9;

export function createDroneState(live) {
  return {
    x:0, y:5.1, z:-14, yaw:0, active:live, painted:false, energy:3,
    flight:'hover', replacementsUsed:0, dropHeight:0, dropAge:0, dropX:0, drift:0, landedAt:-Infinity
  };
}

// Stop following the crowd and leave the contact set immediately. Keep
// rendering the same mesh throughout the drop and its single small bounce.
function advanceDrop(d,dt) {
  if (d.flight==='grounded') return;
  d.dropAge=Math.min(descent+settle,d.dropAge+dt);
  // Ease clear of a temporary street bin before reaching its top.
  if (d.drift) d.x=d.dropX+d.drift*(1-Math.max(0,1-d.dropAge/.66)**2);
  if (d.dropAge<descent) {
    d.flight='falling';
    d.y=d.dropHeight-(d.dropHeight-droneRestY)*(d.dropAge/descent)**2;
  } else if (d.dropAge<descent+settle) {
    d.flight='settling';
    const t=(d.dropAge-descent)/settle;
    d.y=droneRestY+.52*t*(1-t);
  } else {
    d.flight='grounded';
    d.y=droneRestY;
  }
}

export function moveDrone(s,dt) {
  if (!(dt>0) || s.paused || s.outcome) return;
  const d=s.duel.drone;
  if (d.flight!=='hover') {
    const descending=d.flight==='falling';
    advanceDrop(d,dt);
    if (descending && d.flight!=='falling') d.landedAt=s.elapsed;
    if (s.session.config?.career && d.flight==='grounded' && !d.energy &&
        d.replacementsUsed<droneReserve && Number.isFinite(d.landedAt) &&
        s.elapsed-d.landedAt>=droneDelay && !s.tour?.walking &&
        s.session.director.event!=='disperse' && !(s.session.crowd.line?.time>0)) {
      Object.assign(d,createDroneState(true),{
        replacementsUsed:d.replacementsUsed+1,
        x:d.replacementsUsed ? -7 : 7, y:11, z:-55
      });
    }
    return;
  }
  if (!d.active || !d.energy || d.painted) return;
  const focus=s.session.director.focus;
  const follow=1-Math.exp(-dt*1.45);
  d.x+=(Math.sin(s.elapsed*.47)*4.25-d.x)*follow;
  d.z+=(Math.max(-62,Math.min(-8,focus.z-4))-d.z)*follow;
  const hover=5.1+.28*Math.sin(s.elapsed*2);
  d.y=d.replacementsUsed ? d.y+(hover-d.y)*follow : hover;
  d.yaw=s.elapsed*.56;
  // Turi can still see this flight when stepping just outside a gathering.
  // Keep its district copy current until the player joins another street.
  const record=s.tour?.walking && s.tour.status[s.tour.district];
  if (record) Object.assign(record.drone,d);
}

// One mark per actor, independent of the short-lived impact particle pool.
// Store only values keyed by stable district-local IDs, never render objects.
export function rememberStreet(s) {
  return {
    supplies: s.duel.actors.filter(a=>a.faction==='marcher').map(a=>({id:a.id,ammo:{...a.duel.ammo}})),
    actors: s.duel.actors.filter(a=>a.duel.painted).map(a=>a.id),
    trucks: s.trucks.map(({id, painted, energy, colour, recovery, reserve, exitZ, scored, charred, fire, flareContacts}) =>
      ({id, painted, energy, colour, recovery, reserve, exitZ, scored, charred, fire:fire && {...fire}, flareContacts:[...flareContacts]})),
    drone:{...s.duel.drone}, departed:s.elapsed
  };
}

export function restoreStreet(s,record) {
  if (!record) return;
  const drone=Object.assign(s.duel.drone,record.drone);
  drone.active=drone.energy>0;
  if (!drone.active) {
    // Older records had only a condition meter. A depleted one has landed.
    const elapsed=Math.max(0,s.elapsed-record.departed);
    if (drone.flight==='falling' && elapsed+drone.dropAge>=descent) {
      drone.landedAt=record.departed+descent-drone.dropAge;
    }
    advanceDrop(drone,record.drone.flight ? elapsed : descent+settle);
  }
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
    if (t.painted || t.career && !t.energy) {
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
  if (hit.streetCar!=null) {
    const car=state.session.field?.streetCars?.[hit.streetCar];
    if (!car || !state.session.config?.career || action.author!==-1 || action.kind!=='flare' ||
        action.resolved || action.group || car.charred) return false;
    car.fire ??= ignition(car,hit);
    return true;
  }
  if (hit.van) return markVan(d.van,state.elapsed,action,hit,state.session.config?.career);
  const truck=hit.vehicle!=null ? state.trucks[hit.vehicle] : null;
  if (truck && (truck.visible===false || truck.offStreet || truck.state==='refill')) return false;
  const flare=truck && action.kind==='flare';
  if (flare) {
    if (hit.material && hit.material!=='glass' && hit.material!=='metal' || hit.target!=null ||
        hit.drone || hit.obstacle!=null || !Number.isSafeInteger(action.id) || action.id<1) return false;
    if (truck.recovery>0 || truck.painted || truck.charred || !truck.career && (!truck.energy || truck.state==='offline') ||
        truck.state==='draining' || action.resolved || truck.flareContacts.includes(action.id)) return true;
  }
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
  if (flare && truck.career && !truck.fire) {
    truck.fire=ignition(truck,hit);
    if (truck.energy) stopTruck(truck,state.hazards);
  }
  const key=truck?.career ? null : truck?.id ?? (bin && 'bin-'+bin.id);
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
  if (hit.drone && !prop.active) return false;
  if (truck) {
    if (truck.career && !truck.energy) return true;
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
  // Drone and truck use different arcade rules. A valid player chip or
  // Nova collision retires the drone in a single contact.
  const chip = action.kind==='chalk' || action.kind==='ink';
  if (truck && chip && hit.material==='glass') {
    const point=localGlassContact(truck,truck.glassTime,hit);
    if (point) recordGlass(truck,point);
  }
  if (flare) {
    // A chorus can renew the artwork. Only the player's own first-surface
    // contact counts, and the cosmetic zone never enters this path.
    if (action.group) return true;
    truck.flareContacts.push(action.id);
    if (truck.flareContacts.length===flareLimit) truck.energy=0;
  } else if (!truck && (chip || action.kind==='nova')) {
    prop.energy=0;
  } else if (action.kind==='flare' || chip || (truck && (action.kind==='pad' || action.kind==='nova'))) {
    const cost = action.group || action.kind === 'pad' ? 1 : 2;
    prop.energy = Math.max(0,prop.energy-cost);
  } else return false;
  if (truck && (!truck.energy || truck.painted)) suspendTruck(truck,state.hazards);
  else if (!prop.energy) {
    prop.active=false;
    prop.flight='falling';
    prop.dropHeight=prop.y;
    prop.dropX=prop.x;
    if (d.obstacles.length) {
      prop.drift=0;
      for (const below of d.obstacles) {
        prop.drift=landingOffset(prop.x,prop.z,below);
        if (prop.drift) break;
      }
    }
    cancelDroneSignal(d.light);
  }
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
  if (c.streetCar!=null) return 'Makinë';
  if (c.van && s.duel.van) return vanLabel(c.custody ? s.duel.van.custody : s.duel.van,s.elapsed);
  const truck=c.vehicle!=null && s.trucks?.[c.vehicle];
  if (truck) return 'Ujë · '+truckStatus(truck);
  if (c.drone) {
    const unit=s.duel.drone;
    if (unit.flight==='falling') return 'Dron · Po bie';
    if (unit.flight==='settling' || unit.flight==='grounded') return 'Dron · Në tokë';
    return 'Dron · '+(!unit.energy?'Jashtë loje':unit.painted?'Me bojë':unit.energy+'/3');
  }
  if (c.obstacle!=null) return 'Kosh';
  const actor=c.target!=null && s.duel.actors[c.target];
  if (actor?.duel?.painted) return 'Me bojë';
  if (s.session?.mode==='free' && actor?.faction==='police' && actor.duel) {
    if (actor.duel.withdraw>0) return 'Tërheqje';
    if (actor.duel.guard>.2 && c.material==='shield')
      return c.kind==='nova' || actor.duel.novaBrace ? 'Mburojë · Qëndresa '+Math.round(actor.resolve)+'%' : 'Mburojë';
    if (actor.condition?.remaining && c.material==='body') return symptomLabel(actor.condition);
    if (actor.resolve<65 && c.material==='body') return 'Qëndresa · '+Math.round(actor.resolve)+'%';
  }
  return '';
}
