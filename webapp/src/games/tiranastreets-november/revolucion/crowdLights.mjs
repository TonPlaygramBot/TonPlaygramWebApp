import {mistRadius} from './mistLight.mjs';
import {clearPath, sweep} from './arcadePhysics.mjs';

/** @typedef {{x:number,z:number,radius:number,start:number,end:number,ready:number,ring:boolean}} LightStep */

// The previous crowd grid still represents the positions at the start of
// this tick. Read only newly emitted lights and newly resolved contacts.
// Active floor rings also warn late arrivals just outside the visible edge.
export function readLightCues(crowd, frame, nearby) {
  const s = frame.blockers;
  if (s?.session?.mode !== 'free' || !s.duel || s.tour?.walking || s.paused || s.outcome) return;
  const d = s.duel, now = frame.time;
  const cloud = d.light?.phase==='cloud' && d.light.age<.65 && (d.light.age===0 || crowd.tick%6===0);
  if (!cloud && !d.zones.length && !d.effects.length && !d.shots.length) return;
  function cue(source, radius, ring) {
    // Effect IDs and actor IDs are different namespaces. In particular
    // the point supplied to the grid must have no observer ID.
    const point = {x:source.x, y:Math.max(.25,source.y), z:source.z};
    function watch(a) {
      if (a.faction !== 'marcher' || a.held || a.paired || a.hidden || a.visible === false ||
          a.id === s.contact?.marcherId || a.duel?.action || a.duel?.reach || a.duel?.fall ||
          a.duel?.stun || a.state === 'stumble' || a.state === 'recover') return;
      const old = a.lightStep;
      if (!ring && old && old.ready > now) return;
      const level = a.level ?? 0;
      const d2 = (a.x-point.x)**2 + (a.z-point.z)**2;
      if (d2 > radius*radius || source.y < level-.25 || source.y > level+(ring ? .3 : 2.1)) return;
      if (!clearPath(s, point, {x:a.x,y:level+(ring ? .25 : 1),z:a.z})) return;
      if (ring && old?.ring && old.end > now) {
        // Two overlapping rings must not repeatedly reverse a walker.
        const previous = (a.x-old.x)**2 + (a.z-old.z)**2;
        if (previous > d2+.2) {
          old.x = point.x;
          old.z = point.z;
          old.radius = radius;
        } else if (previous > old.radius**2) return;
        old.end = now + .34;
        old.ready = old.end + .45;
        return;
      }
      const start = now + .025 + .019*a.phase;
      const end = start + (ring ? .44 : .76 + .035*a.phase);
      a.lightStep = {x:point.x, z:point.z, radius, start, end, ready:end+.8, ring};
    }
    if (crowd.tick) nearby(crowd,point,radius+.5,watch);
    else for (const a of crowd.agents) watch(a);
  }
  // A soft gap opens around the glowing ring, then the original goals
  // resume. Reuse the same local grid, visibility and sidestep budget.
  if (cloud) cue({x:d.light.x,y:.22,z:d.light.z},mistRadius+.65,true);
  for (const z of d.zones) {
    if (z.kind === 'flare' && !z.cosmetic && z.age >= 0 && z.age < z.life && z.radius > 0 &&
        (!z.age || crowd.tick % 6 === 0)) cue(z,z.radius+.85,true);
  }
  for (const e of d.effects) {
    if (e.age === 0 && (e.kind === 'nova' || e.kind === 'flare')) cue(e,3.45,false);
  }
  for (const b of d.shots) {
    if (b.age === 0 && (b.kind === 'nova' || b.kind === 'flare')) cue(b,2.8,false);
  }
}

// Only read within the synchronous move() call. Reuse the same two
// scratch points per actor, including when sliding along a boundary.
const from = {x:0,y:0,z:0}, to = {x:0,y:0,z:0};

// Feed a temporary goal into ordinary locomotion, preserving the actor's
// place in the moving march for when the light fades.
export function lightTarget(a, time) {
  const cue = a.lightStep;
  if (!cue || cue.end <= time || a.held || a.paired || a.duel?.action || a.duel?.reach ||
      a.state === 'stumble' || a.state === 'recover') return;
  if (time < cue.start) return a;
  let x = a.x - cue.x, z = a.z - cue.z;
  const length = Math.hypot(x,z);
  x = length ? x/length : Math.cos(a.phase);
  z = length ? z/length : Math.sin(a.phase);
  const gap = Math.max(0,cue.radius-length);
  const offset = Math.min(.48,gap*.3)*Math.sin(a.phase);
  to.x = a.x + x*gap - offset*z;
  to.z = a.z + z*gap + offset*x;
  return to;
}

// Use the same expanded collider as the first sidestep. Slide along a
// free axis when an outward step meets a wall instead of snapping across.
export function limitStep(a, s, dt) {
  from.x = a.x;
  from.z = a.z;
  from.y = to.y = (a.level ?? 0)+.42;
  to.x = a.x+a.vx*dt;
  to.z = a.z+a.vz*dt;
  if (!sweep(s,from,to,.32,null)) return;
  to.z = a.z;
  if (!sweep(s,from,to,.32,null)) { a.vz = 0; return; }
  to.x = a.x;
  to.z = a.z+a.vz*dt;
  a.vx = 0;
  if (sweep(s,from,to,.32,null)) a.vz = 0;
}
