const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const length=v=>Math.hypot(...v);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((v,n,i)=>v+n*b[i],0);
export const STEERING_WHEEL_ANGLE=.86;
export const DRIVER_REST={
 l:{shoulder:[.20,.95,-.32],elbow:[.32,.71,-.07],hand:[.16,.70,.16]},
 r:{shoulder:[-.20,.95,-.32],elbow:[-.32,.71,-.07],hand:[-.16,.70,.16]}
};
export const DRIVER_LEGS={
 l:{hip:[.132,.47,-.23],knee:[.176,.32,.29],ankle:[.176,.22,.65]},
 r:{hip:[-.132,.47,-.23],knee:[-.176,.32,.29],ankle:[-.176,.22,.65]}
};
/** Fixed-length two-bone solve. The pole keeps elbows outside the torso. */
export function elbowFor(shoulder,hand,upper,lower,side,pole=[side,-.25,-.1]) {
 const delta=sub(hand,shoulder),distance=Math.max(.001,length(delta)),axis=scale(delta,1/distance);
 const d=clamp(distance,Math.abs(upper-lower)+.001,upper+lower-.001);
 const along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const perpendicular=sub(pole,scale(axis,dot(pole,axis))),n=Math.max(.001,length(perpendicular));
 return add(add(shoulder,scale(axis,along)),scale(perpendicular,height/n));
}
export function driverPose(steer=0,acceleration=0,yawRate=0,speed=0,time=0,reduced=false,feedback={}) {
 const angle=clamp(steer,-1,1)*STEERING_WHEEL_ANGLE;
 const lean=reduced?0:clamp(yawRate*speed*.0014+(feedback.side||0),-.055,.055);
 const recoil=reduced?0:clamp(-acceleration*.00065+(feedback.forward||0),-.035,.045);
 const breath=reduced?0:Math.sin(time*2.4)*.002;
 const arms={},legs={};
 for(const [key,rest] of Object.entries(DRIVER_REST)) {
  const side=key==='l'?1:-1;
  const shoulder=[rest.shoulder[0]+lean,rest.shoulder[1]+breath,rest.shoulder[2]+recoil];
  // Exact rim coordinates: gloves use the same angle as the visible wheel.
  const hand=[side*.16*Math.cos(angle),.70+side*.16*Math.sin(angle),.16];
  const upper=length(sub(rest.elbow,rest.shoulder)),lower=length(sub(rest.hand,rest.elbow));
  arms[key]={shoulder,hand,elbow:elbowFor(shoulder,hand,upper,lower,side)};
 }
 for(const [key,rest] of Object.entries(DRIVER_LEGS)){
  const pedal=clamp(key==='l'?(feedback.brake||0):(feedback.throttle||0),0,1);
  const ankle=[rest.ankle[0],rest.ankle[1]+pedal*.003,rest.ankle[2]-pedal*.004];
  legs[key]={hip:rest.hip,ankle,pedal,knee:elbowFor(rest.hip,ankle,length(sub(rest.knee,rest.hip)),length(sub(rest.ankle,rest.knee)),0,[0,1,0])};
 }
 return {arms,legs,lean,recoil,breath,wheelAngle:angle,headYaw:clamp(-steer*.18-yawRate*.055,-.24,.24),headPitch:reduced?0:clamp(acceleration*.0012-(feedback.landing||0)*.025,-.055,.04)};
}

const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;

/** Look only at a kart alongside on the same carriageway. Coordinates in
 * driver space have +X on the left and +Z in front. No opponent targeting,
 * steering input, or visibility through stacked roads. */
export function passingSide(r,field){
 if(!field||r.speed<4||r.airborne||r.drifting||Math.abs(r.steering)>.38)return 0;
 const sin=Math.sin(r.yaw),cos=Math.cos(r.yaw);
 let nearest=22,side=0;
 for(const other of field){
  if(other.id===r.id||other.disconnected||other.retired||other.speed<3)continue;
  const dx=other.x-r.x,dz=other.z-r.z,d2=dx*dx+dz*dz;
  if(d2>=nearest||Math.cos(other.yaw-r.yaw)<.75)continue;
  const height=finite(other.groundY)+finite(other.jumpHeight)-finite(r.groundY)-finite(r.jumpHeight);
  const along=dx*sin+dz*cos,lateral=dx*cos-dz*sin;
  if(Math.abs(height)>.85||Math.abs(lateral)<1.05||along< -1.3||along>2.1)continue;
  nearest=d2;side=Math.sign(lateral);
 }
 return side;
}

