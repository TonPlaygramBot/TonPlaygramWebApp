import {unavailableOfficer} from './evacuation.mjs';
import {mistRadius} from './mistLight.mjs';
import {clearPath, sweep} from './arcadePhysics.mjs';

/** @typedef {{x:number,z:number,radius:number,start:number,end:number,ready:number,ring:boolean,lane?:{round:number,nx:number,nz:number}}} LightStep */

// Keep the central strip free for Turi. Responders take their places outside
// this strip and remain planted while nearby walkers step to the nearer side.
export const novaClearance = 1.35;

export function occupied(a) {
  return a.evac || a.knockedOut || a.retreating || a.relocating ||
    a.receiving || a.careRest || a.supportFor>=0 ||
    a.divert || a.aiding || a.held || a.paired || a.hidden || a.visible===false;
}

function clearNovaPath(crowd, frame, nearby, shot) {
  const {vx,vy,vz,x,y,z,action} = shot;
  const speed = Math.hypot(vx,vz);
  if (!(speed>0)) return;
  const s=frame.blockers, now=frame.time;
  // A shot starts at the hand, not the centre of the camera. Stop at the
  // same first panel, vehicle, street or opposing body as the live sweep.
  const time=Math.min(13/speed,shot.life);
  const gravity=shot.gravity ?? 0;
  const tip={x:x+time*vx,y:y+time*(vy-.5*gravity*time),z:z+time*vz};
  const hit=sweep(s,shot,tip,action.radius,-1);
  const length=speed*time*(hit?.t ?? 1);
  if (length<.15) return;
  const dx=vx/speed, dz=vz/speed;
  const centre={x:x+.5*length*dx,z:z+.5*length*dz};
  const round=action.volley?.id ?? action.id;
  function sidestep(a) {
    const old=a.lightStep;
    if (a.faction!=='marcher' || occupied(a) || a.id===s.contact?.marcherId ||
        a.injury || a.eyeSting || a.slipping || a.distress ||
        a.duel?.action || a.duel?.reach || a.duel?.fall || a.duel?.stun ||
        a.state==='stumble' || a.state==='recover' || a.state==='surrender' ||
        (old?.ring && old.end>now)) return;
    const ahead=(a.x-x)*dx+(a.z-z)*dz;
    const across=(a.z-z)*dx-(a.x-x)*dz;
    const travel=ahead/speed;
    const level=a.level ?? 0, height=y+travel*(vy-.5*gravity*travel)-level;
    const continuing=old?.lane?.round===round && old.end>now;
    if (ahead<0 || ahead>length || Math.abs(across)>(continuing ? 1.95 : novaClearance) ||
        height<-.1 || height>2.1 || !clearPath(s,shot,{x:a.x,y:level+1,z:a.z})) return;
    // Preserve the side as a moving grip crosses the centre line. A real
    // change of aim can select a new side. No pulse restarts the flinch.
    let side=Math.sign(across) || (a.id%2 ? 1 : -1);
    if (continuing) {
      const alignment=old.lane.nz*dx-old.lane.nx*dz;
      if (Math.abs(alignment)>.8 && Math.abs(across)<.36) side=Math.sign(alignment);
      old.x=x;
      old.z=z;
      old.lane.nx=-dz*side;
      old.lane.nz=dx*side;
      old.end=now+.52;
      old.ready=now+.78;
      return;
    }
    a.lightStep={x,z,radius:novaClearance+.22+.1*Math.sin(a.phase),ring:false,
      start:now+.021+.005*a.phase,end:now+.52,ready:now+.78,
      lane:{round,nx:-dz*side,nz:dx*side}};
  }
  if (crowd.tick) nearby(crowd,centre,length*.5+2,sidestep);
  else for (const a of crowd.agents) sidestep(a);
}

// The previous crowd grid still represents the positions at the start of
// this tick. Read only newly emitted lights and newly resolved contacts.
// Active floor rings also warn late arrivals just outside the visible edge.
export function readLightCues(crowd, frame, nearby) {
  const s = frame.blockers;
  if (s?.session?.mode !== 'free' || !s.duel || s.tour?.walking || s.paused || s.outcome) return;
  const d = s.duel, now = frame.time;
  // A returned canister keeps its original expiry. Only the landing
  // tick asks the active line to make room, including an older plume.
  const returned=s.session.config?.career && d.light?.phase==='cloud' && d.light.reflected &&
    d.light.age===d.light.cloudAge;
  const cloud = returned || d.light?.phase==='cloud' && d.light.age<.65 && (d.light.age===0 || crowd.tick%6===0);
  if (!cloud && !d.zones.length && !d.effects.length && !d.shots.length) return;
  function cue(source, radius, ring, officers=false) {
    // Effect IDs and actor IDs are different namespaces. In particular
    // the point supplied to the grid must have no observer ID.
    const point = {x:source.x, y:Math.max(.25,source.y), z:source.z};
    function watch(a) {
      const responder=officers && a.unit==='fnsh' && !unavailableOfficer(a) && !a.extinguishing &&
        !a.fallingBack && !a.responding && !a.rush && a.id!==s.contact?.ownerId;
      if ((a.faction !== 'marcher' && !responder) || occupied(a) ||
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
  if (cloud) cue({x:d.light.x,y:.22,z:d.light.z},mistRadius+.65,true,returned);
  for (const z of d.zones) {
    if (z.kind === 'flare' && !z.cosmetic && z.age >= 0 && z.age < z.life && z.radius > 0 &&
        (!z.age || crowd.tick % 6 === 0)) cue(z,z.radius+.85,true);
  }
  for (const e of d.effects) {
    if (!e.airburst && e.age === 0 && (e.kind === 'nova' || e.kind === 'flare')) cue(e,3.45,false);
  }
  for (const b of d.shots) {
    if (b.age!==0) continue;
    if (b.kind==='nova' && b.action?.author===-1 && !b.action.group)
      clearNovaPath(crowd,frame,nearby,b);
    else if (b.kind==='nova' || b.kind==='flare') cue(b,2.8,false);
  }
}

// Only read within the synchronous move() call. Reuse the same two
// scratch points per actor, including when sliding along a boundary.
const from = {x:0,y:0,z:0}, to = {x:0,y:0,z:0};

// Feed a temporary goal into ordinary locomotion, preserving the actor's
// place in the moving march for when the light fades.
export function lightTarget(a, time) {
  const cue = a.lightStep;
  if (!cue || cue.end <= time || occupied(a) || a.duel?.action || a.duel?.reach ||
      a.state === 'stumble' || a.state === 'recover') return;
  if (time < cue.start) return a;
  if (cue.lane) {
    const {nx,nz}=cue.lane;
    const gap=cue.radius-(a.x-cue.x)*nx-(a.z-cue.z)*nz;
    // A brisk first step eases to a stop without pulling anyone back
    // towards the flight. The regular solver still owns speed and walls.
    const step=Math.min(1.75,Math.max(0,gap)*1.78);
    to.x=a.x+nx*step;
    to.z=a.z+nz*step;
    return to;
  }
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
