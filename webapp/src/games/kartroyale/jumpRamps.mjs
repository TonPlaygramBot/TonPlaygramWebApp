import { boostPads } from './arcadeRules.mjs';
import { sampleCircuitDistance, cornerSpeedLimit } from './circuitMetrics.mjs';
import { surfaceHeight } from './racingSurface.mjs';
import {roadBumps} from './roadFeel.mjs';
const cache = new WeakMap();
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

const RAMP_ENTRY_BLEND = .28;
const JUMP_GRAVITY = 14;

/** Render and drive the same deck. The first section eases off the road
 * with zero initial grade, then meets the launch grade continuously. */
export function rampDeckHeight(ramp, along) {
  const t=clamp(along/ramp.length+.5,0,1);
  if(t>=RAMP_ENTRY_BLEND)return ramp.height*t;
  const a=RAMP_ENTRY_BLEND;
  return ramp.height*t*t*(2*a-t)/(a*a);
}
function rampDeckPitch(ramp,along){
  const t=clamp(along/ramp.length+.5,0,1),a=RAMP_ENTRY_BLEND;
  const slope=t>=a?1:t*(4*a-3*t)/(a*a);
  return -Math.atan(ramp.height/ramp.length*slope);
}


/** Event ramps on long, clear approaches. The same profiles position the
 * meshes and drive fixed-step takeoff; their landing corridor stays on course. */
export function jumpRamps(track) {
  if (cache.has(track)) return cache.get(track);
  const ramps = [];
  if (track.roadFeelVersion === 1) for (const pad of boostPads(track)) {
    if (pad.distance < 70 || track.length-pad.distance < 90 ||
        cornerSpeedLimit(track,pad,85)<37 ||
        ramps.some(r=>Math.hypot(r.x-pad.x,r.z-pad.z)<280)) continue;
    const s=Math.sin(pad.yaw),c=Math.cos(pad.yaw);
    const clear=[15,30,45,60].every(d=>{
      const p=sampleCircuitDistance(track,pad.distance+d);
      return Math.abs((p.x-pad.x)*c-(p.z-pad.z)*s)<Math.max(1,(p.width??track.width)/2-3) &&
        Math.abs(surfaceHeight(track,p.x,p.z)-surfaceHeight(track,pad.x,pad.z))<d*.13;
    });
    if(!clear)continue;
    ramps.push({...pad,id:ramps.length,length:10,width:Math.min(5.6,(track.points[pad.index].width??track.width)-.35),height:.95});
    if(ramps.length>=4)break;
  }
  cache.set(track,ramps);return ramps;
}

export function resetJump(r,track) {
  r.airborne=false;r.jumpHeight=0;r.jumpVelocity=0;r.jumpPitch=0;
  r.groundY=surfaceHeight(track,r.x,r.z);r.jumpY=r.groundY;
  r.jumpCooldown=0;r.landingImpact=0;
  r.bumpJumpCooldown=0;
}

