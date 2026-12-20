import {RACE_ITEM_RULES} from './raceItems.mjs';
import type { Racer } from './simulation.mjs';

type Spring = { position:number; velocity:number };
type WheelCentre = Readonly<{ x:number; z:number }>;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const number=(value:number|undefined,fallback=0)=>Number.isFinite(value)?value!:fallback;
const smoothStep=(progress:number)=>{
  const t=clamp(progress,0,1);
  return t*t*(3-2*t);
};

// Item impacts keep driving physics active. Read the same authoritative
// timer for the visible chassis, wheel contacts and particle emitters.
export function rocketRollAge(r:Racer){
  return RACE_ITEM_RULES.hitImmunity-number(r.itemHitImmunity);
}
export function rollingKart(r:Racer){
  const age=rocketRollAge(r);
  return number(r.rollTime)>0 || (age>=0 && age<RACE_ITEM_RULES.tumbleDuration);
}
/** Signed contact-patch roll. Drives only the rendered axle, not grip or physics. */
export function kartWheelRate(r:Racer,index:number,steer:number,radius:number,centre?:WheelCentre){
  const speed=clamp(number(r.speed),-80,80);
  const yaw=number(r.yaw), movement=number(r.velocityYaw,yaw), angle=movement-yaw;
  const front=index<2;
  // The fitted model's +X is left, +Z is forward. Use each contact's own
  // offset for the local velocity of the rotating chassis.
  const x=centre?.x ?? (index%2===0?1:-1)*clamp(number(r.bodyWidth,1.48)*.43,.38,.82);
  const z=centre?.z ?? (front?1:-1)*clamp(number(r.bodyLength,2)*.29,.42,.82);
  const yawRate=clamp(number(r.yawRate),-5,5);
  const forward=speed*Math.cos(angle)-x*yawRate;
  const lateral=speed*Math.sin(angle)+z*yawRate;
  const rolling=front?forward*Math.cos(steer)+lateral*Math.sin(steer):forward;
  const brake=Boolean(r.braking)?clamp((-number(r.acceleration)-4)/22,0,.75):0;
  const throttle=clamp(number(r.throttle),0,1);
  const slip=(!front&&!r.braking&&r.drifting&&speed>3)?1+.22*throttle:1;
  return rolling*(1-brake*(front?.48:1))*slip/Math.max(.1,number(radius,.28));
}
/** The race reports one impulse followed by a decaying value. Use the same
 * one-shot compression/rebound curve on the sprung chassis and chase rig,
 * even when the decaying samples arrive from a low-rate network host. */
export class LandingResponse {
  private age=1;
  private strength=0;
  private previous=0;
  reset(contact=0) {
    this.age=1;
    this.previous=clamp(number(contact),0,1);
  }
  sample(r:Racer,dt:number,reduced:boolean) {
    const contact=clamp(number(r.landingImpact),0,1);
    if (reduced || r.airborne) this.reset(contact);
    else if (dt>0) {
      if(contact>this.previous+.08){
        this.age=0;
        this.strength=contact;
      }
      this.previous=contact;
      this.age+=dt;
    }
    return this.age<.55 ? this.strength*Math.sin(this.age*22)*Math.exp(-this.age*8) : 0;
  }
}

/** Smooth the shared contact-patch suspension for rendering. Race physics never
 * depends on render FPS; old snapshots retain the cosmetic fallback. */
