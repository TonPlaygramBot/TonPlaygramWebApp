import {direction3} from './direction3.mjs';
import {vehicleSize} from '../shared/trafficSimulation.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';

const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>t*t*(3-2*t);
const radius=.34;
const climbable=new Set(['stone','masonry','concrete','metal-rail','wood-rail','wire-mesh']);

// Use the same path for planning and the motor, including the vertical parts
// under an awning. Move the capsule across only after its feet clear the lip.
export function vaultSample(plan,phase) {
  const {from,landing,crest,climb}=plan;
  const rise=climb ? .34 : .2;
  const drop=climb ? .26 : .2;
  const along=smooth(clamp((phase-rise)/(1-rise-drop)));
  const y=phase<rise ? from.y+(crest-from.y)*smooth(clamp(phase/rise))
    : crest+(landing.y-crest)*smooth(clamp((phase-1+drop)/drop));
  return {x:from.x+(landing.x-from.x)*along,z:from.z+(landing.z-from.z)*along,y};
}

// Moving vehicles are kept out of the entire crossing at take-off. Repeat
// the short check at touchdown in case a car arrived during the animation.
export function occupiedLanding(q,cars) {
  for(const car of cars) {
    const x=q.x-car.x,z=q.z-car.z;
    if(Math.abs(x)>12 || Math.abs(z)>12)continue;
    const {width,length}=vehicleSize(car);
    const c=Math.cos(car.heading||0),s=Math.sin(car.heading||0);
    if(Math.abs(x*c-z*s)>width/2+radius || Math.abs(x*s+z*c)>length/2+radius)continue;
    const ground=groundHeight(car.x,car.z);
    if(q.y<ground+(car.model==='tirana-bus'?3.5:1.5) && q.y+1.78>ground)return true;
  }
  return false;
}

export function planVault(world,p,yaw,height,cars) {
  const d=direction3(yaw,0);
  const hit=world.cast({x:p.x,y:p.y+.36,z:p.z},d,1.15);
  if(hit.kind!=='wall'||hit.distance<radius-.005)return null;
  const wall=world.nearby(hit.point.x,hit.point.z).find(b=>String(b.id)===hit.objectId);
  if(!wall || wall.fixture)return null;
  const high=wall.h-p.y>.95;
  const mapped=hit.objectId.startsWith('yard-wall:');
  if(mapped && !climbable.has(wall.style))return null;
  if(high && (!mapped || wall.h-p.y>1.65 || height<1.6))return null;
  // Do not climb a corner on a nearly parallel approach.
  if(mapped && (!hit.normal || Math.abs(d.x*hit.normal.x+d.z*hit.normal.z)<.68))return null;
  const from={x:p.x,y:p.y,z:p.z};
  const landing={x:p.x+1.85*d.x,z:p.z+1.85*d.z};
  landing.y=world.surface(landing.x,landing.z,p.y+.85);
  if(Math.abs(landing.y-p.y)>.85 || !world.clearance(landing,height))return null;
  const crest=Math.max(p.y+1.1,wall.h+.09,landing.y+.12);
  const plan={from,landing,crest,climb:high,lip:hit.point,top:wall.h,duration:high ? .74+.18*(wall.h-p.y-.95) : .5};
  for(let i=1;i<32;i++) {
    if(!world.clearance(vaultSample(plan,i/32),height))return null;
  }
  if(cars) {
    const vehicles=typeof cars==='function'?cars():cars;
    for(let i=0;i<=6;i++) {
      const q={x:p.x+d.x*1.85*i/6,y:Math.min(p.y,landing.y),z:p.z+d.z*1.85*i/6};
      if(occupiedLanding(q,vehicles))return null;
    }
  }
  return plan;
}
