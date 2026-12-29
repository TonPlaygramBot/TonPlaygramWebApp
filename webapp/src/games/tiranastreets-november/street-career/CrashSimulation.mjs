import {collisionPanelScuff} from './collisionPanelScuffs.mjs';
import {vehicleSize} from '../shared/trafficSimulation.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
const mass=c=>{const s=vehicleSize(c);return Math.max(.3,s.length*s.width/8.5);};
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const velocity=c=>Number.isFinite(c.vx)&&Number.isFinite(c.vz)?{x:c.vx,z:c.vz}:{x:-Math.sin(finite(c.heading))*finite(c.speed),z:-Math.cos(finite(c.heading))*finite(c.speed)};
/** Arcade impact response in mass-relative units. Normal closing speed determines
 * impulse; each vehicle's own change of velocity determines damage and injury. */
export function crashResponse(a,b,normal){
  const length=Math.hypot(normal?.x,normal?.z);if(!Number.isFinite(length)||length<1e-6)return null;
  const nx=normal.x/length,nz=normal.z/length,av=velocity(a),bv=b&&!b.destroyed?velocity(b):{x:0,z:0};
  const closing=-((av.x-bv.x)*nx+(av.z-bv.z)*nz);if(closing<=.01)return null;
  const ma=mass(a),mb=b&&!b.destroyed?mass(b):Infinity;
  if(!Number.isFinite(ma)||ma<=0||mb!==Infinity&&(!Number.isFinite(mb)||mb<=0))return null;
  const restitution=b?.destroyed?.02:b?.08:normal.kind==='bank'?0:.04;
  const impulse=closing*(1+restitution)/(1/ma+1/mb);
  const yields=!b&&Number.isFinite(normal.breakawayLoss);
  const deltaA=yields?Math.min(closing,Math.max(0,normal.breakawayLoss)):impulse/ma,deltaB=Number.isFinite(mb)?impulse/mb:0;
  // Speed is m/s. Parking bumps and glancing scrapes stay cosmetic; mechanical
  // failure requires a severe change in velocity, not the closing speed alone.
  const damage=delta=>Math.min(150,Math.max(0,delta-5.5)**2*.2);
  // A yielding support transfers little overall momentum, but can crease
  // a panel. Only the vehicle's actual delta-v can injure its occupants.
  const panelLoad=yields?Math.sqrt(deltaA*(2*closing-deltaA)):deltaA;
  return {closing,deltaA,deltaB,panelLoad,damageA:damage(panelLoad),damageB:damage(deltaB),
    a:{x:av.x+deltaA*nx,z:av.z+deltaA*nz},b:{x:bv.x-deltaB*nx,z:bv.z-deltaB*nz}};
}
// Project the face (or corner for an oblique hit) facing the other car
// onto the tangent of the separating axis. The solver has already pushed
// the moving body out by its overlap, leaving a 1 cm clearance.
function support(car,nx,nz,side){
  const {width,length}=vehicleSize(car);
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  const right=nx*c-nz*s,back=nx*s+nz*c;
  const plane=nx*car.x+nz*car.z+side*(Math.abs(right)*width+Math.abs(back)*length)/2;
  let tangent=-nz*car.x+nx*car.z,half=0;
  if(Math.abs(right)<1e-6)half=width/2;
  else tangent-=side*Math.sign(right)*back*width/2;
  if(Math.abs(back)<1e-6)half=length/2;
  else tangent+=side*Math.sign(back)*right*length/2;
  return {plane,min:tangent-half,max:tangent+half};
}

function pairContact(a,b,normal){
  const length=Math.hypot(normal.x,normal.z),nx=normal.x/length,nz=normal.z/length;
  const first=support(a,nx,nz,-1),second=support(b,nx,nz,1);
  const plane=(first.plane+second.plane)/2;
  const tangent=(Math.max(first.min,second.min)+Math.min(first.max,second.max))/2;
  return {x:nx*plane-nz*tangent,z:nz*plane+nx*tangent};
}

