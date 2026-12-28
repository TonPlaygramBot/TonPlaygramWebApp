import { cameraBlocked } from './arcadePhysics.mjs';
import { routeToVan } from './custody.mjs';

// Local street metres. The ambulance reverses into the stop, loads through
// the rear and leaves along its approach instead of turning into the crowd.
const arrival = 1.65, lift = 2.55, aboard = 4.8, finish = 6.6;
const stopOffset = 5.25, deck = 1.5;
const ease = (x, a, b) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function createAmbulance() {
  return {
    phase:'idle', patient:-1, loaded:false, age:0, x:0, z:0, yaw:0,
    walkIn:false, treatment:0, stalled:0, path:/** @type {{x:number,z:number}[]} */([]),
    start:0, stop:0, door:0, direction:1, patientX:0, patientZ:0,
    cot:{x:0,y:0,z:0,yaw:0,carrying:false,fold:0}
  };
}

// Field teams retain their queue and decide when first aid is finished.
// Capture the hand-off once. Later calls must not move this patient's bed.
export function dispatchAmbulance(a, id, point, walkIn=false) {
  if (a.phase!=='idle' || !Number.isInteger(id) || id < -1 ||
      !Number.isFinite(point?.x) || !Number.isFinite(point.z)) return false;
  Object.assign(a,createAmbulance(),{phase:'arrive', walkIn, patient:id, patientX:point.x, patientZ:point.z});
  return true;
}

function onRoute(p,x,lo,hi) {
  return !p.hidden && p.visible!==false && Math.abs(p.x-x)<1.45 && p.z>=lo && p.z<=hi;
}

// Prefer the entrance side, but use the opposite end if the entrance is
// occupied. Reserve room for the original shuttle and both moving karts.
// The same solid sweep used by the camera includes the Toptani rails,
// both FNSH vans, the press van, street props, walls and the tankers.
function chooseStop(s,a) {
  let best=Infinity;
  const field=s.session.field;
  // A walking patient meets the existing crew behind the last visible
  // marchers. Keep a clear approach from the entrance (+Z), even at Toptani.
  if (a.walkIn) {
    for (const p of s.session.crowd.agents) {
      if (p.side===1 && !p.hidden && p.visible!==false && !p.held && !p.boarding)
        a.patientZ=Math.max(a.patientZ,p.z+.9);
    }
  }
  for (const dir of [1,-1]) {
    if (a.walkIn && dir<0) continue;
    const stop=a.patientZ+dir*stopOffset;
    const distance=Math.min(10,a.walkIn ? 15-stop : dir>0 ? 9-stop : stop+71);
    if (distance<3) continue;
    const start=stop+dir*distance, rear=stop-dir*2.9, nose=start+dir*2.5;
    const lo=Math.min(rear,nose), hi=Math.max(rear,nose);
    for (const x of [0,-1.55,1.55,-3.6,3.6]) {
      const gap=Math.abs(a.patientX-x);
      let cost=gap+(dir===1 ? 0 : 2.5);
      if (cost>=best) continue;
      const approach={x,y:1.2,z:rear};
      if (cameraBlocked(s,approach,{x,y:1.2,z:nose},1.05) ||
          cameraBlocked(s,{x:a.patientX,z:a.patientZ},{x,z:a.patientZ},.31)) continue;
      if (field.supportKarts?.some(k=>Math.abs(k.x-.33-x)<2.15 && k.z>=lo-1.3 && k.z<=hi+1.3)) continue;
      if (a.patient!==-1 && onRoute(s.player,x,lo-.48,hi+.48)) continue;
      for (const p of s.session.crowd.agents) {
        if (onRoute(p,x,lo-.45,hi+.45)) cost+=p.held || p.boarding || p.paired || p.injury ? 8 : .58;
      }
      if (cost>=best) continue;
      best=cost;
      a.x=x;
      a.direction=dir;
      a.yaw=a.cot.yaw=dir===1 ? Math.PI : 0;
      a.start=a.z=start;
      a.stop=stop;
    }
  }
  if (a.walkIn && Number.isFinite(best)) {
    a.path=routeToVan(s,s.player,{x:a.x,z:a.stop-4.05});
    if (!a.path.length) return false;
  }
  return Number.isFinite(best);
}

