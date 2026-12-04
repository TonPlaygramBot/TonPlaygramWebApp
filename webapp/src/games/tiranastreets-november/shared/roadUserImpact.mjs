import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {bikeFor} from './bikeCatalog.mjs';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const motor=id=>id==='city-scooter'||id==='street-motorcycle'||id==='motorbike';

export function roadUserKind(actor){
 const bike=bikeFor(actor);
 if(motor(bike?.id)||motor(actor.model))return 'motorcycle';
 if(bike||actor.motion==='cycle')return 'cycle';
 return 'pedestrian';
}
function hitBox(x,z,dx,dz,width,length){
 let lo=0,hi=1;
 for(const [p,d,w] of [[x,dx,width],[z,dz,length]]){
  if(Math.abs(d)<1e-8){if(Math.abs(p)>w)return null;continue;}
  const a=(-w-p)/d,b=(w-p)/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
  if(lo>hi)return null;
 }
 return lo;
}
/** Swept gameplay contact, bounded animation classes. Not a physical injury model. */
export function vehicleRoadUserImpact(car,from,target,shape,dt,at){
 if(!target||target===car||target.health<=0||target.aircraftId||target.carId||target.custody||target.kind==='dealer'||target.role==='child'||
    target.motion==='drive'||car.destroyed||(target.roadImpactCooldown??-Infinity)>at)return null;
 if(![from.x,from.z,car.x,car.z,car.heading,target.x,target.z,shape.width,shape.length,dt,at].every(Number.isFinite)||dt<=0||dt>.3)return null;
 if(Number.isFinite(target.y)&&Math.abs(target.y-groundHeight(target.x,target.z))>1.5)return null;
 const kind=roadUserKind(target),margin=kind==='pedestrian'?.28:.42;
 const sx=car.x-from.x,sz=car.z-from.z,speed=Math.hypot(sx,sz)/dt;
 if(speed<.7)return null;
 const c=Math.cos(car.heading),s=Math.sin(car.heading),x=target.x-from.x,z=target.z-from.z;
 const velX=-Math.sin(target.heading||0)*(target.speed||0),velZ=-Math.cos(target.heading||0)*(target.speed||0);
 const dx=sx-velX*dt,dz=sz-velZ*dt;
 if((x*dx+z*dz)<=0)return null;
 const closing=Math.min(speed,Math.hypot(dx,dz)/dt);
 if(closing<.65)return null;
 const px=x*c-z*s,pz=x*s+z*c,vx=dx*c-dz*s,vz=dx*s+dz*c;
 const t=hitBox(px,pz,-vx,-vz,shape.width/2+margin,shape.length/2+margin);
 if(t===null)return null;
 const strong=closing>(kind==='pedestrian'?7:5), side=Math.sign(px-vx*t)||1;
 const duration=strong?(kind==='pedestrian'?1.65:2.25):.48;
 return {kind,strong,side,t,at,duration,damage:Math.round(clamp((closing-2.8)*3.2,0,74)),
  slowdown:strong?.63:.87};
}
export function applyRoadUserContact(target,impact){
 target.roadImpact={kind:impact.kind,strong:impact.strong,side:impact.side,at:impact.at,duration:impact.duration};
 target.roadImpactCooldown=impact.at+impact.duration+.2;
}
export function roadUserImpactPose(impact,now){
 if(!impact||!Number.isFinite(now))return null;
 const t=(now-impact.at)/impact.duration;
 if(t<0||t>=1)return null;
 const eased=p=>{const x=clamp(p,0,1);return x*x*(3-2*x);};
 const fall=impact.strong?eased(t/.18)*(1-eased((t-.58)/.42)):Math.sin(t*Math.PI)*.19;
 return {fall,roll:impact.side*1.16*fall,lower:impact.strong?.68*fall:.08*fall,strong:impact.strong};
}
