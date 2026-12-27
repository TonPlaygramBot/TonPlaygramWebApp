import { clearPath, sweep } from './arcadePhysics.mjs';
import { nearbyActors } from './crowdSim.mjs';
import { keepInLane } from './streetLayout.mjs';
import { fireLimit } from './officerCondition.mjs';

/** @typedef {{time:number, rest:number, dx:number, dz:number, seen?:number[], fires?:number[]}} Surge */
const duration = .55;

function stepAside(s, a, dx, dz) {
  const from = { x:a.x, y:(a.level ?? 0) + .42, z:a.z };
  const to = { x:a.x + dx, y:from.y, z:a.z + dz };
  keepInLane(to, s.stage, s.trucks ?? []);
  if (to.x !== a.x + dx || (s.session && to.z < -70) || sweep(s, from, to, .32, null)) return false;

  // Allow an existing overlap to separate, but never make it worse.
  let blocked = false;
  function check(other) {
    if (other === a || other.visible === false || other.hidden || other.held) return;
    const gap = (to.x - other.x)**2 + (to.z - other.z)**2;
    if (gap < .72**2 && gap < (a.x - other.x)**2 + (a.z - other.z)**2) blocked = true;
  }
  check(s.player);
  if (s.session?.crowd?.tick) nearbyActors(s.session.crowd, a, 1.6, check);
  else for (const other of s.duel.actors) check(other);
  if (blocked) return false;
  a.x = to.x;
  a.z = to.z;
  return true;
}

// Custody uses the same footprint as ordinary movement, without applying
// a separate sidestep to one member of a constrained pair.
export function flareDistanceSq(s,actor,zone) {
  const level = actor.level ?? 0;
  if (zone.kind !== 'flare' || zone.cosmetic || zone.age < 0 || zone.age >= zone.life ||
      zone.radius <= 0 || Math.abs(level - zone.y) > .3) return Infinity;
  const gap = (actor.x - zone.x)**2 + (actor.z - zone.z)**2;
  if (gap > zone.radius**2 || !clearPath(s, {x:zone.x,y:zone.y+.25,z:zone.z},
    {x:actor.x,y:level+.25,z:actor.z})) return Infinity;
  return gap;
}

// One pulse per exposure, even where successive rings overlap. The game
// clock advances the lockout after leaving, but the pace effect ends at once.
export function applySurgeZone(s, actor, p, dt) {
  if (!(dt > 0) || s.paused || s.outcome || actor.visible === false || actor.hidden || actor.held) return;
  const d = s.duel;
  let pulse = p.surge;
  if (!pulse && !d.zones.length) return;
  if (pulse) {
    pulse.rest -= dt;
    if (pulse.rest <= 0) pulse = p.surge = undefined;
  }
  let source, distance = Infinity, remaining = 0;
  const officer=s.session?.mode==='free' && actor.faction==='police';
  const seen=officer ? pulse?.seen ?? [] : null;
  const fires=officer ? pulse?.fires ?? [] : null;
  for (const zone of d.zones) {
    const gap = flareDistanceSq(s,actor,zone);
    if (gap===Infinity) continue;
    if (gap < distance || gap === distance && zone.id < source.id) {
      source = zone;
      distance = gap;
    }
    remaining = Math.max(remaining, zone.life - zone.age);
    if (seen && seen.length<fireLimit && !seen.includes(zone.id)) {
      seen.push(zone.id);
      fires.push(zone.id);
    }
  }
  if (!source) {
    if (pulse) pulse.time = duration;
    return;
  }
  const side = actor.id % 2 ? -1 : 1;
  if (!pulse) {
    const length = Math.sqrt(distance);
    const dx = length ? (actor.x - source.x) / length : side;
    const dz = length ? (actor.z - source.z) / length : 0;
    pulse = p.surge = {time:0, rest:1.25, dx, dz};
    if (officer) Object.assign(pulse,{seen,fires});
    // Preserve the last few energy points and any stronger reaction.
    p.stamina -= Math.min(7, Math.max(0, p.stamina - 8));
    if (!p.reaction && !p.fall && !p.stun) {
      p.reaction = .35;
      p.dx = dx;
      p.dz = dz;
    }
    if (actor === s.player) {
      d.message = 'Unaza e flakës · Ngadalësim';
      d.messageTime = 1.15;
    }
  }
  pulse.rest = Math.max(pulse.rest, remaining + dt);
  if (pulse.time >= duration) return;
  const slice = Math.min(dt, duration - pulse.time);
  pulse.time += slice;
  // recover() clears slow every tick. Never override another zone's cost.
  p.slow = Math.max(p.slow, .1);
  const c = s.contact;
  if (actor === s.player || actor.id === d.partner || p.stun || p.fall || p.reach ||
      actor.state === 'stumble' || actor.state === 'recover' || actor.state === 'surrender' ||
      actor.id === c?.ownerId || actor.id === c?.attendingId || actor.id === c?.marcherId) return;

  // Story ranks are resampled every tick. Offset their current slot on a
  // smooth out-and-back arc. Free movers retain each incremental step.
  const fixed = !s.session && c?.officers?.[actor.id] === actor;
  const stride = fixed ? .3 * Math.sin(Math.PI * pulse.time / duration) : 1.35 * slice;
  const { dx, dz } = pulse;
  if (!stepAside(s, actor, stride*(.8*dx - side*.6*dz), stride*(.8*dz + side*.6*dx))) {
    stepAside(s, actor, stride*(.8*dx + side*.6*dz), stride*(.8*dz - side*.6*dx));
  }
}
