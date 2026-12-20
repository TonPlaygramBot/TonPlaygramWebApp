import {RUSH,ROCKET_IMPACT,rushTumbling,rushShot,stepRush,rushBlock,rushApproach,rushLine,windUpRush,markRushPass,stepRushPass} from './rocketRush.mjs';
import {damageRacer} from './collisions.mjs';
import { sampleCircuitDistance, cornerSpeedLimit } from './circuitMetrics.mjs';

export const RACE_ITEM_RULES = Object.freeze({ pickupRadius: 2.25, pickupCooldown: 12,
  shieldDuration: 4, boostDuration: 1.8, rocketSpeed: 52, rocketLife: 1.7,
  rocketRadius: 1.1, hitDamage: 12, hazardLifetime: 12, tireDamageDuration: 10, hitSpeedFactor: .68, ...ROCKET_IMPACT, maxPickups: 24 });
const active = r => !r.finished && !r.retired && !r.disconnected;
const layouts = new WeakMap();
/** Geometry only is cached; race state lives entirely on racers and survives snapshots.
 * Supplies are personal, so side-by-side racers are never favored by array order. */
export function raceItemPickups(track) {
  if (layouts.has(track)) return layouts.get(track);
  const count = Math.min(RACE_ITEM_RULES.maxPickups, Math.max(6, Math.ceil(track.length / 125)));
  const kinds = ['rocket', 'shield', 'boost', 'hazard', 'tireRepair'];
  const result = Array.from({ length: count }, (_, id) => {
    const p = sampleCircuitDistance(track, track.length * (id + .42) / count);
    return { ...p, id, kind: kinds[id % kinds.length] };
  });
  layouts.set(track, result);
  return result;
}
export function initializeRaceItems(r) {
  r.raceItem ??= null;
  r.itemCooldowns ??= {};
  r.itemShield ??= 0;
  r.itemRocket ??= null;
  // Old snapshots may still contain the retired two-tap input state.
  if(r.itemRocketLock) delete r.itemRocketLock;
  r.tireHazard ??= null;
  r.tireDamage ??= 0;
  r.itemUseHeld ??= false;
  r.itemEvent ??= 0;
  r.itemEventKind ??= '';
  r.itemHitImmunity ??= 0;
}
const event = (r, kind) => { r.itemEvent = (r.itemEvent || 0) + 1; r.itemEventKind = kind; };
function distanceToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { distance: Math.hypot(x - ax - dx * t, z - az - dz * t), t };
}
// First contact with a moving kart's arcade radius, in relative space.
// Starting inside it is an immediate hit, including at negligible speed.
function rushContact(p,nx,nz,old,r,radius){
  const x=p.x-old.x, z=p.z-old.z;
  const dx=nx-r.x-x, dz=nz-r.z-z;
  const outside=x*x+z*z-radius*radius;
  if(outside<=0)return 0;
  const closing=-(x*dx+z*dz),speed2=dx*dx+dz*dz;
  const root=closing*closing-speed2*outside;
  if(closing<=0||root<0)return Infinity;
  return outside/(closing+Math.sqrt(root));
}
// Stay within the nearby road corridor instead of shooting across city blocks.
function rocketOnRoad(p, track) {
  const count = track.points.length;
  let nearest = null;
  for (let offset = -8; offset <= 8; offset++) {
    const index = (((p.index || 0) + offset) % count + count) % count;
    const a = track.points[index], b = track.points[(index + 1) % count];
    const d = distanceToSegment(p.x, p.z, a.x, a.z, b.x, b.z).distance;
    if (!nearest || d < nearest.distance) nearest = { distance: d, index,
      width: Math.min(a.width ?? track.width, b.width ?? track.width) };
  }
  if (nearest.distance > Math.max(1, nearest.width * .5)) return false;
  p.index = nearest.index;
  return true;
}
// The race authority chooses the closest valid rival in the normal arcade lane.
// Only the AI consults this before choosing to spend the pickup.
function targetDistance(r, o) {
  if (!o || o === r || !active(o) || o.airborne) return Infinity;
  const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
  const dx = o.x - r.x, dz = o.z - r.z, ahead = dx * s + dz * c;
  return ahead > 4 && ahead < 45 && Math.abs(dx * c - dz * s) < 1.8 &&
    Math.abs((o.groundY || 0) - (r.groundY || 0)) < 2.5 ? ahead : Infinity;
}
function targetAhead(r, racers) {
  let target = null, nearest = Infinity;
  for (const other of racers) {
    const distance = targetDistance(r, other);
    if (distance < nearest || (target && distance === nearest && String(other.id) < String(target.id))) {
      target = other; nearest = distance;
    }
  }
  return target;
}
// The warning follows the moving pickup. It clears when a kart moves away
// or passes it. No targeting state survives a change of lane.
export function getRaceItemCues(r, racers) {
  if(r.rush && active(r) && !r.airborne) {
    let nearest=1.15,side,aim;
    const x=Math.sin(r.yaw),z=Math.cos(r.yaw);
    for(const o of racers) {
      if(o===r || !active(o))continue;
      const eta=rushApproach(r,o);
      if(eta<nearest) {
        nearest=eta;
        side=(o.itemRocket.x-r.x)*x+(o.itemRocket.z-r.z)*z<0?'rear':'front';
      } else if(o.rush?.aim && o.rush.aimId===r.id) {
        aim=(o.x-r.x)*x+(o.z-r.z)*z<0?'rear':'front';
      }
    }
    const {rocketSpeed,rocketLife}=RACE_ITEM_RULES;
    const ready=r.raceItem==='rocket' && !r.itemRocket && !rushTumbling(r);
    return {incoming:side?'rocket':null,side,aim,
      frontClear:ready&&!!rushLine(r,racers,rocketSpeed,rocketLife),
      rearClear:ready&&!!rushLine(r,racers,rocketSpeed,rocketLife,true)};
  }
  if (active(r) && !r.airborne) for (const other of racers) {
    const p = other.itemRocket;
    if (!p || other.id === r.id || !active(other)) continue;
    const dx=r.x-p.x, dz=r.z-p.z;
    const along=(dx*p.vx+dz*p.vz)/RACE_ITEM_RULES.rocketSpeed;
    const across=Math.abs(dx*p.vz-dz*p.vx)/RACE_ITEM_RULES.rocketSpeed;
    if(along>0 && along<45 && across<2.4 && Math.abs((r.groundY||0)+.65-(p.y??.65))<2.5)
      return {incoming:'rocket'};
  }
  return {incoming:null};
}
/** The AI uses the same single input and supplies as a human. */
export function shouldAIUseRaceItem(r, racers, track, time) {
  if (!r.raceItem || !active(r) || r.itemUseHeld || time < 2) return false;
  if (r.raceItem === 'rocket') {
    if (r.airborne || r.itemRocket) return false;
    if (r.rush) return !rushTumbling(r) && rushShot(r,racers,RACE_ITEM_RULES.rocketSpeed,RACE_ITEM_RULES.rocketLife);
    return !!targetAhead(r, racers);
  }
  if (r.raceItem === 'tireRepair') return (r.tireDamage || 0) > 0;
  if (r.raceItem === 'hazard') return !r.airborne && !r.tireHazard && racers.some(o=>{
    if (o === r || !active(o)) return false;
    const dx=o.x-r.x,dz=o.z-r.z,s=Math.sin(r.yaw),c=Math.cos(r.yaw);
    const back=-(dx*s+dz*c);
    return back>4 && back<18 && Math.abs(dx*c-dz*s)<2.2 && Math.abs((o.groundY||0)-(r.groundY||0))<1;
  });
  if (r.raceItem === 'shield') return r.itemShield <= 0 && !!getRaceItemCues(r, racers).incoming;
  const p = track.points[r.index];
  return r.raceItem === 'boost' && !r.airborne && r.speed > 10 &&
    !r.braking && Math.abs(r.steering || 0) < .18 &&
    cornerSpeedLimit(track, { ...p, index: r.index }, 45) > 31;
}
/** Called once per fixed physics step on the authority. previousPositions is
 * captured before physics, providing swept pickups even on slower devices. */
