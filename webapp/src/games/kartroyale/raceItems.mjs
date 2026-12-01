import { sampleCircuitDistance, cornerSpeedLimit } from './circuitMetrics.mjs';

export const RACE_ITEM_RULES = Object.freeze({ pickupRadius: 2.25, pickupCooldown: 12,
  shieldDuration: 4, boostDuration: 1.8, rocketSpeed: 52, rocketLife: 1.7,
  rocketRadius: 1.1, lockTime: .75, lockWindow: 2.75, hazardLifetime: 12, tireDamageDuration: 10, hitSpeedFactor: .68, hitImmunity: 1.5, maxPickups: 24 });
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
  r.itemRocketLock ??= null;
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
// Stay within the nearby road corridor instead of shooting across city blocks.
function rocketOnRoad(p, track) {
  const count = track.points.length;
  let nearest = null;
  for (let offset = -8; offset <= 8; offset++) {
    const index = ((p.index || 0) + offset + count) % count;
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
// Lock controls the warning/launch sequence, not projectile steering.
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
export function getRaceItemCues(r, racers, time) {
  if (!active(r)) return { lock: null, incoming: null };
  const own = r.itemRocketLock;
  const lock = own && time < own.expiresAt ? (time < own.readyAt ? 'targeting' : 'ready') : null;
  let incoming = null;
  for (const other of racers) {
    if (other.id === r.id || !active(other)) continue;
    if (other.itemRocket?.targetId === r.id) return { lock, incoming: 'rocket' };
    if (other.itemRocketLock?.targetId === r.id && time < other.itemRocketLock.expiresAt) incoming = 'targeted';
  }
  return { lock, incoming };
}
/** AI uses the same two inputs, warning and supplies as a human. */
export function shouldAIUseRaceItem(r, racers, track, time) {
  if (!r.raceItem || !active(r) || r.itemUseHeld || time < 2) return false;
  if (r.raceItem === 'rocket') {
    if (r.airborne || r.itemRocket) return false;
    const lock = r.itemRocketLock;
    if (lock && time < lock.expiresAt)
      return time >= lock.readyAt && Number.isFinite(targetDistance(r, racers.find(o => o.id === lock.targetId)));
    return !!targetAhead(r, racers);
  }
  if (r.raceItem === 'tireRepair') return (r.tireDamage || 0) > 0;
  if (r.raceItem === 'hazard') return !r.airborne && !r.tireHazard && racers.some(o=>{
    if (o === r || !active(o)) return false;
    const dx=o.x-r.x,dz=o.z-r.z,s=Math.sin(r.yaw),c=Math.cos(r.yaw);
    const back=-(dx*s+dz*c);
    return back>4 && back<18 && Math.abs(dx*c-dz*s)<2.2 && Math.abs((o.groundY||0)-(r.groundY||0))<1;
  });
  if (r.raceItem === 'shield') return r.itemShield <= 0 && (
    !!getRaceItemCues(r, racers, time).incoming || racers.some(o => {
      const p = o.itemRocket;
      if (o === r || !p) return false;
      const dx = r.x - p.x, dz = r.z - p.z;
      return Math.hypot(dx, dz) < 32 && dx * p.vx + dz * p.vz > 0;
    })
  );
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
  const pickups = raceItemPickups(track);
  for (let i = 0; i < racers.length; i++) {
    const r = racers[i];
    initializeRaceItems(r);
    r.itemShield = Math.max(0, r.itemShield - dt);
    r.itemHitImmunity = Math.max(0, r.itemHitImmunity - dt);
    r.tireDamage = Math.max(0, r.tireDamage - dt);
    if (r.tireHazard && time >= r.tireHazard.expiresAt) r.tireHazard = null;
    const pressed = r.input?.useItem === true;
    const rising = pressed && !r.itemUseHeld;
    r.itemUseHeld = pressed;
    if (!active(r)) { r.itemRocket = null; r.itemRocketLock = null; r.itemShield = 0; r.tireHazard = null; r.tireDamage = 0; continue; }
    const lock = r.itemRocketLock;
    if (lock && (r.raceItem !== 'rocket' || r.airborne || time >= lock.expiresAt ||
        !Number.isFinite(targetDistance(r, racers.find(o => o.id === lock.targetId))))) r.itemRocketLock = null;
    if (!r.raceItem && time > 1 && !r.airborne && r.speed > 1) {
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
    let targetId;
    if (kind === 'rocket') {
      if (r.itemRocket || r.airborne) continue;
      const pending = r.itemRocketLock;
      if (!pending) {
        const target = targetAhead(r, racers);
        if (target) r.itemRocketLock = { targetId: target.id, readyAt: time + RACE_ITEM_RULES.lockTime,
          expiresAt: time + RACE_ITEM_RULES.lockTime + RACE_ITEM_RULES.lockWindow };
        continue;
      }
      if (time < pending.readyAt) continue;
      targetId = pending.targetId;
      r.itemRocketLock = null;
    }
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
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
      const offset = (r.bodyLength || 2) * .5 + .5;
      r.itemRocket = { id: r.itemEvent, targetId, x: r.x + s * offset, z: r.z + c * offset,
        y: (r.groundY || 0) + .65, index: r.index, vx: s * RACE_ITEM_RULES.rocketSpeed,
        vz: c * RACE_ITEM_RULES.rocketSpeed, life: RACE_ITEM_RULES.rocketLife };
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
    for (const target of racers) {
      if (target === owner || !active(target) || target.airborne ||
          Math.abs(p.y - ((target.groundY || 0) + .65)) > 2.5) continue;
      const test = distanceToSegment(target.x, target.z, p.x, p.z, nx, nz);
      if (test.distance <= RACE_ITEM_RULES.rocketRadius + (target.bodyWidth || 1.27) * .35 &&
          (!hit || test.t < hit.t || (test.t === hit.t && String(target.id) < String(hit.target.id)))) hit = { target, t: test.t };
    }
    if (hit) { hits.push({ owner, target: hit.target }); owner.itemRocket = null; }
    else { p.x = nx; p.z = nz; p.life -= dt; if (p.life <= 0) owner.itemRocket = null; }
  }
  const impacted = new Set();
  for (const { owner, target } of hits) {
    event(owner, 'hit');
    if (target.itemShield > 0) { event(target, 'blocked'); continue; }
    if (target.itemHitImmunity > 0 || impacted.has(target)) continue;
    impacted.add(target);
    target.speed *= RACE_ITEM_RULES.hitSpeedFactor;
    target.hitFlash = Math.max(target.hitFlash || 0, .3);
    target.itemHitImmunity = RACE_ITEM_RULES.hitImmunity;
    event(target, 'hit');
  }
}