// Local presentation only. Never serialize these impulses with a vehicle
// or replay them on a new vehicle with the same id.
const impulses=new WeakMap();
export function bodyImpulse(car){return impulses.get(car);}
function rememberImpulse(car,normal,delta,at){
  const previous=impulses.get(car);
  // Don't restart the animation for a weaker graze in the same contact.
  if(previous&&at>=previous.at&&at-previous.at<.12&&previous.delta>=delta)return;
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  const length=Math.hypot(normal.x,normal.z);
  impulses.set(car,{at,delta,right:(normal.x*c-normal.z*s)/length,back:(normal.x*s+normal.z*c)/length});
}

export class CrashSimulation{
  constructor(sim){this.sim=sim;this.contacts=new Map();}
  impact(a,b,normal){
    const response=crashResponse(a,b,normal);if(!response)return;
    const now=this.sim.state.elapsed;
    for(const [car,v] of [[a,response.a],[b,response.b]])if(car&&!car.destroyed){
      car.vx=v.x;car.vz=v.z;car.speed=-Math.sin(finite(car.heading))*v.x-Math.cos(finite(car.heading))*v.z;
      // Let AI cars receive the same impulse before gradually resuming their lane.
      car.impactUntil=now+Math.min(.65,response.closing*.025);
    }
    if(response.closing<3||!Number.isFinite(now))return;
    const key=b?JSON.stringify(['vehicles',...[a.id,b.id].sort()]):JSON.stringify(['fixed',a.id,normal.id??normal.kind??'wall']);
    for(const [id,contact]of this.contacts)if(contact.until<=now)this.contacts.delete(id);
    let contact=this.contacts.get(key);
    if(!contact){
      contact={until:now+.45,visual:0,peaks:new Map()};
      this.contacts.set(key,contact);
    }
    // A brush must not swallow a stronger hit in the same solver window.
    // Only the increase above the highest response for each vehicle is counted.
    // Use stable vehicle keys because the next contact may report the pair reversed.
    const occupants=[a,b].map(car=>car?this.sim.state.players[car.driver]:null);
    for(const [car,delta,damage,occupant]of [[a,response.deltaA,response.damageA,occupants[0]],[b,response.deltaB,response.damageB,occupants[1]]])if(car&&!car.destroyed){
      const before=contact.peaks.get(car.id)||{damage:0,injury:0};
      const injury=occupant?Math.min(60,Math.max(0,(delta-10)*2)):0;
      const extra=Math.max(0,damage-before.damage),extraInjury=Math.max(0,injury-before.injury);
      contact.peaks.set(car.id,{damage:Math.max(damage,before.damage),injury:Math.max(injury,before.injury)});
      car.crashUntil=now+Math.min(.6,delta*.035);
      if(extra>0)this.sim.combat.damageVehicle(car,extra,this.sim.player,'collision');
      if(extraInjury>0)this.sim.damage(occupant,extraInjury,this.sim.player);
    }
    if(!contact.visual||response.closing>=contact.visual+3){
      contact.visual=response.closing;
      const solo=this.sim.state.mode==='solo';
      const contactPoint=normal.point??(solo&&b?pairContact(a,b,normal):null);
      const x=finite(contactPoint?.x,a.x),z=finite(contactPoint?.z,a.z);
      const floor=groundHeight(a.x,a.z);
      const point={x,y:(solo?groundHeight(x,z):floor)+.65,z};
      if(solo)rememberImpulse(a,normal,response.deltaA,now);
      const severity=normal.breakawayLoss!==undefined?response.panelLoad:response.closing;
      const panelScuffs=[
        collisionPanelScuff(a,vehicleSize(a),normal,contactPoint||b,response.panelLoad,floor),
        b&&!b.destroyed?collisionPanelScuff(b,vehicleSize(b),{x:-normal.x,z:-normal.z},contactPoint||a,response.deltaB,groundHeight(b.x,b.z)):null
      ].filter(Boolean);
      if(solo)for(const cue of panelScuffs){
        const force=cue.objectId===a.id?response.panelLoad:response.deltaB;
        if(force>6)cue.dent=Math.min(.19,(force-6)*.009);
      }
      this.sim.combat.emit('crash',point,{radius:Math.min(6,severity/5),severity,panelScuffs});
      this.sim.event('collision',{severity});
    }
  }
}
