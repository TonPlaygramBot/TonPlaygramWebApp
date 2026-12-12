// These are short traffic streams on the same central OSM segments used by
// the playable tour. Each tuple selects a starting node and a maximum reach.
// The trajectory itself, bends, bridge deck and widths come from the map.
import { WORLD as central } from '../shared/centralWorld.mjs';
import { districts, paths, toWorld } from './cityWalk.mjs';

const streets = [
  ['Rruga e Durrësit', -465.48, -272.93, 190, true],
  ['Rruga Mine Peza', -293.94, -193.44, 212],
  ['Rruga Dedë Gjo Luli', -86.91, -311.92, 330, true],
  ['Rruga Dëshmorët e 4 Shkurtit', -217.18, -71.01, 440],
  ['Rruga e Kavajës', -218.38, -77.82, 230],
  ['Rruga Myslym Shyri', -275.39, 236.32, 265, true],
  ['Rruga Abdi Toptani', 50.51, 38.09, 263, true],
  ['Rruga 28 Nëntori', 159.5, -42.58, 150],
  ['Rruga Xhorxh W. Bush', 326.56, -1.58, 170],
  ['Rruga Xhorxh W. Bush', 426.93, 60.38, 195],
  ['Bulevardi Dëshmorët e Kombit', 25.41, 212.62, 38],
  ['Bulevardi Dëshmorët e Kombit', 58.28, 374.19, 108],
  ['Bulevardi Dëshmorët e Kombit', 87.14, 463.89, 99],
  ["Bulevardi Zhan d'Ark", 423.75, 296.4, 395, true],
  ['Bulevardi Gjergj Fishta', 61.61, 390.03, 290],
  ['Bulevardi Bajram Curri', -235.76, 503.2, 610, true]
];

const distance = (p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
const point = ([x,z])=>({x,z});
function distance2(p,a,b) {
  const x=b.x-a.x, z=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
  return (p.x-a.x-t*x)**2+(p.z-a.z-t*z)**2;
}

const marches = districts.map((d,i)=>[toWorld(i,{x:0,z:6}),toWorld(i,{x:0,z:-75})]);
export function nearMarch(p,margin=12) {
  return marches.some(([a,b])=>distance2(p,a,b)<margin*margin);
}

function makeRoute(byStart, [name,x,z,reach,bus=false]) {
  const legs=[];
  let length=0;
  const origin=byStart.get(name+':'+x+','+z);
  // Retain the source travel direction. Where the road is single-case,
  // inset the lane to the right using the same convention as Career.
  const lane=Math.min(1.65,(origin?.w||0)*.24);
  let r=origin;
  while(r && length<reach && legs.length<64) {
    const [ax,az]=r.a, dx=r.b[0]-ax, dz=r.b[1]-az, n=Math.hypot(dx,dz);
    if (n<.01) break;
    const fx=dx/n, fz=dz/n;
    const x0=ax-fz*lane, z0=az+fx*lane;
    const a=legs.length ? legs.at(-1).b : {x:x0,z:z0};
    const len=Math.min(n,reach-length);
    const b={x:x0+fx*len,z:z0+fz*len};
    const size=distance(a,b);
    if (size>.01) {
      legs.push({a,b,start:length,end:length+size,width:r.w,bridge:r.bridge,
        heading:Math.atan2(a.x-b.x,a.z-b.z)});
      length+=size;
    }
    if (len<n) break;
    r=byStart.get(name+':'+r.b);
  }
  return {name,legs,length,bus};
}

export function streetPosition(route,at) {
  const leg=route.legs.find(e=>e.end>=at) ?? route.legs.at(-1);
  const t=Math.max(0,Math.min(1,(at-leg.start)/(leg.end-leg.start)));
  return { x:leg.a.x+(leg.b.x-leg.a.x)*t,z:leg.a.z+(leg.b.z-leg.a.z)*t,
    y:leg.bridge?.185:.102,heading:leg.heading,leg };
}

function walkerPaths(roads) {
  const vehicles=[], walks=[];
  for (const r of roads) {
    const a=point(r.a),b=point(r.b);
    const lowX=Math.min(a.x,b.x),highX=Math.max(a.x,b.x);
    const lowZ=Math.min(a.z,b.z),highZ=Math.max(a.z,b.z);
    if (highX< -680 || lowX>540 || highZ< -445 || lowZ>700) continue;
    if (!r.walk) {
      vehicles.push({a,b,radius:r.w/2+.34,lowX,highX,lowZ,highZ});
      continue;
    }
    const length=distance(a,b);
    if (length<11 || !paths.some(e=>distance2(a,e.a,e.b)<105**2 || distance2(b,e.a,e.b)<105**2)) continue;
    walks.push({a,b,length,y:r.bridge?.18:.092,lowX,lowZ,highX,highZ});
  }
  const output=[];
  for (const walk of walks) {
    const {a,b,length,y}=walk;
    // Only use the safe interior of explicit pedestrian segments. Split
    // at crossings and assembly lanes, including a crossing in mid-path.
    const nearby=vehicles.filter(r=>walk.lowX<=r.highX+r.radius && walk.highX>=r.lowX-r.radius &&
      walk.lowZ<=r.highZ+r.radius && walk.highZ>=r.lowZ-r.radius);
    const dx=(b.x-a.x)/length, dz=(b.z-a.z)/length;
    let start=-1;
    for (let d=1;d<=length;d++) {
      const p={x:a.x+d*dx,z:a.z+d*dz};
      const end=d>=length-1 || nearMarch(p) || nearby.some(r=>distance2(p,r.a,r.b)<r.radius**2);
      if (!end && start<0) start=d;
      if (!end || start<0) continue;
      if (d-start>=10) output.push({x:a.x+start*dx,z:a.z+start*dz,dx,dz,y,length:d-1-start});
      start=-1;
    }
  }
  return output;
}

let cached;
export function ambientRoutes() {
  if (!cached) {
    const byStart=new Map();
    for (const r of central.roads) {
      if (!r.walk && r.name && r.w>=5.5) byStart.set(r.name+':'+r.a,r);
    }
    const lanes=streets.map(spec=>makeRoute(byStart,spec)).filter(r=>r.length>32);
    cached={lanes,walks:walkerPaths(central.roads)};
  }
  return cached;
}
