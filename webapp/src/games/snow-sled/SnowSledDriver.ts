import {createSnowRecovery,type RecoveryInput,type SettledObservation} from './SnowRecovery';
import {SNOW_LAUNCH_SPEED} from './snowElasticLaunch';
/** Sports-only fixed-step gravity sled. Rendering observes this frame without modifying it. */
export type SnowSurface='powder'|'compacted'|'ice';
export interface RouteContact{x:number;y:number;z:number;tangentX:number;tangentZ:number;slope:number;width:number;normalX?:number;normalY?:number;normalZ?:number;}
export interface SledRoute{length:number;humps?:readonly number[];widthAt(distance:number):number;sample(distance:number,lateral?:number):RouteContact;project?(x:number,z:number):{s:number;lateral:number;distance:number}|null;sampleWorld?(x:number,z:number):{y:number}|null;}
export interface SledFrame{distance:number;lateral:number;speed:number;lateralSpeed:number;elapsed:number;finished:boolean;grounded:boolean;heightOffset:number;surface:SnowSurface;brake:number;slip:number;landing:number;checkpoint:number;boundaryImpact:number;lateralAcceleration:number;landingSpeed:number;yawRate:number;}
export interface SledOptions{surfaceAt?:(distance:number,lateral:number,width:number)=>SnowSurface;checkpointEvery?:number;initialLateral?:number;}
const STEP=1/120,G=9.81;const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));const finite=(n:number,f=0)=>Number.isFinite(n)?n:f;
const SURFACE={powder:{mu:.032,grip:3.4,steer:.68},compacted:{mu:.013,grip:4.2,steer:.8},ice:{mu:.005,grip:1.5,steer:.42}} as const;
/** The playable centre of the actual banked snow road leaves a runner/edge clearance. No travel beyond the validated ribbon. */
export const sledLimit=(width:number)=>Math.max(.12,width*.29-.28);
export const surfaceFor=(lateral:number,width:number):SnowSurface=>Math.abs(lateral)>sledLimit(width)*.78?'powder':'compacted';
const fresh=():SledFrame=>({distance:0,lateral:0,speed:0,lateralSpeed:0,elapsed:0,finished:false,grounded:true,heightOffset:0,surface:'compacted',brake:0,slip:0,landing:0,checkpoint:0,boundaryImpact:0,lateralAcceleration:0,landingSpeed:0,yawRate:0});
export function createSnowSledDriver(route:SledRoute,options:SledOptions={}){
 if(!Number.isFinite(route.length)||route.length<10||!Number.isFinite(route.widthAt(0))||route.widthAt(0)<2.1)throw new RangeError('Unvalidated sled route');
 const startLateral=clamp(finite(options.initialLateral??0),-sledLimit(route.widthAt(0)),sledLimit(route.widthAt(0)));
 let recovery:ReturnType<typeof createSnowRecovery>|null=null;
 let f={...fresh(),lateral:startLateral},carry=0,vertical=0,steer=0,launchReleased=false;
 const checkpointSpan=clamp(finite(options.checkpointEvery??35,35),10,200);
 const copy=()=>({...f});
 function reading(s:number,l:number){const p=route.sample(s,l);if(![p.x,p.y,p.z,p.slope,p.width,p.tangentX,p.tangentZ].every(Number.isFinite)||p.width<2.1)throw new RangeError('Invalid snow terrain');return p;}
 const initial=reading(0,startLateral);if(initial.slope>=-.001)throw new RangeError('Course must have a downhill launch');
 function reset(){recovery=null;f={...fresh(),lateral:startLateral};carry=0;vertical=0;steer=0;launchReleased=false;return copy()}
 function step(input:number,brakeInput:number){if(f.finished)return;const p=reading(f.distance,f.lateral);const surface=options.surfaceAt?.(f.distance,f.lateral,p.width)??surfaceFor(f.lateral,p.width);if(!Object.hasOwn(SURFACE,surface))throw new RangeError('Invalid snow surface');const q=SURFACE[surface];f.surface=surface;f.brake=brakeInput;f.landing=Math.max(0,f.landing-STEP*4);f.boundaryImpact=Math.max(0,f.boundaryImpact-STEP*12);f.landingSpeed=Math.max(0,f.landingSpeed-STEP*12);steer+=(input-steer)*(1-Math.exp(-STEP*8));
  const grade=clamp(p.slope,-1.3,1.3),flat=1+grade*grade;const gravity=-G*grade/flat,rolling=q.mu*G/flat;
  const drag=.0013*f.speed*f.speed,braking=(f.grounded?brakeInput*(2.4+.11*f.speed):0);
  const a=f.grounded?gravity-rolling-drag-braking:-drag*.2;
  const speed=Math.max(0,f.speed+a*STEP);const forward=(f.speed+speed)*.5*STEP;
  // Lateral steering respects velocity and surface grip. Gravity acts across the bank.
  const sideL=reading(f.distance,clamp(f.lateral-.10,-p.width*.5,p.width*.5)).y,sideR=reading(f.distance,clamp(f.lateral+.10,-p.width*.5,p.width*.5)).y;
  const lateralGrade=clamp((sideR-sideL)/.20,-1.3,1.3),crossGravity=-G*lateralGrade/(1+lateralGrade*lateralGrade);
  const push=steer*Math.min(6.0,speed*q.steer)*(f.grounded?1:.08),damping=f.grounded?q.grip:0.12;
  const aLat=push+(f.grounded?crossGravity:0)-f.lateralSpeed*damping;
  const lv=f.lateralSpeed+aLat*STEP;f.lateralAcceleration=aLat;
  const nextS=Math.min(route.length,f.distance+forward),limit=sledLimit(route.widthAt(nextS));
  let nextL=f.lateral+(f.lateralSpeed+lv)*.5*STEP;
  let correctedLV=lv,correctedSpeed=speed;
  if(Math.abs(nextL)>limit){nextL=clamp(nextL,-limit,limit);if(Math.sign(lv)===Math.sign(nextL)){f.boundaryImpact=Math.max(f.boundaryImpact,Math.abs(lv));correctedLV=-.12*lv;correctedSpeed=Math.max(0,speed-Math.min(1.2,Math.abs(lv)*.34));}}
  const next=reading(nextS,nextL),oldY=p.y+f.heightOffset;
  f.yawRate=Math.atan2(next.tangentX*p.tangentZ-next.tangentZ*p.tangentX,next.tangentX*p.tangentX+next.tangentZ*p.tangentZ)/STEP;
  const followVertical=(next.y-p.y)/STEP;
  if(f.grounded){
   // Terrain contact may lift at a genuine convex crest only; no scripted jumps.
   const ballistic=oldY+vertical*STEP-.5*G*STEP*STEP;
   const snowCrest=route.humps?.some(c=>Math.abs(f.distance-c)<2.7)===true;
   // Ignore transient triangle-edge chatter only when the genuine predicted
   // ballistic trajectory does not clear the same upcoming snow mesh.
   let predictedClear=0;if(snowCrest){const look=.06,lookS=Math.min(route.length,f.distance+f.speed*look),lookL=clamp(f.lateral+lv*look,-sledLimit(route.widthAt(lookS)),sledLimit(route.widthAt(lookS)));predictedClear=oldY+vertical*look-.5*G*look*look-reading(lookS,lookL).y;}
   const separation=snowCrest?ballistic-next.y>1e-5&&vertical-followVertical>G*STEP*1.01&&predictedClear>.004:ballistic-next.y>.018&&vertical>=followVertical+.10;
   if(f.speed>3&&separation){f.grounded=false;f.heightOffset=ballistic-next.y;vertical-=G*STEP;}
   else {f.heightOffset=0;vertical=followVertical;}
  } else {const airborneY=oldY+vertical*STEP-.5*G*STEP*STEP;vertical-=G*STEP;
   if(airborneY<=next.y){f.grounded=true;f.heightOffset=0;f.landingSpeed=Math.max(f.landingSpeed,Math.max(0,followVertical-vertical));f.landing=clamp(f.landingSpeed/6,0,1);correctedSpeed*=1-.09*f.landing;vertical=followVertical;}
   else f.heightOffset=airborneY-next.y;
  }
  f.speed=correctedSpeed;f.lateralSpeed=correctedLV;f.lateral=nextL;f.slip=clamp(correctedLV/Math.max(2,correctedSpeed),-1,1);
  f.checkpoint=Math.max(f.checkpoint,Math.min(Math.floor((nextS+1e-6)/checkpointSpan),Math.floor((route.length+1e-6)/checkpointSpan)));
  if(nextS>=route.length){f.elapsed+=forward>0?STEP*clamp((route.length-f.distance)/forward,0,1):STEP;f.distance=route.length;f.finished=true;return;}
  f.distance=nextS;f.elapsed+=STEP;
 }
 function advance(seconds:number,steering:number,brake=0){if(recovery){f=recovery.advance(seconds).frame;return copy();}if(f.finished||!Number.isFinite(seconds)||seconds<=0)return copy();const steerValue=clamp(finite(steering),-1,1),brakeValue=clamp(finite(brake),0,1);carry+=Math.min(seconds,.125);let runs=0;while(carry+1e-12>=STEP&&runs<16&&!f.finished){step(steerValue,brakeValue);carry=Math.max(0,carry-STEP);runs++;}return copy();}
 // Game-only one-shot starting impulse. No post-start boost or progress mutation.
 function releaseLaunch(){if(launchReleased||f.elapsed!==0||f.distance!==0||f.finished||carry>0)throw new Error('Launch release requires a fresh stationary start');launchReleased=true;f.speed=SNOW_LAUNCH_SPEED;return copy();}
 function beginRecovery(){
  if(recovery||!route.project||f.finished||f.elapsed<=0)return false;
  recovery=createSnowRecovery({length:route.length,widthAt:route.widthAt.bind(route),sample:route.sample.bind(route),project:route.project.bind(route),sampleWorld:route.sampleWorld?.bind(route)},f,checkpointSpan);f=recovery.snapshot().frame;carry=0;vertical=0;steer=0;return true;
 }
 function observeRecovery(o:SettledObservation){if(!recovery||!recovery.observe(o))return false;f=recovery.snapshot().frame;return true;}
 function advanceRecovery(seconds:number,input:RecoveryInput){if(!recovery)return null;const state=recovery.advance(seconds,input);f={...state.frame};if(state.phase==='riding'){recovery=null;carry=0;vertical=0;steer=0;}return state;}
 return {reset,advance,releaseLaunch,beginRecovery,observeRecovery,advanceRecovery,getRecovery:()=>recovery?.snapshot()??null};
}
