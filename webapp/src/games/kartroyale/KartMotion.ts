import type { Racer } from './simulation.mjs';

type Spring = { position:number; velocity:number };
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
/** Smooth the shared contact-patch suspension for rendering. Race physics never
 * depends on render FPS; old snapshots retain the cosmetic fallback. */
export class KartMotion {
  private pitchSpring:Spring={position:0,velocity:0};
  private rollSpring:Spring={position:0,velocity:0};
  private heightSpring:Spring={position:0,velocity:0};
  private travel=0;
  steering=0; brake=0; throttle=0;
  readonly wheelTravel=[0,0,0,0];
  pitch=0; roll=0; height=0; wheelSpin=0; leftSteer=0; rightSteer=0; boost=0;
  update(r:Racer,dt:number,radius=.28,reduced=false) {
    dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
    if(dt===0)return;
    const speed=Number.isFinite(r.speed)?r.speed:0;
    this.travel=(this.travel+Math.abs(speed)*dt)%10000;
    this.wheelSpin=(this.wheelSpin+speed*dt/Math.max(.1,radius))%(Math.PI*2);
    // Visual pose only; damp short mobile taps and online snapshot stair-steps.
    const smooth=1-Math.exp(-dt*16);
    this.steering+=(clamp(r.steering||0,-1,1)-this.steering)*smooth;
    this.brake+=(Number(Boolean(r.braking))-this.brake)*smooth;
    this.throttle+=(clamp(r.throttle||0,0,1)-this.throttle)*smooth;
    const rack=-this.steering*(.67-Math.min(1,Math.abs(speed)/30)*.16);
    // Inside wheel takes a tighter path. Both angles derive from the same input as the driver's hands.
    this.leftSteer=rack*(rack>0?1.12:.90);this.rightSteer=rack*(rack<0?1.12:.90);
    for(let i=0;i<4;i++){
      const travel=reduced?0:clamp(r.suspension?.wheels[i]||0,-.14,.14);
      this.wheelTravel[i]=reduced?0:this.wheelTravel[i]+(travel-this.wheelTravel[i])*smooth;
    }
    const powered=speed>2 && !r.braking && (r.throttle||0)>.1 &&
      (r.turbo>0 || (r.input?.boost===true && r.boost>1));
    this.boost+=(Number(powered)-this.boost)*(1-Math.exp(-dt*8));
    const basePitch=r.suspension?.pitch??clamp(-(r.acceleration||0)*.0026,-.07,.095);
    // A brief torque unload on each shift; landing compression stays suspension driven.
    const shift=r.powertrain?.shift||0;
    const pitch=reduced?0:basePitch+(shift>0?Math.sin(shift/.14*Math.PI)*.009:0);
    const roll=reduced?0:r.suspension?.roll??clamp((r.yawRate||0)*speed*.0025,-.09,.09);
    const height=reduced?0:r.suspension?.height??Math.sin(this.travel*3+r.slot)*Math.min(.009,Math.abs(speed)*.0003);
    const spring=(state:Spring,target:number)=>{
      // Bounded substeps keep the damped spring stable on 30/60/120 Hz devices.
      const steps=Math.ceil(dt*120),step=dt/steps;
      for(let i=0;i<steps;i++) {
        state.velocity+=((target-state.position)*150-state.velocity*20)*step;
        state.position+=state.velocity*step;
      }
      return state.position;
    };
    this.pitch=spring(this.pitchSpring,pitch);
    this.roll=spring(this.rollSpring,roll);
    this.height=spring(this.heightSpring,height);
  }
}

/** Damped, short cosmetic chassis rebound; leaves wheel contacts untouched. */
export function chassisImpactPose(age:number){
  if(age<0||age>.61)return 0;
  return Math.sin(age*24)*Math.exp(-age*8);
}
