import {appearanceHash} from '../shared/civilianAppearance.mjs';
import {npcWeaponPose} from '../shared/npcWeaponPose.mjs';
import {driverEye} from '../shared/driverView.mjs';
import {rememberPedestrianThreat} from '../shared/pedestrianBehavior.mjs';
import {quietStreet} from './neighbourhoodWatch.mjs';
import {exitPoint, releaseTrafficCar} from './vehicleCore.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const handgun='glockSidearmAttack';

// The driver of an ordinary traffic car is a seat, not an extra walking NPC.
// Service crews, buses and two-wheelers have their own transfer rules.
function occupied(car) {
  return (car.npcDriver || car.driver==='npc') && (!car.driver || car.driver==='npc') &&
    !car.destroyed && !car.burning && !car.service && !car.forceVehicle && !car.bikeType &&
    ['sedan','sedan-sports','taxi','city-car'].includes(car.model);
}

// Continue just the first car contact into its own cabin. A body-panel hit
// or a shot passing through the empty passenger seat cannot injure the driver.
function seatDamage(car,point,muzzle,damage) {
  const eye=driverEye(car);
  if(point.y<eye.y-.34 || point.y>eye.y+.18)return 0;
  const dx=point.x-muzzle.x,dy=point.y-muzzle.y,dz=point.z-muzzle.z;
  const length2=dx*dx+dy*dy+dz*dz;
  if(!(length2>1e-8))return 0;
  const x=eye.x-point.x,z=eye.z-point.z;
  for(const [drop,radius,multiplier] of [[0,.16,1.65],[.29,.23,1]]){
    const y=eye.y-drop-point.y,t=(dx*x+dy*y+dz*z)/length2;
    if(t>=0 && Math.hypot(x-t*dx,y-t*dy,z-t*dz)<=radius)return damage*multiplier;
  }
  return 0;
}

function fleePath(sim,car,landing){
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  const side=(landing.x-car.x)*c-(landing.z-car.z)*s<0?-1:1;
  const from={...landing,y:landing.y+.6};
  // Start on the door side. Let the normal pedestrian solver handle moving
  // traffic, crowd avoidance and further junctions after this short escape.
  for(const [out,along] of [[4,2],[4,-2],[1,5],[1,-5],[1,0]]){
    const to={x:landing.x+side*c*out+s*along,z:landing.z-side*s*out+c*along};
    if(sim.world.clear(from,{...to,y:from.y}) && sim.world.clearance({...to,y:landing.y},1.8,.4))
      return [landing,to];
  }
  return [landing,landing];
}

export class DriverEncounters {
  constructor(sim){
    this.sim=sim;
    this.drivers=new Set();
    this.nextCleanup=0;
  }
  hit(car,point,muzzle,damage){
    if(!muzzle||!occupied(car)||!(damage>0)||!Number.isFinite(damage))return;
    const amount=seatDamage(car,point,muzzle,damage);
    if(!amount)return;
    car.driverHealth=Math.max(0,(car.driverHealth??100)-amount);
    if(!car.driverHealth)releaseTrafficCar(this.sim.state,car);
  }
  // The player has reached the door. Validate the driver's landing before
  // moving the car out of traffic, even if the theft is later interrupted.
  displace(car,door){
    if(!occupied(car))return null;
    const {state,player,world}=this.sim;
    const landing=exitPoint(state,car,world,p=>distance(p,door)>.72 && distance(p,player)>.72 &&
      !state.npcs.some(n=>n.motion!=='drive'&&distance(n,p)<.8));
    if(!landing || !releaseTrafficCar(state,car))return false;
    const now=state.elapsed,roll=appearanceHash(car.id+'|'+(state.trafficSeed??0))%10;
    const armed=roll===0 && quietStreet(state,player) && quietStreet(state,landing);
    const challenge=armed?'armed':roll>0 && roll<=3?'punch':null;
    // The checked landing is 90 cm past the sill. The actor starts outside
    // the door and steps onto the target while collision stays authoritative.
    const c=Math.cos(car.heading),s=Math.sin(car.heading);
    const shift=((landing.x-car.x)*c-(landing.z-car.z)*s<0?1:-1)*.46;
    const n={exitStep:{x:c*shift,z:-s*shift,at:now},id:'driver-on-foot-'+car.id,kind:'civilian',role:'driver',motion:'walk',
      x:landing.x,z:landing.z,speed:0,heading:car.heading,health:car.driverHealth??100,
      anim:'idle',weapon:armed?handgun:null,downUntil:0,panicUntil:0,
      path:fleePath(this.sim,car,landing),pathIndex:1,driverChallenge:challenge,
      defenseStartedAt:now,nextCounterAt:now+(armed ? .48 : .3)};
    rememberPedestrianThreat(n,player,now,10);
    state.npcs.push(n);
    this.drivers.add(n);
    return true;
  }
  canFire(n,p){
    return n.driverChallenge==='armed' && n.weapon===handgun && this.drivers.has(n) &&
      quietStreet(this.sim.state,n) && quietStreet(this.sim.state,p);
  }
  respond(n){
    const {state,player:p}=this.sim,now=state.elapsed;
    const armed=this.canFire(n,p);
    const eligible=armed || (n.driverChallenge==='punch' && (!p.weapon || p.weapon==='punch'));
    if(!eligible || p.health<=0 || p.carId || p.aircraftId || p.arrest || p.failed || p.finished ||
        now<n.hitUntil || n.health<40 || now-n.defenseStartedAt>1.8 ||
        distance(n,p)>(armed?12:2.2) || !this.sim.hooks.life.clear(n,p,this.sim.cars())){
      n.driverChallenge=null;n.weapon=null;
      return false;
    }
    n.speed=0;n.anim=armed?'aim':'fight';n.behavior='defend';
    n.heading=Math.atan2(n.x-p.x,n.z-p.z);
    // At a door the off-centre muzzle is a significant part of the gap.
    // Turn the torso to align it rather than relaxing fireNPC's aim check.
    if(armed)n.heading-=Math.asin(npcWeaponPose(n).muzzle.x/Math.max(.5,distance(n,p)));
    // Leave time to retract the hand or show the sidearm's recoil after
    // the one contact. No second hit, even when running at a low frame rate.
    if(n.counterEndsAt!==undefined){
      if(now<n.counterEndsAt)return true;
      n.driverChallenge=null;n.weapon=null;
      return false;
    }
    if(now>=n.nextCounterAt){
      if(armed)this.sim.fireNPC(n,p);
      else {n.punchedAt=now;this.sim.damage(p,6,n);}
      n.counterEndsAt=now+(armed ? .16 : .23);
    }
    return true;
  }
  cleanup(){
    const {state,player}=this.sim;
    if(!this.drivers.size || state.elapsed<this.nextCleanup)return;
    this.nextCleanup=state.elapsed+1;
    for(const n of this.drivers){
      if(state.elapsed-n.defenseStartedAt<15 || distance(n,player)<100)continue;
      const i=state.npcs.indexOf(n);
      if(i>=0)state.npcs.splice(i,1);
      this.drivers.delete(n);
    }
  }
}