// Move free walkers out of the reversing path. Never break a reserved
// rescue, escort or fall, or take control away from an uninvolved player.
function yieldLane(s,a,dt) {
  for (const p of s.session.crowd.agents) {
    if (p.id===a.patient || p.held || p.paired || p.boarding || p.evac || p.receiving ||
        p.aiding || p.duel?.fall || p.injury || !onRoute(p,a.x,a.z-5.4,a.z+5.4)) continue;
    const side=Math.sign(p.x-a.x) || (p.id%2 ? 1 : -1);
    const x=p.x+side*Math.min(3.5*dt,1.45-Math.abs(p.x-a.x));
    if (!cameraBlocked(s,p,{x,z:p.z},.34)) p.x=x;
  }
}

// Mattress centre, with the head toward local -Z. The carriage folds
// before it meets the deck. Hold the actor in the open doorway until
// both rear leaves have closed, then release ownership exactly once.
function collect(a,t) {
  const c=a.cot;
  const extend=ease(t,1.88,2.37)*(1-ease(t,3.48,4.36));
  const reach=ease(t,2.18,lift)*(1-ease(t,2.84,3.55));
  c.x=a.x+(a.patientX-a.x)*reach;
  c.z=a.stop-a.direction*(deck+(stopOffset-deck)*extend);
  c.fold=1-ease(extend,.68,.96);
  c.y=.72+.12*c.fold-.47*ease(t,2.25,lift)*(1-ease(t,lift,2.91));
  c.carrying=t>=lift && t<aboard;
  a.door=ease(t,arrival,2.04)*(1-ease(t,4.36,aboard));
}

// Track the player's actual progress; the host Career motor can veto
// a requested step at a fence. Never warp through it or lock controls.
function meetCrew(s,a,dt) {
  const p=s.session.field.player, b=s.player;
  a.z=a.start+(a.stop-a.start)*ease(a.age,0,arrival);
  a.door=ease(a.age,arrival,arrival+.38);
  yieldLane(s,a,dt);
  const next=a.path[0];
  if (next) {
    const dx=next.x-b.x,dz=next.z-b.z,d=Math.hypot(dx,dz);
    if (d<.09) a.path.shift();
    else {
      const moved=Math.hypot(b.x-a.patientX,b.z-a.patientZ);
      a.stalled=moved<dt*.35 ? a.stalled+dt : 0;
      a.patientX=b.x; a.patientZ=b.z;
      const scale=Math.min(3.5, d/dt)/d;
      b.vx=dx*scale; b.vz=dz*scale;
      const q={x:b.x+b.vx*dt,z:b.z+b.vz*dt};
      if (!cameraBlocked(s,b,q,.25)) Object.assign(b,q);
      if (a.stalled<1.5 && a.age<35) return;
      a.phase='idle';
      return 'complete';
    }
  }
  b.vx=b.vz=0;
  if (a.path.length || a.age<arrival+.38) return;
  a.phase='treatment';
  p.rescue='treatment';
  a.treatment+=dt;
  a.door=1-ease(a.treatment,2,2.45);
  a.z=a.stop+(a.start-a.stop)*ease(a.treatment,2.45,3.8);
  if (a.treatment>=3.8) {
    a.phase='idle';
    return 'complete';
  }
}

/** @returns {'boarded'|'complete'|undefined} */
export function stepAmbulance(s,a,dt) {
  if (a.phase==='idle' || s.paused || s.outcome || s.tour?.walking || !(dt>0) || !Number.isFinite(dt)) return;
  if (a.age===0 && !chooseStop(s,a)) {
    // No safe path. Allow on-site recovery instead of crossing a wall.
    a.phase='idle';
    return 'complete';
  }
  a.age+=dt;
  if (a.walkIn) return meetCrew(s,a,dt);
  const t=a.age+1e-8;
  if (t<arrival) {
    a.z=a.start+(a.stop-a.start)*ease(t,0,arrival);
  } else if (t<aboard) {
    a.z=a.stop;
    a.phase='collect';
    collect(a,t);
  } else {
    a.phase='depart';
    a.door=0;
    a.cot.carrying=false;
    a.z=a.stop+(a.start-a.stop)*ease(t,aboard,finish);
    if (!a.loaded) {
      a.loaded=true;
      return 'boarded';
    }
    if (t>=finish) {
      a.phase='idle';
      return 'complete';
    }
  }
  yieldLane(s,a,dt);
}
