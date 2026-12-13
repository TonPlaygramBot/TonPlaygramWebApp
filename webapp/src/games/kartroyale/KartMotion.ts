import type { Racer } from './simulation.mjs';

type Spring = { position:number; velocity:number };
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const number=(value:number|undefined,fallback=0)=>Number.isFinite(value)?value!:fallback;
/** Signed contact-patch roll. Drives only the rendered axle, not grip or physics. */
export function kartWheelRate(r:Racer,index:number,steer:number,radius:number){
  const speed=clamp(number(r.speed),-80,80);
  const yaw=number(r.yaw), movement=number(r.velocityYaw,yaw), angle=movement-yaw;
  const track=clamp(number(r.bodyWidth,1.48)*.43,.38,.82);
  const side=index%2===0?1:-1, front=index<2;
  const yawRate=clamp(number(r.yawRate),-5,5);
  const forward=speed*Math.cos(angle)-side*track*yawRate;
  const lateral=speed*Math.sin(angle)+yawRate*(front?1:-1)*clamp(number(r.bodyLength,2)*.29,.42,.82);
  const rolling=front?forward*Math.cos(steer)+lateral*Math.sin(steer):forward;
  const brake=Boolean(r.braking)?clamp((-number(r.acceleration)-4)/22,0,.75):0;
  const throttle=clamp(number(r.throttle),0,1);
  const slip=(!front&&!r.braking&&r.drifting&&speed>3)?1+.22*throttle:1;
  return rolling*(1-brake*(front?.48:1))*slip/Math.max(.1,number(radius,.28));
}
/** Smooth the shared contact-patch suspension for rendering. Race physics never
 * depends on render FPS; old snapshots retain the cosmetic fallback. */
export class KartMotion {
  private pitchSpring:Spring={position:0,velocity:0};
  private rollSpring:Spring={position:0,velocity:0};
  private heightSpring:Spring={position:0,velocity:0};
  private travel=0;
  steering=0; brake=0; throttle=0;
  readonly wheelTravel=[0,0,0,0];
  readonly wheelAngles=[0,0,0,0];
  private wheelRates=[0,0,0,0];
  private initialized=false;
  private landingAge=1;
  private landingStrength=0;
  private previousImpact=0;
  // Motion shared by the seat, wheels, exhaust and steering pivots.
  lift=0; deckPitch=0; tumble=0;
  pitch=0; roll=0; height=0; wheelSpin=0; leftSteer=0; rightSteer=0; boost=0;
  update(r:Racer,dt:number,radius=.28,reduced=false) {
    dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
    if(dt===0)return;
    const speed=Number.isFinite(r.speed)?r.speed:0;
    const airborne=r.airborne===true;
    const hop=clamp(number(r.hop),0,.24);
    this.lift=reduced?0:clamp(number(r.lift),0,2)+Math.sin(hop/.24*Math.PI)*.18;
    this.deckPitch=reduced?0:clamp(number(r.jumpPitch),-.6,.6);
    this.tumble=reduced?0:number(r.rollAngle);

    // Sample each landing once. landingImpact then decays over multiple ticks,
    // so restarting a pulse for every positive sample would hold the chassis down.
    const contact=clamp(number(r.landingImpact),0,1);
    if(!airborne && !reduced && contact>this.previousImpact+.08){
      this.landingAge=0;
      this.landingStrength=contact;
    }
    this.previousImpact=contact;
    this.landingAge=airborne||reduced?1:this.landingAge+dt;
    const landing=this.landingAge<.55 ?
      this.landingStrength*Math.sin(this.landingAge*22)*Math.exp(-this.landingAge*8) : 0;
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
    this.throttle+=(clamp(r.throttle||0,0,1)-this.throttle)*smooth;
    const rack=-this.steering*(.67-Math.min(1,Math.abs(speed)/30)*.16);
    // Inside wheel takes a tighter path. Both angles derive from the same input as the driver's hands.
    this.leftSteer=rack*(rack>0?1.12:.90);this.rightSteer=rack*(rack<0?1.12:.90);
    for(let i=0;i<4;i++){
      const steer=i===0?this.leftSteer:i===1?this.rightSteer:0;
      const rolling=kartWheelRate(r,i,steer,radius);
      const current=reduced?speed/Math.max(.1,number(radius,.28)):this.initialized?this.wheelRates[i]:rolling;
      // Free wheels coast in flight rather than following instantaneous body
      // speed. Rear torque is only a little airborne spin, never a speed buff.
      const aerial=r.airborne===true&&!reduced;
      const drive=aerial&&i>=2&&!r.braking?this.throttle*24:0;
      const target=aerial?drive:reduced?speed/Math.max(.1,number(radius,.28)):rolling;
      const follow=1-Math.exp(-dt*(aerial?(r.braking?5:.85):22));
      this.wheelRates[i]=current+(target-current)*follow;
      this.wheelAngles[i]=(this.wheelAngles[i]+this.wheelRates[i]*dt)%(Math.PI*2);
      // Clear of the ramp the unloaded tyres hang below the axles. At
      // touchdown they regain the contact patch before the sprung body settles.
      const travel=airborne?-.043:clamp(number(r.suspension?.wheels?.[i]),-.14,.14);
      this.wheelTravel[i]=reduced?0:this.wheelTravel[i]+(travel-this.wheelTravel[i])*(landing>0?1:smooth);
    }
    this.initialized=true;
    this.wheelSpin=this.wheelAngles[0];
    const powered=speed>2 && !r.braking && (r.boosting===true ||
      ((r.throttle||0)>.1 && (r.turbo>0 || (r.input?.boost===true && r.boost>1))));
    this.boost+=(Number(powered)-this.boost)*(1-Math.exp(-dt*8));
    const basePitch=r.suspension?.pitch??clamp(-(r.acceleration||0)*.0026,-.07,.095);
    // A brief torque unload on each shift; landing compression stays suspension driven.
    const shift=r.powertrain?.shift||0;
    const pitch=reduced||airborne?0:basePitch+(shift>0?Math.sin(shift/.14*Math.PI)*.009:0);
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
    this.pitch=spring(this.pitchSpring,pitch)+landing*.021;
    this.roll=spring(this.rollSpring,roll);
    this.height=spring(this.heightSpring,height)-landing*.093;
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