/** Local visual state per driver. Read only sampled controls/loads. The head
 * responds to steering before the torso loads up. A collision and a landing
 * each create a single decaying pulse, even with repeated network snapshots. */
export class DriverDynamics {
 constructor(){this.reset();}
 reset(){
  this.time=undefined;
  this.lean=this.pitch=this.twist=this.gaze=this.roll=this.nod=this.brakeBrace=this.tuck=this.shoulderBrace=0;
  this.impactId=0;this.hitAt=this.downAt=this.glanceAt=-10;
  this.side=this.forward=this.down=this.lastLoad=this.look=0;
  this.neighbour=0;
 }
 sample(r,time,reduced=false,motion,nearby=0){
  time=finite(time);
  if(time<this.time||time-this.time>.4)this.reset();
  const initial=this.time===undefined,dt=initial?0:time-this.time;
  this.time=time;
  const steer=clamp(finite(motion?.steering,finite(r.steering)),-1,1);
  const speed=finite(r.speed),yaw=finite(r.yaw),yawRate=finite(r.yawRate);
  // A rocket turnover is visual. Physics still reports a moving kart,
  // but the driver should not look at a neighbour or lean into a draft.
  const belt=reduced?0:clamp(finite(motion?.rollBrace),0,1);
  const touchdown=reduced?0:clamp(finite(motion?.rollSettle),-1,1);
  const driving=1-belt;
  const brake=finite(motion?.brake,r.braking?1:0);
  const gridBrace=clamp(finite(motion?.gridLoad),0,1);
  const throttle=finite(motion?.throttle,finite(r.throttle));
  const slip=Math.sin(finite(r.velocityYaw,yaw)-yaw);
  const moving=clamp(Math.abs(speed)/8,0,1);
  const load=r.airborne?0:clamp(speed*yawRate/32,-1,1);
  const accel=r.airborne?0:clamp(finite(r.acceleration)/28,-1,1);
  const contact=clamp(Math.max(finite(r.landingImpact),finite(r.bumpImpact)*.48),0,1);
  if(!reduced&&!r.airborne&&contact>this.lastLoad+.08){
   this.downAt=time;this.down=contact;
  }
  this.lastLoad=contact;
  const id=finite(r.impactId);
  if(!reduced&&id>this.impactId){
   const x=finite(r.impactNx),z=finite(r.impactNz),size=clamp(finite(r.impact),0,1);
   this.hitAt=time;
   this.side=(Math.cos(yaw)*x-Math.sin(yaw)*z)*size;
   this.forward=(Math.sin(yaw)*x+Math.cos(yaw)*z)*size;
  }
  this.impactId=id;
  if(!reduced&&!belt&&nearby&&nearby!==this.neighbour&&time-this.glanceAt>1.8){
   this.glanceAt=time;this.look=nearby;
  }
  this.neighbour=nearby;
  if(belt)this.glanceAt=-10;
  if(reduced)this.hitAt=this.downAt=this.glanceAt=-10;
  const hit=time-this.hitAt,down=time-this.downAt,glance=time-this.glanceAt;
  const bump=down<.55?this.down*Math.sin(down*19)*Math.exp(-down*6):0;
  const impulse=hit<.65?Math.sin(hit*18)*Math.exp(-hit*6):0;
  const check=glance<.52&&Math.abs(steer)<.48?this.look*Math.sin(glance*Math.PI/.52):0;
  // Exponential damping gives the same time constants at 30/60/120 Hz.
  const blend=(value,target,rate)=>reduced?0:initial?target:value+(target-value)*(1-Math.exp(-rate*dt));
  // Brace as the front axle climbs, settle back on takeoff, then lean
  // forward to spot the landing. Tiny hops get a smaller reaction.
  const flight=r.airborne?clamp(finite(r.jumpVelocity)/6,-1,1):0;
  const climb=r.airborne?0:clamp(finite(r.suspension?.velocity)/1.8,-1,1);
  const brace=r.airborne?.045-flight*.082:climb*.047;
  // Shoulders brace as the shield rises. The driver tucks the chin just
  // after launch, then settles back while the wheel grips stay on the rim.
  const guarding=r.rush?clamp(finite(r.itemShield)*3,0,1):0;
  const shot=r.rush?clamp(finite(r.rush.launchKick),0,1):0;
  const turn=clamp(load-.28*steer*moving,-1,1)*driving;
  // Brake force settles into the seat first and relaxes more slowly. Seeing
  // the driver's shoulders settle after release helps convey the load
  // without another camera shake or changing steering/pedal physics.
  const brakeLoad=r.airborne?0:clamp(brake,0,1)*moving*clamp(-accel*1.35,0,1)*driving;
  this.brakeBrace=blend(this.brakeBrace,brakeLoad,brakeLoad>this.brakeBrace?18:8);
  const shoulderLoad=this.brakeBrace*.028;
  // Crouch behind the wheel while drafting, then tuck further into a
  // boost. Unload before braking or a jump. The pelvis and rim stay fixed.
  const draft=clamp(finite(r.slipstream)/1.5,0,1);
  const boost=clamp(finite(motion?.boost,r.boosting?1:0),0,1);
  const tuck=r.airborne||r.braking||r.drifting||belt?0:
    Math.max(boost,draft*.7)*clamp((speed-9)/12,0,1)*(1-Math.abs(turn)*.8);
  this.tuck=blend(this.tuck,tuck,tuck>this.tuck?6:14);
  const slide=r.drifting?slip*driving:0;
  // Share the lateral load across both shoulders when countersteering.
  // Axle compression leads the slower trunk and releases over the crest.
  const support=clamp(Math.abs(slide)*1.6+Math.max(0,climb)*.8+
    Math.max(0,bump)*1.2+this.brakeBrace*.55,0,1);
  this.shoulderBrace=blend(this.shoulderBrace,support,support>this.shoulderBrace?24:9);
  // Countersteering turns the rack outwards but the driver should keep
  // spotting the exit. Blend towards the actual arc as the rear steps out.
  const counter=steer*load>0 ? clamp(Math.abs(slide)*4,0,1) : 0;
  const eyeLine=-steer*(.11+.13*moving)+load*.075+slide*.20;
  const exitLine=load*.28+slide*.07;
  this.lean=blend(this.lean,clamp(turn*.14+slide*.085+this.side*impulse*.17,-.18,.18),9);
  // Brace with the shoulders first, then tuck the chin. A shorter head
  // response at touchdown lets the neck absorb the secondary rebound.
  this.pitch=blend(this.pitch,clamp((-accel*.083+brake*moving*.035+brace)*driving+
   belt*.135+touchdown*.085+bump*.18+this.forward*impulse*.22+gridBrace*.050+guarding*.069-shot*.068,-.095,.17),12);
  this.twist=blend(this.twist,turn*.084+check*.065+counter*load*.038,11);
  this.gaze=blend(this.gaze,clamp(eyeLine+(exitLine-eyeLine)*counter+check*.49,-.52,.52)*driving,17);
  this.roll=blend(this.roll,-turn*.067-finite(motion?.roll)*.6+impulse*this.side*.12,15);
  this.nod=blend(this.nod,clamp(bump*.20+touchdown*.14+this.pitch*belt*.9-accel*.045*driving-finite(motion?.pitch)*.52-
   finite(motion?.deckPitch)*.62*driving+climb*.046-gridBrace*.037+shot*.067-guarding*.022,-.09,.14),16);
  const trunk=this.pitch+shoulderLoad+this.tuck*.092;
  const result=driverPose(steer,0,0,0,time+finite(r.slot)*.71,reduced,
   {side:this.lean*.30,forward:trunk*.25,brake,throttle});
  result.shoulderBrace=this.shoulderBrace;
  result.headYaw=this.gaze;
  result.headPitch=clamp(this.nod-this.brakeBrace*.017-this.tuck*.025,-.09,.14);
  result.headRoll=this.roll;
  result.torsoRoll=-this.lean;
  result.torsoYaw=this.twist;
  result.torsoPitch=trunk+result.breath*1.65;
  result.breath-=bump*.022;
  return result;
 }
}