export function stepJumps(r,track,dt,time,previousX,previousZ) {
  if(!Number.isFinite(dt)||dt<=0)return;
  const ground=surfaceHeight(track,r.x,r.z);
  r.groundY=ground;r.landingImpact=(r.landingImpact||0)*Math.exp(-dt*10);
  if(r.airborne){
    r.jumpY+=(r.jumpVelocity-JUMP_GRAVITY*dt*.5)*dt;r.jumpVelocity-=JUMP_GRAVITY*dt;
    if(r.jumpY<=ground){
      r.landingImpact=clamp(-r.jumpVelocity/10,0,1);
      r.bumpImpact=Math.max(r.bumpImpact||0,r.landingImpact);
      r.speed*=1-r.landingImpact*.025;
      // Compress the landing visually but discard stale airborne steering.
      r.yawRate=(r.yawRate||0)*(1-r.landingImpact*.38);
      r.airborne=false;r.jumpY=ground;r.jumpVelocity=0;
    }
    r.jumpHeight=Math.max(0,r.jumpY-ground);
    const targetPitch=r.airborne?-Math.atan2(r.jumpVelocity,Math.max(8,Math.abs(r.speed)))*.65:0;
    r.jumpPitch=(r.jumpPitch||0)+(targetPitch-(r.jumpPitch||0))*(1-Math.exp(-dt*10));
    return;
  }
  r.jumpY=ground;r.jumpHeight=0;r.jumpPitch=(r.jumpPitch||0)*Math.exp(-dt*12);
  if(Math.abs(r.jumpPitch)<.0001)r.jumpPitch=0;
  for(const ramp of jumpRamps(track)){
    const s=Math.sin(ramp.yaw),c=Math.cos(ramp.yaw);
    const along=(r.x-ramp.x)*s+(r.z-ramp.z)*c;
    const old=(previousX-ramp.x)*s+(previousZ-ramp.z)*c;
    const across=(r.x-ramp.x)*c-(r.z-ramp.z)*s;
    const oldAcross=(previousX-ramp.x)*c-(previousZ-ramp.z)*s;
    const half=ramp.length/2, halfWidth=ramp.width/2-.2;
    const heading=Math.cos(r.velocityYaw-ramp.yaw);
    if(Math.abs(across)<=halfWidth&&Math.abs(along)<=half){
      r.jumpHeight=rampDeckHeight(ramp,along);
      r.jumpPitch=rampDeckPitch(ramp,along);
      r.jumpY=ground+r.jumpHeight;
    }
    if(old<half&&along>=half&&along-old>0&&r.speed>0&&heading>.65&&time>=(r.jumpCooldown||0)){
      const fraction=(half-old)/(along-old);
      const lipAcross=oldAcross+(across-oldAcross)*fraction;
      if(Math.abs(lipAcross)>halfWidth)continue;
      const lipX=ramp.x+s*half+c*lipAcross,lipZ=ramp.z+c*half-s*lipAcross;
      const launch=r.speed>8&&heading>.8;
      // A slow clear crossing rolls off the deck rather than teleporting
      // down. It gains no jump boost or drift credit.
      r.airborne=true;
      r.jumpVelocity=launch?clamp(3.4+r.speed*.075,4,7.4):clamp(r.speed*ramp.height/ramp.length,0,.8);
      r.jumpY=Math.max(ground,surfaceHeight(track,lipX,lipZ)+ramp.height);r.jumpHeight=r.jumpY-ground;
      r.jumpPitch=rampDeckPitch(ramp,half);
      r.jumpCooldown=time+2;
      if(launch){
        r.turbo=Math.max(r.turbo||0,1.35);
        r.boost=Math.min(100,(r.boost||0)+18);r.boostEvent=(r.boostEvent||0)+1;
      }
      r.drifting=false;r.driftCharge=0;break;
    }
  }
  if(r.airborne||r.jumpHeight>0||time<(r.bumpJumpCooldown||0))return;
  for(const bump of roadBumps(track)){
    const s=Math.sin(bump.yaw),c=Math.cos(bump.yaw);
    const old=(previousX-bump.x)*s+(previousZ-bump.z)*c;
    const along=(r.x-bump.x)*s+(r.z-bump.z)*c;
    if(old===along||old*along>0)continue;
    const t=-old/(along-old),x=previousX+(r.x-previousX)*t,z=previousZ+(r.z-previousZ)*t;
    const across=Math.abs((x-bump.x)*c-(z-bump.z)*s);
    const normalSpeed=Math.abs(r.speed*Math.cos(r.velocityYaw-bump.yaw));
    if(across>bump.width/2-(r.bodyWidth||1.72)*.3||normalSpeed<(bump.corner?20:24))continue;
    // Crossing the crest releases the suspension into a small ballistic hop.
    // No bonus nitro: a hump cannot be farmed like a dedicated jump ramp.
    r.airborne=true;r.jumpVelocity=clamp(normalSpeed*bump.height*Math.PI/bump.length*.46,.75,bump.corner?1.45:2.20);
    r.jumpY=ground+bump.height;r.jumpHeight=bump.height;
    r.jumpPitch=-Math.atan2(r.jumpVelocity,Math.max(8,Math.abs(r.speed)))*.65;
    r.bumpJumpCooldown=time+.65;r.drifting=false;r.driftCharge=0;
    break;
  }
}
