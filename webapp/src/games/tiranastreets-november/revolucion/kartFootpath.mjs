import { KART_LENGTH, KART_WIDTH } from '../../kartroyale/racingDimensions.mjs';
import { districts, toLocal } from './cityWalk.mjs';

// Include shoulder room. Work in the kart's axes even if its driver
// came from another district.
const width=KART_WIDTH/2+.36, end=KART_LENGTH/2+.36;
function localKart(index,k,speed,turn=0) {
  const {x,y,z}=toLocal(index,k);
  if (Math.abs(y)>.38 || Math.abs(x)>26 || z>21 || z< -88) return;
  const yaw=k.yaw-districts[index].yaw;
  return {x,z,c:Math.cos(yaw),s:Math.sin(yaw),speed,turn};
}

// A distant gathering can move before its karts enter the render pool.
// Rebuild the parked list only on pickup and drop-off.
export function districtKarts(ride,index) {
  if (!ride) return;
  let list=ride.bays[index];
  if (!list) {
    list=ride.bays[index]=[];
    for (const k of ride.parked) {
      if (k.id===ride.active) continue;
      const bay=localKart(index,k,0);
      if (bay && Math.abs(bay.x)<13 && bay.z<7 && bay.z> -74) list.push(bay);
    }
  }
  if (ride.active<0) return list;
  const moving=localKart(index,ride.parked[ride.active],ride.speed,ride.yawRate);
  return moving ? [...list,moving] : list;
}

// Keep the tangential step when crowd pressure nudges someone inward.
function clearBody(a,nx,nz,depth) {
  a.x+=nx*depth;
  a.z+=nz*depth;
  const inward=Math.min(0,a.vx*nx+a.vz*nz);
  a.vx-=nx*inward;
  a.vz-=nz*inward;
}

export function clearKarts(a,karts,dt) {
  for (const k of karts) {
    const dx=a.x-k.x,dz=a.z-k.z;
    let c=k.c,s=k.s;
    let x=dx*c-dz*s, z=dx*s+dz*c;
    // The chord of a short turn points halfway through the angle.
    // Choose a shoulder against that path before a turning kart reaches
    // the row, then use its current axes as the bumper draws alongside.
    if (k.turn && Math.abs(k.speed)>.1 && -z*k.speed>0 && Math.abs(z)<18) {
      const turn=k.turn*Math.min(.26,Math.abs(z/k.speed)*.5);
      const cos=Math.cos(turn),sin=Math.sin(turn);
      c=k.c*cos-k.s*sin;
      s=k.s*cos+k.c*sin;
      x=dx*c-dz*s;
      z=dx*s+dz*c;
    }
    const side=width-Math.abs(x), bumper=end-Math.abs(z);
    const sign=Math.sign(x) || (a.id%2 ? 1 : -1);
    const forward=-Math.sign(k.speed);
    if (Math.abs(k.speed)>.1 && z*forward>=-end) {
      // Open a corridor from the leading bumper. Reserve one full
      // district sample for the driver's travel between crowd updates.
      const speed=Math.abs(k.speed);
      const lead=Math.max(0,Math.abs(z)-end-speed*dt)/(1.8+speed*.72);
      const gap=(width+.31)*(1-lead*lead)-Math.abs(x);
      if (gap<=0) continue;
      // A late turn can bring the kart inside a normal stride. Allow
      // one quicker step when there is little time left to clear it.
      const urgent=side>0 && speed>4 && Math.abs(z)<end+.35*speed;
      const shift=Math.min(dt*(urgent ? 4.5 : 3.2),gap);
      const nx=sign*c,nz=-sign*s;
      clearBody(a,nx,nz,shift);
      a.vx+=nx*shift*5;
      a.vz+=nz*shift*5;
      // On pull-away a pedestrian can already be standing right beside
      // the bumper. Take a short step back while moving to the side.
      const space=end+speed*dt+.02-z*forward;
      if (shift<side && z*forward>0 && space>0) {
        clearBody(a,forward*s,forward*c,Math.min(space,dt*2));
      }
    } else if (side>0 && bumper>0) {
      if (side<bumper) clearBody(a,sign*k.c,-sign*k.s,side);
      else clearBody(a,Math.sign(z)*k.s,Math.sign(z)*k.c,bumper);
    }
  }
}

// The last row can straddle the starting bay. Correct the first pose
// before any animation or collision grid sees it. Retain the seeded slot.
export function placeByKarts(crowd,karts) {
  for (const a of crowd.agents) {
    if (a.side<0) continue;
    const {x,z}=a;
    clearKarts(a,karts,0);
    if (x===a.x && z===a.z) continue;
    // A neighbour may already occupy the closest side. Try the next
    // space back in this column before resolving the other walkers.
    for (let row=z+.85; row<=2.8; row+=.85) {
      if (!crowd.agents.some(b=>b!==a && (a.x-b.x)**2+(a.z-b.z)**2<.78**2)) break;
      a.x=x;
      a.z=row;
      clearKarts(a,karts,0);
    }
    a.gait.x=a.x;
    a.gait.z=a.z;
  }
}

// In face coordinates u is the distance normal to the edge, v runs along
// it. If the intended route crosses this edge, aim for its clear corner.
// Formation slots can briefly sway across a corner. Keep the walker's
// approach and let clearBody slide that step along the near edge. Only
// take a detour if the destination is on the far side of the centre.
function corner(u,v,du,dv,extent,half) {
  const sign=Math.sign(u);
  if (Math.abs(u)<extent-1e-6 || sign*(u+du)>=0) return;
  const hit=v+dv*(sign*extent-u)/du;
  if (Math.abs(hit)>=half) return;
  if (Math.abs(u+du)<=extent && Math.abs(v+dv)<=half) return;
  const direction=Math.sign(Math.abs(v+dv)>half ? v+dv : hit) || 1;
  return {u:sign*(extent+.12),v:direction*(half+.28)};
}

export function aroundParkedKart(a,karts,dx,dz) {
  for (const k of karts) {
    if (Math.abs(k.speed)>.1 || (a.x-k.x)**2+(a.z-k.z)**2>4.5**2) continue;
    const x=(a.x-k.x)*k.c-(a.z-k.z)*k.s, z=(a.x-k.x)*k.s+(a.z-k.z)*k.c;
    const vx=dx*k.c-dz*k.s, vz=dx*k.s+dz*k.c;
    const side=corner(x,z,vx,vz,width,end);
    const bumper=side ? null : corner(z,x,vz,vx,end,width);
    if (!side && !bumper) continue;
    const tx=(side ? side.u : bumper.v)-x, tz=(side ? side.v : bumper.u)-z;
    return {x:k.c*tx+k.s*tz,z:k.c*tz-k.s*tx};
  }
}