export class KartMotion {
  private pitchSpring:Spring={position:0,velocity:0};
  private rollSpring:Spring={position:0,velocity:0};
  private heightSpring:Spring={position:0,velocity:0};
  private travel=0;
  steering=0; brake=0; throttle=0; gridLoad=0;
  readonly wheelTravel=[0,0,0,0];
  readonly wheelAngles=[0,0,0,0];
  private wheelRates=[0,0,0,0];
  private initialized=false;
  private readonly touchdown=new LandingResponse();
  private rollId?:number;
  private rollSide=1;
  // Motion shared by the seat, wheels, exhaust and steering pivots.
  lift=0; deckPitch=0; tumble=0;
  rollBrace=0; rollSettle=0;
  pitch=0; roll=0; height=0; wheelSpin=0; leftSteer=0; rightSteer=0; boost=0;
  // Fixed shutter response in radians/second, independent of render FPS.
  tyreBlur(index:number){
    return smoothStep((Math.abs(this.wheelRates[index])-6)/60);
  }
  update(r:Racer,dt:number,radius=.28,reduced=false,axles?:readonly WheelCentre[]) {
    dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
    if(dt===0)return;
    const speed=Number.isFinite(r.speed)?r.speed:0;
    const airborne=r.airborne===true||(!reduced&&rollingKart(r));
    const hop=clamp(number(r.hop),0,.24);
    this.lift=reduced?0:clamp(number(r.lift),0,2)+Math.sin(hop/.24*Math.PI)*.18;
    this.deckPitch=reduced?0:clamp(number(r.jumpPitch),-.6,.6);
    this.tumble=reduced?0:number(r.rollAngle);
    // Read the authoritative race clock. A replay or dropped render frame
    // cannot start another tumble, shift the kart or tilt the chase camera.
    const age=rocketRollAge(r),duration=RACE_ITEM_RULES.tumbleDuration;
    this.rollBrace=this.rollSettle=0;
    if(!reduced && r.rollTime>0){
      // Real side collisions retain the host's entire roll trajectory.
      this.rollBrace=smoothStep(this.lift/.23);
    }else if(!reduced && age>=0 && age<duration+.5){
      const hit=r.itemImpact;
      if(!hit)this.rollSide=1;
      else if(hit.id!==this.rollId){
        // Latch the side once. Steering while the car is inverted cannot
        // reverse the roll. Older snapshots retain the original direction.
        const across=Math.sin(hit.yaw-r.yaw);
        this.rollSide=across>.10?-1:1;
      }
      this.rollId=hit?.id;
      const after=age-duration;
      this.rollBrace=smoothStep(age/.15)*(1-smoothStep(after/.22));
      if(after<0){
        const u=age/duration;
        const angle=2*Math.PI*smoothStep(u);
        const clearance=.88*Math.abs(Math.sin(angle))+1.42*Math.max(0,-Math.cos(angle));
        this.tumble=angle*this.rollSide;
        this.lift+=clearance+.42*Math.sin(Math.PI*u);
        // Pitch back on the way up and spot the landing on descent.
        this.deckPitch-=.072*Math.sin(2*Math.PI*u);
      }else if(!r.airborne){
        // The first tyre to touch the road loads that side's suspension.
        // Damped recoil finishes before the immunity clock expires.
        this.rollSettle=Math.sin(after*24)*Math.exp(-after*8)*(1-smoothStep(after*2));
      }
    }else if(!r.itemHitImmunity){
      this.rollId=undefined;
    }

    const landing=this.touchdown.sample(r,dt,reduced);
    if(reduced){
      for(const spring of [this.pitchSpring,this.rollSpring,this.heightSpring]){
        spring.velocity=spring.position=0;
      }
    }
    this.travel=(this.travel+Math.abs(speed)*dt)%10000;

    // Visual pose only; damp short mobile taps and online snapshot stair-steps.
    const smooth=1-Math.exp(-dt*16);
    this.steering+=(clamp(r.steering||0,-1,1)-this.steering)*smooth;
    this.brake+=(Number(Boolean(r.braking))-this.brake)*smooth;
    const throttle=clamp(number(r.throttle),0,1);
    this.throttle+=(throttle-this.throttle)*smooth;
    const track=axles?.length===4?Math.max(.6,axles[0].x-axles[1].x):clamp(number(r.bodyWidth,1.48)*.83,.8,1.5);
    const base=axles?.length===4?Math.max(.7,axles[0].z-axles[2].z):clamp(number(r.bodyLength,2)*.67,1,2);
    // Ackermann steering. Keep the original inside lock and aim both wheel
    // normals at the same turn centre on the line through the rear axle.
    const inner=-this.steering*(.67-Math.min(1,Math.abs(speed)/30)*.16)*1.12;
    const sin=Math.sin(inner);
    const outer=Math.atan2(base*sin,base*Math.cos(inner)+track*Math.abs(sin));
    this.leftSteer=inner>0?inner:outer;
    this.rightSteer=inner>0?outer:inner;
    const aerial=airborne&&!reduced;
    const damping=aerial?(r.braking?5:.85):22;
    const follow=-Math.expm1(-dt*damping);
    const stationary=!airborne&&Math.abs(speed)<.01&&Math.abs(number(r.yawRate))<.01;
    for(let i=0;i<4;i++){
      const steer=i===0?this.leftSteer:i===1?this.rightSteer:0;
      const rolling=reduced?speed/Math.max(.1,number(radius,.28)):kartWheelRate(r,i,steer,radius,axles?.[i]);
      // Airborne rear wheels get a little torque. On the road a stopped
      // kart or a direction reversal must not keep spinning the old way.
      const drive=i>=2&&!r.braking?throttle*24:0;
      const target=aerial?drive:stationary?0:rolling;
      const previous=this.initialized?this.wheelRates[i]:rolling;
      const current=reduced||stationary||(!aerial&&previous*target<0)?target:previous;
      this.wheelRates[i]=current+(target-current)*follow;
      // Integrate the exponential rate over the whole frame. Sampling only
      // the final rate lost more wheel travel on slower displays.
      const rotation=target*dt+(current-target)*follow/damping;
      this.wheelAngles[i]=(this.wheelAngles[i]+rotation)%(Math.PI*2);
      // Clear of the ramp the unloaded tyres hang below the axles. At
      // touchdown they regain the contact patch before the sprung body settles.
      // A crest can be 27 cm high and pass under one axle in a few
      // frames. Limit lag to 12 mm so the tyre cannot sink into the mesh.
      const travel=airborne?-.043:clamp(number(r.suspension?.wheels?.[i]),-.28,.28);
      const followRoad=this.wheelTravel[i]+(travel-this.wheelTravel[i])*(landing>0?1:smooth);
      this.wheelTravel[i]=reduced?0:airborne?followRoad:clamp(followRoad,travel-.012,travel+.012);
    }
    this.initialized=true;
    this.wheelSpin=this.wheelAngles[0];
    const powered=speed>2 && !r.braking && (r.boosting===true ||
      ((r.throttle||0)>.1 && (r.turbo>0 || (r.input?.boost===true && r.boost>1))));
    this.boost+=(Number(powered)-this.boost)*(1-Math.exp(-dt*8));
    const basePitch=r.suspension?.pitch??clamp(-(r.acceleration||0)*.0026,-.07,.095);
    // A brief torque unload on each shift; landing compression stays suspension driven.
    const shift=r.powertrain?.shift||0;
    const pitch=reduced||airborne?0:basePitch-.018*this.gridLoad+(shift>0?Math.sin(shift/.14*Math.PI)*.009:0);
    const roll=reduced||airborne?0:r.suspension?.roll??clamp((r.yawRate||0)*speed*.0025,-.09,.09);
    const height=reduced||airborne?0:r.suspension?.height??Math.sin(this.travel*3+r.slot)*Math.min(.009,Math.abs(speed)*.0003);
    const spring=(state:Spring,target:number)=>{
      // Bounded substeps keep the damped spring stable on 30/60/120 Hz devices.
      const steps=Math.ceil(dt*120),step=dt/steps;
      for(let i=0;i<steps;i++) {
        state.velocity+=((target-state.position)*150-state.velocity*20)*step;
        state.position+=state.velocity*step;
      }
      return state.position;
    };
    // Suspension samples already contain the physical springs. A second
    // slow spring on those samples used to pitch the nose up *after* a hump.
    // Let the body follow when axle travel runs out, keeping the suspension
    // free to work over the first few centimetres of road displacement.
    const [fl,fr,rl,rr]=this.wheelTravel;
    const crest=!airborne&&!reduced&&!!r.suspension;
    const axlePitch=Math.atan((rl+rr-fl-fr)/(2*base));
    const axleRoll=Math.atan((fl+rl-fr-rr)/(2*track));
    const deck=(fl+fr+rl+rr)*.25;
    const bodyPitch=spring(this.pitchSpring,pitch);
    const bodyRoll=spring(this.rollSpring,roll);
    const bodyHeight=spring(this.heightSpring,height-(reduced?0:.008*this.gridLoad));
    const impact=Math.abs(landing)>Math.abs(this.rollSettle)?landing:this.rollSettle;
    this.pitch=(crest?clamp(bodyPitch,axlePitch-.095,axlePitch+.095):bodyPitch)+impact*.021;
    this.roll=(crest?clamp(bodyRoll,axleRoll-.10,axleRoll+.10):bodyRoll)+this.rollSide*this.rollSettle*.044;
    this.height=(crest?clamp(bodyHeight,deck-.047,deck+.047):bodyHeight)-impact*.093;
  }
}

/** Damped, short cosmetic chassis rebound; leaves wheel contacts untouched. */
export function chassisImpactPose(age:number){
  if(age<0||age>.61)return 0;
  return Math.sin(age*24)*Math.exp(-age*8);
}

/** Short compression and restrained return after a bumper contact (world metres). */
export function chassisImpactTravel(age:number){
  if(!Number.isFinite(age)||age<=0||age>.58)return 0;
  return -.074*Math.sin(age*19)*Math.exp(-age*8);
}
