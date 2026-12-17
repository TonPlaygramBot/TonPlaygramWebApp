// Local-only replay and cosmetic progress; never writes wallet/network results.
export const LOCAL_RACE_HIGHLIGHTS_KEY='tonplaygram.racing-royal.local-highlights.v1';
export const CLEAN_OVERTAKES_TARGET=3;
const HIGHLIGHT_SECONDS=5, SAMPLE_RATE=12, MAX_FRAMES=65, MAX_CONTESTANTS=6;
const CLOSE_PASS=7, CLEAN_DELAY=.4, MS_DAY=86400000;
const finite=Number.isFinite;
const validTime=t=>finite(t)&&t>0&&t<=1500;
const validRoute=r=>r==='direct'||r==='alternate';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const readStorage=()=>{try{return globalThis.localStorage;}catch{return undefined;}};
const weekOf=now=>{
 const d=new Date(now), utcDay=Math.floor(now/MS_DAY);
 return utcDay-(d.getUTCDay()+6)%7;
};
const blank=week=>({week,clean:0,bests:{}});
function load(storage, now){
 const week=weekOf(now);
 const result=blank(week);
 try{
  const raw=JSON.parse(storage?.getItem(LOCAL_RACE_HIGHLIGHTS_KEY)||'null');
  if(!raw||raw.v!==1)return result;
  for(const key of ['direct','alternate'])if(validTime(raw.bests?.[key]))result.bests[key]=raw.bests[key];
  // A future device clock must not wipe the last recorded week's progress.
  if(Number.isSafeInteger(raw.week)&&raw.week>=week){
   result.week=raw.week;
   result.clean=Number.isInteger(raw.clean)?clamp(raw.clean,0,CLEAN_OVERTAKES_TARGET):0;
  }
 }catch{/* malformed/unavailable storage leaves the local race playable */}
 return result;
}
function toView(data){
 return {clean:data.clean,target:CLEAN_OVERTAKES_TARGET,complete:data.clean>=CLEAN_OVERTAKES_TARGET,
  nextReset:(data.week+7)*MS_DAY,bests:{...data.bests}};
}
export function readLocalRaceHighlights(storage=readStorage(),now=Date.now()){return toView(load(storage,now));}
function save(storage,data){
 try{if(!storage)return false;storage.setItem(LOCAL_RACE_HIGHLIGHTS_KEY,JSON.stringify({v:1,...data}));return true;}
 catch{return false;}
}
const pose = r=>{
 if(!r||![r.x,r.z,r.yaw,r.speed].every(finite))return null;
 return {id:r.id,x:r.x,z:r.z,yaw:r.yaw,speed:r.speed,groundY:finite(r.groundY)?r.groundY:0,
  jumpHeight:finite(r.jumpHeight)?r.jumpHeight:0,
  // The replay is local and bounded. Keep the pose cues here so it never
  // borrows the driver's final brake/steer state for the entire pass.
  steering:r.steering||0,yawRate:r.yawRate||0,acceleration:r.acceleration||0,
  throttle:r.throttle||0,braking:!!r.braking,drifting:!!r.drifting,boosting:!!r.boosting,
  velocityYaw:finite(r.velocityYaw)?r.velocityYaw:r.yaw,airborne:!!r.airborne,
  landingImpact:r.landingImpact||0,bumpImpact:r.bumpImpact||0};
};
function replayLerp(a,b,t){
 const lerp=(x,y)=>x+(y-x)*t;
 const angle=(x,y)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t;
 const cue=t<.5?a:b;
 return {id:a.id,x:lerp(a.x,b.x),z:lerp(a.z,b.z),yaw:angle(a.yaw,b.yaw),speed:lerp(a.speed,b.speed),
  groundY:lerp(a.groundY,b.groundY),jumpHeight:lerp(a.jumpHeight,b.jumpHeight),
  velocityYaw:angle(a.velocityYaw??a.yaw,b.velocityYaw??b.yaw),
  steering:lerp(a.steering||0,b.steering||0),yawRate:lerp(a.yawRate||0,b.yawRate||0),
  acceleration:lerp(a.acceleration||0,b.acceleration||0),throttle:lerp(a.throttle||0,b.throttle||0),
  landingImpact:lerp(a.landingImpact||0,b.landingImpact||0),bumpImpact:lerp(a.bumpImpact||0,b.bumpImpact||0),
  braking:!!cue.braking,drifting:!!cue.drifting,boosting:!!cue.boosting,airborne:!!cue.airborne};
}
export function sampleLocalReplay(clip,playheadSeconds){
 const {frames,duration}=clip??{};
 if(!Array.isArray(frames)||frames.length<2||!finite(playheadSeconds)||!finite(duration))return null;
 const t=clamp(playheadSeconds,0,duration),base=frames[0].t,target=base+t;
 let hi=frames.findIndex(f=>f.t>=target);
 if(hi<=0)hi=hi===0?1:frames.length-1;
 const a=frames[hi-1],b=frames[hi],k=clamp((target-a.t)/Math.max(.00001,b.t-a.t),0,1);
 return {time:t,racers:a.racers.map(r=>{
  const next=b.racers.find(candidate=>candidate.id===r.id);
  return next?replayLerp(r,next,k):{...r};
 })};
}
/** Create one observer for each new local, competitive race; use no singleton. */
export function createLocalRaceHighlights(){
 let previous,lastSample=-Infinity,ownImpact=-Infinity,invalid=false,settled=false;
 const frames=[],contacts=new Map(),pending=new Map(),certified=new Set(),passes=[];
 function sample(elapsed,racers,playerId,force=false){
  if(settled||!finite(elapsed)||elapsed<0||!Array.isArray(racers))return;
  const me=racers.find(r=>r.id===playerId);
  if(!me||me.retired||me.disconnected||(me.waterRecovery||0)>0){invalid=true;return;}
  if(previous&&(elapsed<previous.t||me.recoveryAt!==previous.recoveryAt)){invalid=true;return;}
  if(invalid||(!force&&elapsed<lastSample+1/SAMPLE_RATE))return;
  if(elapsed===lastSample)return;
  lastSample=elapsed;
  if((previous&&previous.impactId!==me.impactId)||(me.collision||0)>.025)ownImpact=elapsed;
  const opponentStates=new Map(),athletes=racers.slice(0,MAX_CONTESTANTS);
  for(const r of athletes){
   if(r===me||!r.ai||r.retired||r.disconnected||!finite(r.progress))continue;
   const last=previous?.others.get(r.id);
   const impacted=(last&&last.impactId!==r.impactId)||(r.collision||0)>.025;
   if(impacted)contacts.set(r.id,elapsed);
   const gap=Math.hypot(me.x-r.x,me.z-r.z);
   const ahead=me.progress-r.progress;
   const aligned=Math.cos(me.yaw-r.yaw)>.65;
   const longitudinal=(me.x-r.x)*Math.sin(r.yaw)+(me.z-r.z)*Math.cos(r.yaw);
   const physicalPass=aligned&&last?.longitudinal<0&&longitudinal>=0?elapsed:last?.physicalPass;
   const rankPass=last?.ahead<0&&ahead>=0?elapsed:last?.rankPass;
   opponentStates.set(r.id,{ahead,impactId:r.impactId,gap,finished:r.finished,longitudinal,physicalPass,rankPass});
   const bothMoving=(me.speed>2.5||me.finished)&&r.speed>2.5;
   const cleanBefore=elapsed-ownImpact>=CLEAN_DELAY&&elapsed-(contacts.get(r.id)??-Infinity)>=CLEAN_DELAY;
   if(!r.finished&&!last?.finished&&bothMoving&&finite(ahead)&&ahead>=0&&aligned&&longitudinal>=0&&
       (physicalPass===elapsed||rankPass===elapsed)&&elapsed-(physicalPass??-Infinity)<=.32&&elapsed-(rankPass??-Infinity)<=.32&&
       gap<=CLOSE_PASS&&last.gap<=CLOSE_PASS*1.4&&cleanBefore)pending.set(r.id,{initiated:elapsed});
   const candidate=pending.get(r.id);
   if(candidate){
    if(impacted||elapsed-ownImpact<CLEAN_DELAY||ahead<-.000001||r.finished)pending.delete(r.id);
    else if(elapsed-candidate.initiated>=CLEAN_DELAY||me.finished){
     if(!certified.has(r.id))certified.add(r.id);
     passes.push({id:r.id,elapsed:candidate.initiated});if(passes.length>8)passes.shift();
     pending.delete(r.id);
    }
   }
  }
  previous={t:elapsed,recoveryAt:me.recoveryAt,impactId:me.impactId,others:opponentStates};
  const poses=athletes.map(pose).filter(Boolean);
  if(poses.length){
   frames.push({t:elapsed,racers:poses});
   while(frames.length>MAX_FRAMES||frames.length>2&&frames[1].t<elapsed-HIGHLIGHT_SECONDS)frames.shift();
  }
 }
 function finish(elapsed,racers,playerId,{mode,route,storage,now=Date.now()}={}){
  if(settled)return null;
  sample(elapsed,racers,playerId,true);
  settled=true;
  if(invalid||!['branch','circuit','exhibition'].includes(mode)||!finite(elapsed)||!Array.isArray(racers))return null;
  const me=racers.find(r=>r.id===playerId);
  if(!me||!me.finished||me.retired||me.disconnected||!validTime(me.finishTime)||me.finishTime>elapsed+.16)return null;
  const raced=me.finishTime;
  const nearFinish=passes.findLast(p=>p.elapsed>=raced-3.4&&p.elapsed<=raced+.125);
  const newest=frames.at(-1);
  let replay;
  if(nearFinish&&!invalid&&newest&&newest.t===elapsed&&newest.t-frames[0].t>=HIGHLIGHT_SECONDS-
    1/SAMPLE_RATE&&frames.some(f=>f.t<=nearFinish.elapsed)&&frames[0].racers.some(r=>r.id===nearFinish.id)){
   const startAt=elapsed-HIGHLIGHT_SECONDS;
   const source={frames,duration:newest.t-frames[0].t};
   if(startAt>=frames[0].t){
    const first=sampleLocalReplay(source,startAt-frames[0].t);
    const clipFrames=[{t:0,racers:first.racers},...frames.filter(f=>f.t>startAt+.00001).map(f=>({t:f.t-startAt,racers:f.racers}))];
    replay={duration:HIGHLIGHT_SECONDS,playerId,rivalId:nearFinish.id,frames:clipFrames};
   }
  }
  // Exhibition clips exist only for this result screen. Do not consult or
  // update weekly progress, even when the ordinary detector found a pass.
  if(mode==='exhibition')return replay?{exhibition:true,replay}:null;
  const port=storage===undefined?readStorage():storage;
  const week=load(port,now);
  const beforeClean=week.clean;
  week.clean=clamp(week.clean+certified.size,0,CLEAN_OVERTAKES_TARGET);
  let branchTime;
  if(mode==='branch'&&validRoute(route)){
   const previousBest=week.bests[route];
   const improved=previousBest===undefined||raced<previousBest;
   if(improved)week.bests[route]=raced;
   branchTime={route,time:raced,best:week.bests[route],improved};
  }
  const changed=week.clean!==beforeClean||branchTime?.improved;
  const saved=changed?save(port,week):true;
  return {weekly:toView(week),branchTime,replay,saved};
 }
 return {sample,finish};
}