export function stepRaceItems(racers, track, dt, time, previousPositions = []) {
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(time)) return;
  dt = Math.min(dt, .05);
  const rush = !!racers[0]?.rush;
  if (rush) {
    stepRush(racers,dt);
    for(const r of racers) if(r.rush?.chase)stepRushPass(r,racers,track.length,dt);
    // Observe the same prepared grid before any driver releases a shot.
    for(const r of racers) if(r.rush && r.ai && active(r)) {
      const direction=windUpRush(r,racers,dt,RACE_ITEM_RULES.rocketSpeed,RACE_ITEM_RULES.rocketLife);
      r.input.useItem=!!direction;
      r.input.shootBack=direction==='rear';
    }
  }
  const pickups = rush ? null : raceItemPickups(track);
  for (let i = 0; i < racers.length; i++) {
    const r = racers[i];
    initializeRaceItems(r);
    if (!r.rush) r.itemShield = Math.max(0, r.itemShield - dt);
    r.itemHitImmunity = Math.max(0, r.itemHitImmunity - dt);
    r.tireDamage = Math.max(0, r.tireDamage - dt);
    if (r.tireHazard && time >= r.tireHazard.expiresAt) r.tireHazard = null;
    const pressed = r.input?.useItem === true;
    const rising = pressed && !r.itemUseHeld;
    r.itemUseHeld = pressed;
    if (!active(r)) { r.itemRocket = null; r.itemShield = 0; r.tireHazard = null; r.tireDamage = 0; continue; }
    if (pickups && !r.raceItem && time > 1 && !r.airborne && r.speed > 1) {
      const old = previousPositions[i] || r;
      for (const p of pickups) {
        if (time < (r.itemCooldowns[p.id] || 0)) continue;
        if (distanceToSegment(p.x, p.z, old.x, old.z, r.x, r.z).distance > RACE_ITEM_RULES.pickupRadius) continue;
        r.raceItem = p.kind;
        r.itemCooldowns[p.id] = time + RACE_ITEM_RULES.pickupCooldown;
        event(r, 'pickup');
        break;
      }
    }
    if (!rising || !r.raceItem) continue;
    const kind = r.raceItem;
    if (kind === 'rocket' && (r.itemRocket || r.airborne || (r.rush && rushTumbling(r)))) continue;
    if (kind === 'tireRepair' && r.tireDamage <= 0) continue;
    if (kind === 'hazard') {
      if (r.tireHazard || r.airborne || r.speed <= 2) continue;
      const offset=(r.bodyLength||2)*.5+.65;
      const trap={x:r.x-Math.sin(r.yaw)*offset,z:r.z-Math.cos(r.yaw)*offset,index:r.index,
        y:r.groundY||0,expiresAt:time+RACE_ITEM_RULES.hazardLifetime};
      if (!rocketOnRoad(trap, track)) continue;
      r.tireHazard=trap;
    }
    r.raceItem = null;
    event(r, kind);
    if (kind === 'shield') r.itemShield = RACE_ITEM_RULES.shieldDuration;
    else if (kind === 'tireRepair') r.tireDamage = 0;
    else if (kind === 'boost') {
      r.turbo = Math.max(r.turbo || 0, RACE_ITEM_RULES.boostDuration);
      r.boost = Math.min(100, (r.boost || 0) + 20);
      r.boostEvent = (r.boostEvent || 0) + 1;
    } else if(kind === 'rocket') {
      const rear=!!r.rush && r.input.shootBack===true;
      if (r.rush) {
        r.rush.shots++;
        if(rear)r.rush.rearShots++;
        r.rush.launchKick=1;
        r.rush.reload=RUSH.reload;
      }
      const direction=rear?-1:1;
      const s = direction*Math.sin(r.yaw), c = direction*Math.cos(r.yaw);
      const offset = (r.bodyLength || 2) * .5 + .5;
      r.itemRocket = { id: r.itemEvent, x: r.x + s * offset, z: r.z + c * offset,
        y: (r.groundY || 0) + .65, index: r.index, vx: s * RACE_ITEM_RULES.rocketSpeed,
        vz: c * RACE_ITEM_RULES.rocketSpeed, life: RACE_ITEM_RULES.rocketLife };
      if(rear)r.itemRocket.rear=true;
    }
  }
  // Arcade trap is swept against the previous/current racing positions.
  // It is a small visible zone in the sim, not a model of a real object.
  for (const owner of racers) {
    const trap=owner.tireHazard;
    if (!trap) continue;
    let hit=null;
    for (let i=0; i<racers.length; i++) {
      const target=racers[i];
      if (target===owner || !active(target) || target.airborne || Math.abs(trap.y-(target.groundY||0))>1) continue;
      const old=previousPositions[i]||target;
      const sweep=distanceToSegment(trap.x,trap.z,old.x,old.z,target.x,target.z);
      if (sweep.distance<1.05 && (!hit || sweep.t<hit.t || (sweep.t===hit.t && String(target.id)<String(hit.target.id)))) hit={target,t:sweep.t};
    }
    if (hit) {
      owner.tireHazard=null;
      if (hit.target.itemShield>0) event(hit.target,'blocked');
      else if (!hit.target.tireDamage) {
        hit.target.tireDamage=RACE_ITEM_RULES.tireDamageDuration;
        event(hit.target,'punctured');
      }
    }
  }
  // Collect hit intents before applying them: simultaneous rockets have no
  // dependence on racer iteration order, and shield activation always wins ties.
  const hits = [];
  for (const owner of racers) {
    const p = owner.itemRocket;
    if (!p || !active(owner)) continue;
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    const roadProbe = { ...p, x: nx, z: nz };
    if (!rocketOnRoad(roadProbe, track)) { owner.itemRocket = null; continue; }
    p.index = roadProbe.index;
    let hit = null;
    for (let i=0;i<racers.length;i++) {
      const target=racers[i];
      if (target === owner || !active(target) || target.airborne ||
          Math.abs(p.y - ((target.groundY || 0) + .65)) > 2.5) continue;
      const radius=RACE_ITEM_RULES.rocketRadius+(target.bodyWidth||1.27)*.35;
      // Preserve ordinary ranked race collision rules.
      let t;
      if (rush) t=rushContact(p,nx,nz,previousPositions[i]||target,target,radius);
      else {
        const test=distanceToSegment(target.x,target.z,p.x,p.z,nx,nz);
        t=test.distance<=radius?test.t:Infinity;
      }
      if (t<=1 && (!hit || t<hit.t || (t===hit.t && String(target.id)<String(hit.target.id)))) hit={target,t};
    }
    if (hit) { hits.push({ owner, target: hit.target, pickup:p, t:hit.t }); owner.itemRocket = null; }
    else { p.x = nx; p.z = nz; p.life -= dt; if (p.life <= 0) owner.itemRocket = null; }
  }
  const impacted = new Set();
  if (rush && hits.length>1) hits.sort((a,b)=>a.t-b.t||String(a.owner.id).localeCompare(String(b.owner.id)));
  for (const { owner, target, pickup, t } of hits) {
    event(owner, 'hit');
    const contact={at:time, x:pickup.x+pickup.vx*dt*t, y:pickup.y, z:pickup.z+pickup.vz*dt*t,
      yaw:Math.atan2(pickup.vx,pickup.vz)};
    if (target.itemShield > 0) {
      event(target, 'blocked');
      target.itemDeflect={...contact,id:target.itemEvent};
      if(target.rush)rushBlock(target);
      continue;
    }
    if (target.itemHitImmunity > 0 || impacted.has(target)) continue;
    impacted.add(target);
    target.itemImpact={...contact,id:(target.impactId||0)+1};
    if (owner.rush) {
      owner.rush.hits++;
      if(pickup.rear)owner.rush.rearHits++;
      else markRushPass(owner,target,track.length);
      owner.rush.lastCue='hit';
      owner.rush.cueTime=.85;
    }
    const loss=damageRacer(target,RACE_ITEM_RULES.hitDamage);
    const dot=Math.cos(contact.yaw-target.yaw);
    const panel=!rush || dot>.55 ? 'damageRear' : dot<-.55 ? 'damageFront' : 'damageSide';
    target[panel]=Math.min(100,(target[panel]||0)+loss);
    target.speed *= RACE_ITEM_RULES.hitSpeedFactor;
    target.turbo=0;
    target.impactId=(target.impactId||0)+1;
    target.impactMaterial='metal';
    target.impact=.94;
    target.impactNx=pickup.vx/RACE_ITEM_RULES.rocketSpeed;
    target.impactNz=pickup.vz/RACE_ITEM_RULES.rocketSpeed;
    target.impactCooldown=.3;
    target.hitFlash = Math.max(target.hitFlash || 0, .3);
    target.itemHitImmunity = RACE_ITEM_RULES.hitImmunity;
    if(target.rush) {
      target.rush.aim='';
      target.rush.aimId=null;
      target.rush.aimTime=0;
    }
    event(target, 'hit');
  }
}
