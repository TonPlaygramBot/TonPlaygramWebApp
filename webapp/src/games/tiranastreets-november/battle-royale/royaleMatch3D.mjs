// Rules for computer entrants inside Tirana 27's local 3D arcade match.
// Uses virtual game distances, the existing character controller and pickup state.
import {entrantStep,vehicleBlocksStep} from './royaleFooting.mjs';
import {canTake,commitTag,equipEntrant,nearbyUpgrade,needsSupply,prepareMagazine,reactToHit,stepAside} from './royaleContest.mjs';
import {DuoLink} from './royaleDuoLink.mjs';
import {FootTraffic} from './royaleFootTraffic.mjs';
import {RoyaleTrail} from './royaleTrail.mjs';
import {RoyaleRelays} from './royaleRelay.mjs';
import {RingCompass} from './royaleWalk.mjs';
import {EntrantRoutes,RingEntries,travelToRing} from './royaleTravel.mjs';
import {BuddyTrail,createRunner,exploreGoal,resetAfterContest,runnerPace,startRunnerTick} from './royaleEntrants.mjs';
const profiles=Object.freeze([
 {id:'collector',pace:3.4,scan:52,engage:19,delay:1.35,zoneLead:1.8,patrol:.38},
 {id:'explorer',pace:3.9,scan:43,engage:22,delay:1.50,zoneLead:2.8,patrol:.62},
 {id:'sprinter',pace:4.6,scan:34,engage:25,delay:1.20,zoneLead:1.0,patrol:.48},
 {id:'survivor',pace:3.6,scan:47,engage:18,delay:1.65,zoneLead:3.5,patrol:.27}
]);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const FALLBACK_ITEM='polyPistol01Attack';
const DETOUR_RADIANS=[Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2,Math.PI];
const MAX_TURI_TAGS_PER_WINDOW=2;
const PLAYER_RECOVERY_WINDOW=.56;
const TAG_POINTS=9;
const TAG_RANGE=9;
const MAX_PLAYER_PURSUITS=2;
const SIGHT_CANDIDATES=3;
const SIGHT_MEMORY=1.5;
const SIGHT_LEVEL_GAP=3.2;
const OPENING_RADIUS=115;
const ROUND_LIMIT=135,EDGE_LOOKAHEAD=12;
const DEFAULT_OPENING_SECONDS=12;
const OPENING_EXPLORE_SECONDS=3.2;
const INITIAL_ZONE_WAIT=23;
const ZONE_SHRINK_PER_SECOND=1.55;
const FINAL_RADIUS=12;
const SHOWDOWN_AT=110,SHOWDOWN_RATE=.5,SHOWDOWN_RADIUS=5;
const hasShowdown=final=>final.radius===FINAL_RADIUS;
const showdownShrink=(final,time)=>hasShowdown(final)?Math.min(final.radius-SHOWDOWN_RADIUS,Math.max(0,time-SHOWDOWN_AT)*SHOWDOWN_RATE):0;
const UNCERTIFIED_FINAL_RADIUS=36;
const FINAL_SCAN_BANDS=[28,46,56,18];

function finaleWalkable(world,x,z){
 // Use terrain support, never the top of a solid. The zero move applies the
 // existing river-bank/map-boundary rules on a copy, not on a contestant.
 const ground=world.surface(x,z,-Infinity),top=world.surface(x,z);
 if(!Number.isFinite(ground)||!Number.isFinite(top)||top-ground>.48)return false;
 const p={x,z,y:ground+.05};
 if(!world.clearance(p,1.78,.45))return false;
 const check={...p};
 if(world.move(check,0,0,1.78,.28)||gap(check,p)>.08)return false;
 let routes=0;
 for(const [dx,dz] of [[8,0],[-8,0],[0,8],[0,-8]]){
  const q={...p};
  world.move(q,dx,dz,1.78,.28);
  if(Math.hypot(q.x-x-dx,q.z-z-dz)<.55&&Math.abs(q.y-p.y)<2&&++routes===2)return true;
 }
 return false;
}
function planFinale(world,anchor,seed){
 const key=(seed^Math.imul(Math.round(anchor.x),0x21f0aaad)^Math.imul(Math.round(anchor.z),0x735a2d97))>>>0;
 let state=key;
 const unit=()=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/0x100000000;
 };
 const spin=unit()*Math.PI*2,band=Math.floor(unit()*FINAL_SCAN_BANDS.length);
 for(let trial=0;trial<32;trial++){
  const angle=spin+trial*2.399963;
  const r=FINAL_SCAN_BANDS[(band+trial)%FINAL_SCAN_BANDS.length];
  const x=anchor.x+Math.cos(angle)*r,z=anchor.z+Math.sin(angle)*r;
  if(finaleWalkable(world,x,z))return {x,z,radius:FINAL_RADIUS};
 }
 // An uncertified point is never advertised as a tight playable final ring.
 return {...anchor,radius:finaleWalkable(world,anchor.x,anchor.z)?FINAL_RADIUS:UNCERTIFIED_FINAL_RADIUS};
}
function zoneProgress(anchor,final,time){
 const maxShrink=OPENING_RADIUS-final.radius;
 const shrink=Math.min(maxShrink,Math.max(0,time-INITIAL_ZONE_WAIT)*ZONE_SHRINK_PER_SECOND);
 const progress=shrink/maxShrink;
 return {x:anchor.x+(final.x-anchor.x)*progress,z:anchor.z+(final.z-anchor.z)*progress,radius:OPENING_RADIUS-shrink-showdownShrink(final,time),
  anchorX:anchor.x,anchorZ:anchor.z};
}
const playerArmor=p=>Number.isFinite(p.armor)?Math.max(0,Math.min(100,p.armor)):0;
const START_SECTORS=8;
const START_BANDS=[36,64,90];
const START_SECTOR_RETRIES=[0,-1,1,4];
const START_ANGLE_OFFSETS=[0,-.15,.15,-.28,.28,0];
const START_RADIAL_OFFSETS=[0,-5,5,2,-2,8];

function findStartPoint(world,anchor,bots,slot,vehicles){
 const initialSector=(slot*5)%START_SECTORS;
 const group=Math.floor(slot/START_SECTORS);
 const initialBand=(group+initialSector*2)%START_BANDS.length;
 const width=2*Math.PI/START_SECTORS;
 for(const sectorShift of START_SECTOR_RETRIES){
  const sector=(initialSector+sectorShift+START_SECTORS)%START_SECTORS;
  const bearing=(sector+.5)*width;
  for(let trial=0;trial<START_ANGLE_OFFSETS.length;trial++){
   const angle=bearing+START_ANGLE_OFFSETS[trial];
   const band=(initialBand+Math.floor(trial/2))%START_BANDS.length;
   // A fourth round through the sectors avoids reusing the first ring's point.
   const radius=START_BANDS[band]+START_RADIAL_OFFSETS[trial]+(group===3?8:0);
   const x=anchor.x+Math.cos(angle)*radius,z=anchor.z+Math.sin(angle)*radius;
   const level=world.surface(x,z,2);
   if(!Number.isFinite(level))continue;
   const q={x,z,y:level+.08};
   if(bots.every(b=>gap(b,q)>5)&&world.clearance(q,1.78,.36)&&!vehicleBlocksStep(world,null,q,vehicles))return q;
  }
 }
 return null;
}


const raised=(a,y=a.y)=>({x:a.x,z:a.z,y:y+1.1});
function face(bot,heading,elapsed){
 const delta=Math.atan2(Math.sin(heading-bot.heading),Math.cos(heading-bot.heading));
 const step=elapsed*9;
 bot.heading+=Math.max(-step,Math.min(step,delta));
}

// A wounded arcade contestant may pause at a nearby occluded game point.
// Only checked once per cooldown and no more than three candidate points.
function retreatPoint(floor,bot,opponent,opponentHeight,arena,cars){
 const angle=Math.atan2(bot.z-opponent.z,bot.x-opponent.x);
 const side=bot.side?1:-1;
 let repath=null;
 for(const offset of [side*1.05,-side*1.05,0]){
  const dx=Math.cos(angle+offset)*3.4,dz=Math.sin(angle+offset)*3.4;
  const q={x:bot.x,z:bot.z,y:bot.y};
  floor.move(q,dx,dz,1.78,.28);
  if(gap(q,bot)<1.7||gap(q,arena.center)>arena.radius-3||!floor.clearance(q,1.78,.36))continue;
  if(!floor.clear(raised(q),raised(opponent,opponentHeight),cars))return {...q,coverTargetId:opponent.id};
  if(!repath||gap(opponent,q)>gap(opponent,repath))repath=q;
 }
 return repath;
}

// Reuse the game's swept movement: one straight attempt, up to five alternates
// only on contact. Keep the successful side briefly so it does not oscillate.
function moveToward(floor,bot,point,stride,now,heading,cars){
 const escaping=now<(bot.escapeUntil??0);
 const attempt=offset=>entrantStep(floor,bot,heading+offset,stride,cars);
 if(escaping){
  const turn=(bot.side===1?-1:1)*Math.PI*.76;
  for(const offset of [turn,-turn,Math.PI]){
   const q=attempt(offset);
   if(gap(q,bot)>stride*.18)return q;
  }
 }
 const straight=attempt(0);
 const length=gap(bot,straight),dist=gap(bot,point);
 const progress=dist-gap(straight,point);
 const clear=length>stride*.94;
 if(progress>stride*.16&&(clear||progress>stride*.64||!bot.detour)){
  bot.detour=0;
  return straight;
 }
 // Hold the actual direction of the previous completed step. A relative
 // offset changes as the goal bearing changes and can send the character
 // immediately back around the very same corner.
 const prior=bot.detour&&now<bot.detourUntil;
 if(prior){
  const preferred=attempt(bot.tangent-heading);
  if(gap(preferred,bot)>stride*.36)return preferred;
 }
 let last=null;
 for(let i=0;i<DETOUR_RADIANS.length;i++){
  const offset=DETOUR_RADIANS[(i+(bot.side??0))%DETOUR_RADIANS.length];
  const q=attempt(offset);
  if(gap(q,bot)<=stride*.25)continue;
  const tangent=Math.atan2(q.z-bot.z,q.x-bot.x);
  if(prior&&Math.cos(tangent-bot.tangent)<-.4){last??=q;continue;}
  bot.detour=offset;bot.tangent=tangent;bot.detourUntil=now+1.18;
  return q;
 }
 if(last)return last;
 return straight;
}
export const ROYALE_ACTOR_KIND='royale-opponent';
export const ROYALE_DUO_ALLY_ID='royale-duo-ally';
const DUO_CUE_DURATION=3.2;
const DUO_CUE_COOLDOWN=7;
const DUO_PROFILE=Object.freeze({id:'buddy',pace:3.85,scan:29,engage:17,delay:1.65,zoneLead:2.4,patrol:.3});
function duoNearbyPoint(world,anchor,vehicles){
 for(const radius of [7,11,15])for(let sector=0;sector<8;sector++){
  const angle=(sector+.5)*Math.PI/4,x=anchor.x+Math.cos(angle)*radius,z=anchor.z+Math.sin(angle)*radius;
  const y=world.surface(x,z,-Infinity);
  if(!Number.isFinite(y))continue;
  const q={x,z,y:y+.08};
  if(!world.clearance(q,1.78,.36)||vehicleBlocksStep(world,null,q,vehicles))continue;
  const stationary={...q};
  if(!world.move(stationary,0,0,1.78,.28)&&gap(q,stationary)<.08)return q;
 }
 return null;
}
const cueMargin=radius=>Math.min(6,radius*.25);
const RENDEZVOUS_TURNS=[0,Math.PI/3,-Math.PI/3,Math.PI];
function buddyGoal(ally,player,arena,world,checkpoint,motion,cars){
 // The ally follows the local avatar when idle, but keeps personal space and
 // avoids trying to match the avatar's roof/vehicle height.
 if(gap(player,arena.center)>arena.radius-cueMargin(arena.radius))return null;
 if(checkpoint)return {type:'buddy',point:checkpoint,navigation:'trail'};
 const separation=gap(ally,player);
 const spacing=Math.min(4,arena.radius*.42);
 const linked=motion.active&&Math.abs(motion.y-ally.y)<1.2;
 const visible=linked&&separation<14&&world.clear(raised(ally),raised(motion),cars());
 const speed=Math.hypot(motion.vx,motion.vz);
 if(visible&&speed>1.05&&arena.radius>9){
  const fx=motion.vx/speed,fz=motion.vz/speed;
  const preferred=ally.runner.lane??(fx*(ally.z-player.z)-fz*(ally.x-player.x)<0?-1:1);
  // Follow one shoulder while the partner is moving. Switch sides only
  // if the chosen slot becomes unavailable, then fall back to single file.
  for(const lane of [preferred,-preferred,0]){
   const back=lane?1.6:2.7;
   const x=player.x-fx*back-fz*lane*1.85,z=player.z-fz*back+fx*lane*1.85;
   if(Math.hypot(x-arena.center.x,z-arena.center.z)>arena.radius-2)continue;
   const y=world.surface(x,z,motion.y+.28);
   if(!Number.isFinite(y)||Math.abs(y-motion.y)>.6)continue;
   const point={x,y:y+.08,z};
   if(!world.clearance(point,1.78,.36)||!world.clear(raised(motion),raised(point),cars()))continue;
   if(lane)ally.runner.lane=lane;
   return {type:'buddy',point,navigation:lane?'pace':'trail',pace:speed};
  }
 }
 if(separation<spacing+1&&separation>=1.25&&visible)
  return {type:'buddy',point:{x:ally.x,z:ally.z},wait:true};
 const bearing=Math.atan2(ally.z-player.z,ally.x-player.x)+(ally.buddyTurn??0)*.69;
 // An invalid preferred seat used to pin the ally in place forever, since
 // a zero-length goal never counted as blocked. Test a short arc of alternatives.
 for(const turn of RENDEZVOUS_TURNS){
  const range=linked&&!visible&&separation<spacing+1?1.6:spacing;
  const x=player.x+Math.cos(bearing+turn)*range,z=player.z+Math.sin(bearing+turn)*range;
  if(Math.hypot(x-arena.center.x,z-arena.center.z)>arena.radius-Math.min(2,cueMargin(arena.radius)))continue;
  const y=world.surface(x,z,-Infinity);
  if(!Number.isFinite(y)||!world.clearance({x,z,y:y+.08},1.78,.36))continue;
  // Never report a successful meetup across a wall or on another floor.
  if(linked&&separation<spacing+1&&!world.clear(raised(motion),raised({x,z},y),cars()))continue;
  return {type:'buddy',point:{x,z},navigation:linked&&!visible&&separation<spacing+1?'route':null};
 }
 return {type:'buddy',point:{x:ally.x,z:ally.z},resting:true};
}

// Awareness samples a small nearby shortlist on staggered simulation clocks.
// Remember only last observed coordinates, never hidden live positions.
function awareness(bot,profile,arena,actors,player,body,floor,cars,now,index,allowPlayer){
 const eligible=other=>{
  const y=other===player?body.y:other.y;
  return other!==bot&&other.health>0&&other.id!==bot.skipContest&&
   (other!==player||body.grounded&&(allowPlayer||gap(other,bot)<TAG_RANGE))&&
   Number.isFinite(y)&&Math.abs(y-bot.y)<=SIGHT_LEVEL_GAP&&
   gap(bot,other)<profile.engage&&gap(other,arena.center)<arena.radius;
 };
 const prior=bot.observed;
 if(now>=(bot.scanAt??0)||prior&&!eligible(prior.actor)){
  bot.scanAt=now+.36+(index%5)*.045;
  const nearest=[];
  for(const actor of actors){
   if(!eligible(actor))continue;
   const score=gap(bot,actor)-(actor===prior?.actor?2.5:0)-(actor.id===bot.alertId?profile.engage:0);
   let i=nearest.findIndex(entry=>score<entry.score);
   if(i<0)i=nearest.length;
   if(i<SIGHT_CANDIDATES)nearest.splice(i,0,{actor,score});
   if(nearest.length>SIGHT_CANDIDATES)nearest.pop();
  }
  for(const {actor} of nearest){
   const y=actor===player?body.y:actor.y;
   if(!floor.clear(raised(bot),raised(actor,y),cars()))continue;
   bot.observed={actor,point:{id:actor.id,x:actor.x,y,z:actor.z},expires:now+SIGHT_MEMORY};
   break;
  }
 }
 const seen=bot.observed;
 if(!seen||seen.expires<=now||seen.actor.health<=0||seen.actor.id===bot.skipContest||
    seen.actor===player&&!allowPlayer&&gap(bot,seen.point)>=TAG_RANGE){
  bot.observed=null;
  return null;
 }
 return seen;
}

function reservePlayerPursuits(rivals,player,body,arena,time){
 if(!body.grounded||player.health<=0||gap(player,arena.center)>=arena.radius)return new Set();
 return new Set(rivals
  .map((bot,index)=>({bot,d:gap(bot,player),profile:profiles[index%profiles.length]}))
  .filter(({bot,d,profile})=>bot.health>0&&bot.weapon&&time>=bot.openingUntil&&
   Math.abs(bot.y-body.y)<=SIGHT_LEVEL_GAP&&d>=TAG_RANGE&&d<profile.engage)
  .sort((a,b)=>Number(b.bot.alertId===player.id)-Number(a.bot.alertId===player.id)||
   (a.d-(a.bot.observed?.actor===player?3:0))-(b.d-(b.bot.observed?.actor===player?3:0)))
  .slice(0,MAX_PLAYER_PURSUITS).map(({bot})=>bot.id));
}

// Rules use only the virtual arena and item state. Reserve at most one item per
// contestant, favouring an existing reachable choice over tiny distance changes.
function pickupOwners(bots,pickups,arena){
 const available=pickups.filter(p=>!p.collected&&gap(p,arena.center)<arena.radius-3);
 const owners=new Map();
 const nominees=[];
 for(let i=0;i<bots.length;i++){
  const bot=bots[i],profile=bot.role==='duo-ally'?DUO_PROFILE:profiles[i%profiles.length];
  if(bot.health<=0||!needsSupply(bot)||inZoneTransition(bot,profile,arena))continue;
  for(const p of available){
   if(p.id===bot.skipPickup||!canTake(bot,p)||!samePickupLevel(bot,p))continue;
   const d=gap(bot,p);
   if(d<=profile.scan)nominees.push({bot,p,score:d-(bot.goal?.type==='pickup'&&bot.goal.point.id===p.id?2.5:0),i});
  }
 }
 nominees.sort((a,b)=>a.score-b.score||a.i-b.i);
 const claimed=new Set();
 for(const {bot,p} of nominees)if(!claimed.has(bot.id)&&!owners.has(p.id)){
  owners.set(p.id,bot.id);claimed.add(bot.id);
 }
 return owners;
}
const samePickupLevel=(bot,p)=>!Number.isFinite(bot.y)||!Number.isFinite(p.y)||Math.abs(p.y-bot.y)<=2.6;
function inZoneTransition(bot,profile,arena){
 // Scale both thresholds during the final close. A constant 6 m inset
 // would otherwise trap every contestant in return mode in the 5 m ring.
 // Leave extra time for a winding street or slower recovery pace.
 const reserve=(bot.runner?.tired?2:0)+(bot.runner?.route?.points||bot.wallRun?1.5:0);
 const pad=6+(arena.shrinkSpeed??0)*((profile.zoneLead??0)+reserve);
 const padding=Math.min(pad,arena.radius*.25)+(bot.zoneCommitted?Math.min(3.5,arena.radius*.12):0);
 if(gap(bot,arena.center)>arena.radius-padding)return true;
 // Account for the far side of a moving circle before a long run.
 // A tired runner or one currently following a bend needs a longer lead.
 if(arena.outlook&&arena.radius>20&&arena.outlook.radius<arena.radius){
  const extra=2+(profile.zoneLead??0)+reserve;
  const release=bot.zoneCommitted?Math.min(4.5,arena.outlook.radius*.16):0;
  if(gap(bot,arena.outlook)>arena.outlook.radius-Math.min(extra,arena.outlook.radius*.2)-release)return true;
 }
 // The ring also translates. Start a little earlier on the receding edge.
 return !!arena.future&&gap(bot,arena.future)>arena.future.radius-Math.min(4,arena.future.radius*.16);
}
function zoneGoal(bot,arena,index){
 // Project inside the shrinking ring along the entrant's current bearing,
 // not all the way to the same point in the middle. A stalled route changes
 // bearing before another attempt, without moving the bot through scenery.
 const {center,radius}=arena;
 const direct=Math.atan2(bot.z-center.z,bot.x-center.x);
 const angle=direct+((index%5)-2)*.11+(bot.zoneRepath??0)*(bot.side===1?-.44:.44);
 const inner=radius*(radius<20?.38:.53);
 return {x:center.x+Math.cos(angle)*inner,z:center.z+Math.sin(angle)*inner};
}
export function chooseRoyaleGoal(bot,profile,arena,pickups,others,index,owners){
 if(inZoneTransition(bot,profile,arena))return {type:'zone',point:zoneGoal(bot,arena,index)};
 let item=null,best=Infinity;
 if(needsSupply(bot))for(const p of pickups){
  if(p.collected||!canTake(bot,p)||p.id===bot.skipPickup||!samePickupLevel(bot,p))continue;
  if(owners?.has(p.id)&&owners.get(p.id)!==bot.id)continue;
  const d=gap(bot,p),score=d-(owners?.get(p.id)===bot.id?profile.scan:0);
  if(d<=profile.scan&&score<best&&gap(p,arena.center)<arena.radius-3){best=score;item=p;}
 }
 if(item)return {type:'pickup',point:item};
 let target=null;best=profile.engage;
 for(const other of others){
  if(other.id===bot.id||other.id===bot.skipContest||other.health<=0)continue;
  const d=gap(bot,other),score=d-(other.id===bot.contestId?3:0);
  if(d<profile.engage&&score<best&&gap(other,arena.center)<arena.radius){best=score;target=other;}
 }
 if(target&&!needsSupply(bot)&&!bot.reloadEnd)return {type:'contest',point:target};
 const angle=index*2.399963+(bot.turn??0)*.78,range=arena.radius*(profile.patrol??(.28+(index%4)*.13));
 return {type:'roam',point:{x:arena.center.x+Math.cos(angle)*range,z:arena.center.z+Math.sin(angle)*range}};
}
export class RoyaleMatch3D{
 constructor(sim,anchor,{seatCount=30,avatars=[],openingSeconds=DEFAULT_OPENING_SECONDS,zoneSeed,mode='solo'}={}){
  this.relays=new RoyaleRelays();
  this.compass=new RingCompass();
  this.routes=new EntrantRoutes();
  this.entries=new RingEntries();
  this.footTraffic=new FootTraffic();
  this.link=mode==='duo'?new DuoLink():null;
  this.buddyTrail=mode==='duo'?new BuddyTrail():null;
  this.sim=sim;this.mode=mode==='duo'?'duo':'solo';this.ally=null;this.center={x:anchor.x,z:anchor.z};this.avatars=avatars;
  const seed=Number.isFinite(zoneSeed)?zoneSeed:Math.floor(Math.random()*0x100000000);
  this.finale=planFinale(sim.world,this.center,seed);
  this.time=0;this.acc=0;this.result=null;this.winnerId=null;this.playerExit=null;this.bots=[];this.playerTagTimes=[];this.allyCueUntil=0;this.allyCueReadyAt=0;
  const opening=Number.isFinite(openingSeconds)?Math.min(12,Math.max(0,openingSeconds)):DEFAULT_OPENING_SECONDS;
  const n=Math.min(29,Math.max(0,(Number.isFinite(seatCount)?Math.trunc(seatCount):30)-1));
  // At most 30 entrants in either mode. Reserve one existing seat for the
  // companion even if the dropsite's immediate terrain needs a wider fallback.
  const vehicles=sim.cars?.()??[];
  const includeAlly=this.mode==='duo'&&n>=2;
  for(let i=0;i<n;i++){
   const ally=includeAlly&&!this.ally;
   const point=(ally?duoNearbyPoint(sim.world,anchor,vehicles):null)??findStartPoint(sim.world,anchor,this.bots,i,vehicles);
   if(!point)continue;
   const bot={...point,id:ally?ROYALE_DUO_ALLY_ID:'royale-player-'+(i+1),kind:ROYALE_ACTOR_KIND,
    role:ally?'duo-ally':'contestant',avatarId:avatars.length?avatars[this.bots.length%avatars.length]:undefined,
    runner:createRunner(seed,i),royaleExertion:'rest',royaleIntent:'roam',royaleStamina:100,
    motion:'idle',heading:0,speed:0,health:100,weapon:null,downUntil:0,turn:0,nextTag:0,goal:null,side:i%2,
    start:point,openingUntil:opening>0?opening+(i%5)*1.2:0,
    rivalReadyAt:Math.min(opening,1.65+(i%5)*.30)};
   this.bots.push(bot);
   if(ally)this.ally=bot;
  }
  sim.state.npcs=this.bots;
  this.trail=new RoyaleTrail(sim,this.zone(),this.ally);
  if(!this.bots.some(b=>b!==this.ally)||this.mode==='duo'&&!this.ally)this.result='No valid opponent spawn points';
 }
 step(dt){
  const {sim,bots}=this,p=sim.player;
  if(this.result||!p||!Number.isFinite(dt)||dt<=0)return;
  if(this.mode==='duo'&&p.health<=0){
   const survivors=bots.filter(b=>b.health>0);
   this.winnerId=survivors.length===1&&survivors[0]!==this.ally?survivors[0].id:null;
   this.result='You were eliminated';
   return;
  }
  this.acc+=Math.min(.10,dt);
  if(this.acc<.12)return;
  const elapsed=this.acc;this.acc=0;this.time+=elapsed;
  const {x,z,radius}=this.zone(),center={x,z},arena={center,radius,shrinkSpeed:this.time>=INITIAL_ZONE_WAIT&&radius>this.finale.radius?ZONE_SHRINK_PER_SECOND:
   hasShowdown(this.finale)&&this.time>=SHOWDOWN_AT&&radius>SHOWDOWN_RADIUS?SHOWDOWN_RATE:0};
  arena.future=zoneProgress(this.center,this.finale,this.time+3.5);
  arena.outlook=zoneProgress(this.center,this.finale,this.time+8);
  if(gap(p,center)>radius-cueMargin(radius))this.allyCueUntil=0;
  this.buddyTrail?.record(sim,this.time);
  const localMotion=this.footTraffic.sample(bots,sim,elapsed);
  // Only the existing isolated preview's entities participate.
  const actors=[...bots,p],rivals=this.ally?bots.filter(b=>b!==this.ally):bots;const floor=sim.world;
  for(const b of bots){
   if(b.health>0)reactToHit(b,this.time);
   if(this.time>=(b.retryPickupAt??0))b.skipPickup=null;
   if(this.time>=(b.retryContestAt??0))b.skipContest=null;
  }
  const pickups=(sim.state.pickups??[]).filter(p=>!p.expiresAt||p.expiresAt>sim.state.elapsed);
  const owners=pickupOwners(bots,pickups,arena),claimants=new Set(owners.values());
  const tags=new Map();
  let cars;
  while(this.playerTagTimes.length&&this.time-this.playerTagTimes[0]>=PLAYER_RECOVERY_WINDOW)this.playerTagTimes.shift();
  const playerTagSources=[];
  const playerPursuits=reservePlayerPursuits(rivals,p,sim.body,arena,this.time);
  for(let i=0;i<bots.length;i++){
   const b=bots[i],isAlly=b===this.ally,profile=isAlly?DUO_PROFILE:profiles[i%profiles.length];
   b.royaleGlance=0;b.royaleNavigation=null;
   if(isAlly){
    b.royaleAid=null;
    b.royalePulse=Math.max(0,(b.royalePulse??0)-elapsed);
   }
   if(b.health<=0){b.speed=0;b.motion='idle';b.royaleExertion='rest';b.anim='idle';continue;}
   startRunnerTick(b,elapsed);
   b.speed=0;b.motion='idle';b.anim='idle';
   // The city was built for exploration: some drop pockets have no nearby
   // pickups. Give stranded entrants a standard game item after a brief search.
   if(!b.weapon&&this.time>=3.25+(i%5)*.48+(claimants.has(b.id)?1.25:0)){equipEntrant(b,FALLBACK_ITEM);b.nextTag=this.time+.55;}
   const style=prepareMagazine(b,sim,this.time);
   // The 3D round starts at touchdown: hold off the immediate chase. Each
   // entrant explores its own spawn area, with a staggered end to this phase.
   const opening=this.time<b.openingUntil;
   let goal=chooseRoyaleGoal(b,profile,arena,pickups,[],i,owners);
   const resetting=resetAfterContest(b,arena,this.time,elapsed);
   if(!resetting&&this.time>=b.rivalReadyAt&&goal.type==='roam'&&!needsSupply(b)){
    // Let the city come alive before Turi's touchdown protection expires.
    const nearby=isAlly?rivals:opening?bots:actors;
    const seen=awareness(b,profile,arena,nearby,p,sim.body,floor,()=>cars??=sim.cars(),this.time,i,playerPursuits.has(b.id));
    if(seen){
     const actor=seen.actor,actorY=actor===p?sim.body.y:actor.y;
     // Use a fresh contact only within the existing arcade scoring range.
     const distance=gap(b,actor);
     const near=distance<style.reach&&Math.abs(actorY-b.y)<=SIGHT_LEVEL_GAP&&
      (actor!==p||sim.body.grounded&&(distance<TAG_RANGE||playerPursuits.has(b.id)))&&
      floor.clear(raised(b),raised(actor,actorY),cars??=sim.cars());
     if(near){
      goal={type:'contest',point:actor};
      // A live contact supersedes a stale scan but cannot track through cover.
      Object.assign(seen.point,{x:actor.x,y:actorY,z:actor.z});
      seen.expires=this.time+SIGHT_MEMORY;
     }else if(!b.reloadEnd&&gap(b,seen.point)>1.9)goal={type:'search',point:seen.point};
     else b.observed=null;
    }
   }
   if(goal.type==='roam'&&!isAlly&&!resetting&&!b.alertId&&!b.retreat&&!b.reloadEnd&&b.weapon===FALLBACK_ITEM)
    goal=nearbyUpgrade(b,pickups,owners,arena,this.time,floor,()=>cars??=sim.cars())??goal;
   const called=isAlly&&p.health>0&&this.time<this.allyCueUntil&&goal.type!=='zone';
   if(isAlly&&p.health>0&&goal.type!=='zone'){
    const traffic=()=>cars??=sim.cars();
    const rendezvous=this.link.relayGoal(b,localMotion,this.relays.view,arena,floor,traffic,this.time);
    const checkpoint=this.buddyTrail.follow(b,p,arena,rendezvous,called,
     localMotion.active&&Math.abs(localMotion.y-b.y)<1.2
      ?step=>floor.clear(raised(b),raised(step===p?localMotion:step),traffic())
      :undefined);
    if(goal.type==='roam'||b.runner.regroup){
     const acknowledge=b.royalePulse>.3&&!called&&localMotion.active&&Math.hypot(localMotion.vx,localMotion.vz)<.8&&
      gap(b,p)<9&&Math.abs(localMotion.y-b.y)<1.2&&floor.clear(raised(b),raised(localMotion),traffic());
     const follow=rendezvous??this.link.insideGoal(b,localMotion,arena,floor,traffic,this.time)??
      this.link.stairGoal(b,localMotion,arena,floor,traffic)??
      (acknowledge?{type:'buddy',point:{x:b.x,z:b.z},wait:true}:buddyGoal(b,p,arena,floor,checkpoint,localMotion,traffic));
     if(follow){goal=follow;if(called)b.retreat=null;}
    }
   }
   if(opening&&this.time<OPENING_EXPLORE_SECONDS&&goal.type==='roam'){
    const angle=i*2.399963+b.turn*.94;
    goal={type:'roam',point:{x:b.start.x+Math.cos(angle)*6,z:b.start.z+Math.sin(angle)*6}};
   }else if(goal.type==='roam'){
    goal=exploreGoal(b,profile,arena,floor,this.time);
   }
   b.zoneCommitted=goal.type==='zone';
   if(!b.zoneCommitted){
    b.zoneRepath=0;b.runner.entry=null;
   }else{
    goal.point=this.entries.choose(b,goal.point,arena,floor,()=>cars??=sim.cars(),this.time);
   }
   const lostPoints=b.previousHealth!==undefined?b.health<=b.previousHealth-TAG_POINTS/2:!!b.alertId;
   b.previousHealth=b.health;
   if(goal.type==='zone'||this.time>=(b.retreatUntil??0))b.retreat=null;
   const pressured=lostPoints&&(b.health<58||b.runner.tired);
   if(goal.type==='contest'&&(pressured||b.reloadEnd)&&!b.retreat&&this.time>=(b.nextRetreat??0)){
    b.nextRetreat=this.time+4+i%3*.35;
    const opponent=goal.point;
    b.retreat=retreatPoint(floor,b,opponent,opponent===p?sim.body.y:opponent.y,arena,cars??=sim.cars());
    if(b.retreat){
     b.retreatUntil=Math.max(this.time+1.65,b.reloadEnd||0);
     b.retreat.threat=raised(opponent,opponent===p?sim.body.y:opponent.y);
    }
   }
   // An energy loss reads as a pause, not an instantaneous counter-score.
   // A bot already moving toward a zone or hiding spot keeps moving.
   if(lostPoints&&this.time>=(b.flinchReadyAt??0)){
    // Consecutive contacts still score, but do not restart the reaction
    // forever and deny a surviving opponent any opportunity to respond.
    b.flinchReadyAt=this.time+1.65;
    b.recoverUntil=Math.max(b.recoverUntil??0,this.time+(b.alertId ? .38 : .24+(i%3)*.06));
   }
   if(b.retreat)goal={type:'retreat',point:b.retreat};
   if(isAlly&&!goal.stairs)this.link.stairs=null;
   b.goal=goal;
   b.royaleNavigation=goal.navigation??null;
   if(isAlly)b.royaleAid=goal.aid??null;
   const {point,type}=goal,d=gap(b,point);
   b.royaleIntent=goal.resting||resetting&&type==='roam'?'recover':type==='buddy'&&b.runner.regroup?'regroup':type;
   if(goal.resting)b.royaleExertion='recover';
   const nextOpponent=type==='contest'?point.id:null;
   b.contestId=nextOpponent;
   const inRange=type==='contest'&&(!isAlly||point!==p)&&d<style.reach&&point.health>0&&(point!==p||sim.body.grounded);
   const visible=inRange; // Fresh sightline was checked when this contest goal was picked.
   const recovering=!!b.reloadEnd||this.time<(b.recoverUntil??0);
   if(b.reloadEnd)b.anim='reload';
   if(visible&&recovering)b.royaleExertion='recover';
   if(!visible||recovering)b.aimTarget=null;
   else if(b.aimTarget!==point.id){
    // No instant score after emerging, changing opponent or regain of sight.
    b.aimTarget=point.id;
    b.aimReadyAt=this.time+.36+(i%4)*.07+style.prepare;
   }
   if(type==='pickup'&&d<1.55&&!point.collected&&Math.abs((point.y??b.y)-b.y)<1.3){
    // Range alone cannot collect a cache on the other side of a fence.
    if(floor.clear(raised(b),raised(point,point.y??b.y),cars??=sim.cars())){
     if(point.kind==='ammo'){b.reserve+=point.ammo;point.ammo=0;}
     else equipEntrant(b,point.weapon,point.ammo);
     point.collected=true;point.collectedBy=b.id;b.nextTag=this.time+.55;
    }else{b.skipPickup=point.id;b.retryPickupAt=this.time+4;}
   }else if(visible){
    const facing=Math.atan2(point.x-b.x,point.z-b.z);
    face(b,facing,elapsed);
    // Match the existing animation set: lower the stance after a score,
    // then show the same visible preparation cue before the next attempt.
    const targetY=point===p?sim.body.y:point.y;
    b.aimPitch=Math.atan2(targetY-b.y-.34,Math.max(.9,d));
    b.anim=b.reloadEnd?'reload':recovering?'idle':'aim';
    const facingError=Math.abs(Math.atan2(Math.sin(facing-b.heading),Math.cos(facing-b.heading)));
    if(!recovering&&this.time>=Math.max(b.nextTag,b.aimReadyAt)&&facingError<.42&&
       (point!==p||this.playerTagTimes.length<MAX_TURI_TAGS_PER_WINDOW)&&
       commitTag(sim,b,point,targetY,cars??=sim.cars(),this.time)){
     b.nextTag=this.time+profile.delay*style.cadence;
     b.shiftUntil=this.time+.68;
     b.side=1-b.side;
     b.recoverUntil=this.time+.30+(i%4)*.055;
     if(point===p){this.playerTagTimes.push(this.time);playerTagSources.push(b);}
     const loss=tags.get(point);
     // Keep simultaneous scores commutative. Remember the nearest visible
     // source for a new perception check on the following decision.
     if(!loss)tags.set(point,{points:TAG_POINTS,d,source:b.id});
     else {
      loss.points+=TAG_POINTS;
      if(d<loss.d){loss.d=d;loss.source=b.id;}
     }
    }else if(!b.reloadEnd){
     stepAside(b,point,arena,floor,cars??=sim.cars(),actors,this.time,elapsed,style);
    }
   }else if(d<(type==='retreat'?.55:type==='zone'?Math.min(1.9,radius*.1):type==='buddy'?(goal.stopDistance??(goal.pace ? .22 : .85)):1.9)&&type!=='contest'&&type!=='pickup'){
    // Hold the reached game position until the retreat window ends.
    if(type!=='retreat'){
     if(type==='buddy'&&goal.wait)face(b,Math.atan2(p.x-b.x,p.z-b.z),elapsed);
     if(type==='roam'&&!goal.resting)b.turn=(b.turn+1)%16;
    }
    else {
     const opponent=point.coverTargetId?actors.find(actor=>actor.id===point.coverTargetId):null;
     if(opponent?.health>0&&!floor.clear(raised(b),point.threat,cars??=sim.cars()))b.anim='cover';
    }
   }else{
    const goalKey=goal.stairs?'stairs':type==='contest'||type==='pickup'||type==='search'?type+':'+point.id:type;
    if(b.goalKey!==goalKey){b.wallRun=null;b.goalKey=goalKey;b.blocked=0;b.detour=0;b.escapeUntil=0;}
    const x0=b.x,z0=b.z;
    const waypoint=this.routes.waypoint(b,point,goalKey,this.time,floor,()=>cars??=sim.cars());
    if(waypoint===b){b.royaleExertion='rest';b.royaleNavigation='route';continue;}
    if(waypoint)b.royaleNavigation='route';
    const destination=waypoint??point;
    const {effort,stride:desired}=runnerPace(b,profile,type,waypoint?gap(b,destination):d,this.time,elapsed,opening&&this.time<OPENING_EXPLORE_SECONDS);
    // Adapt to a walking teammate instead of sprinting and stopping every other tick.
    const paced=goal.pace&&!waypoint?Math.min(desired,(goal.pace+Math.max(0,d-1))*elapsed):desired;
    const {heading,stride}=this.footTraffic.plan(i,destination,paced,floor,()=>cars??=sim.cars());
    const inbound=type==='zone'||type==='buddy'||!!waypoint;
    cars??=sim.cars();
    const q=inbound&&!(this.time<b.escapeUntil)
      ?travelToRing(floor,b,destination,stride,this.time,bots,heading,cars)
      :moveToward(floor,b,destination,stride,this.time,heading,cars);
    // Never turn a world correction, bad height or unsafe cue into a stride.
    const distance=gap(q,b);
    const valid=distance<=stride+.04&&Math.abs(q.y-b.y)<=1.2&&
     !(called&&type==='buddy'&&gap(q,center)>radius-Math.min(2,cueMargin(radius)));
    const moved=valid?distance:0;
    const travelAngle=Math.atan2(q.x-x0,q.z-z0);
    // An abrupt reversal from a moving gait plants the feet for one
    // decision. Keep moving through ordinary curves and gentle detours.
    if(moved>.06&&b.runner.lastSpeed>.8&&type!=='retreat'&&Math.cos(travelAngle-b.heading)<-.53){
     face(b,travelAngle,elapsed);
     b.royaleNavigation='pivot';
     continue;
    }
    const progressed=valid&&(gap(b,destination)-gap(q,destination)>stride*.12||
     inbound&&b.wallRun&&moved>stride*.4||this.time<(b.escapeUntil??0)&&moved>stride*.18);
    b.blocked=progressed?0:(b.blocked??0)+1;
    if(moved>.015){
     b.x=q.x;b.z=q.z;b.y=q.y;face(b,travelAngle,elapsed);
     b.speed=moved/elapsed;b.motion='walk';b.royaleExertion=goal.pace&&b.speed<2.5&&effort!=='recover'?'walk':effort;
     b.anim=(effort==='run'||effort==='burst')&&b.speed>2.5?'run':'walk';
    }
    if(b.blocked===4&&type!=='buddy')b.escapeUntil=this.time+.54;
    if(b.blocked>=9){
     if(type==='pickup'){b.skipPickup=point.id;b.retryPickupAt=this.time+4;}
     else if(type==='contest'||type==='search'){b.skipContest=point.id;b.retryContestAt=this.time+2.2;b.observed=null;}
     else if(type==='roam'){
      b.turn=(b.turn+1)%16;
      b.runner.lastStop=b.runner.waypoint;
      b.runner.waypoint=null;
     }
     else if(type==='buddy')b.buddyTurn=((b.buddyTurn??0)+1)%9;
     else if(type==='retreat')b.retreat=null;
     else {b.zoneRepath=((b.zoneRepath??0)+1)%6;b.side=1-(b.side??0);}
     b.blocked=0;b.detour=0;
    }
   }
  }
  // Expose only a decisive opponent tag, not losses due to the arena or other causes.
  const armor=playerArmor(p);
  const eliminationPoints=p.health+armor;
  if(p.health>0&&playerTagSources.length*TAG_POINTS>=eliminationPoints){
   this.onPlayerEliminatedBy?.(playerTagSources[Math.ceil(eliminationPoints/TAG_POINTS)-1]);
  }
  for(const actor of actors)if(actor.health>0){
   const zoneLoss=gap(actor,center)>radius?18*elapsed:0;
   const hit=tags.get(actor),tagLoss=hit?.points??0;
   if(hit&&actor!==p){
    actor.royaleHitBy=hit.source;
    actor.hitUntil=(sim.state.elapsed??this.time)+.38;
   }
   const absorbed=actor===p?Math.min(armor,tagLoss):0;
   if(absorbed>0)p.armor=armor-absorbed;
   const nextHealth=Math.max(0,actor.health-tagLoss+absorbed-zoneLoss);
   if(actor===p&&nextHealth<=0)this.playerExit=tagLoss-absorbed>=actor.health?'rival':zoneLoss>0?'zone':null;
   actor.health=nextHealth;
  }
  const living=actors.filter(a=>a.health>0);
  if(this.mode==='duo'&&p.health<=0){
   // Continue no further after local elimination, even if the ally survives.
   const lastRival=living.length===1&&living[0]!==this.ally?living[0]:null;
   this.winnerId=lastRival?.id??null;
   this.result='You were eliminated';
  }else if(this.mode==='duo'&&!rivals.some(r=>r.health>0)){
   this.winnerId=p.id;this.result='You win';
  }else if(living.length<=1){
   const winner=living[0];
   this.winnerId=winner?.id??null;
   this.result=!winner?'Draw':winner===p?'You win':`AI player ${winner.id.split('-').at(-1)} wins`;
  }else if(this.time>=ROUND_LIMIT){this.result='Time limit · draw';}
  if(!this.result&&p.health>0){
   const ringAt=at=>zoneProgress(this.center,this.finale,at);
   const previousShares=this.relays.shared;
   this.relays.step(sim,this.ally,this.time,elapsed,ringAt);
   if(this.ally&&this.relays.shared>previousShares)this.ally.royalePulse=1;
   const future=ringAt(Math.min(ROUND_LIMIT,this.time+EDGE_LOOKAHEAD));
   // Use the live ring for re-entry and the approaching ring while safe.
   this.compass.step(sim,gap(p,center)>radius?{x,z,radius}:gap(p,future)>future.radius?future:null,this.time);
  }
  this.trail.step(sim,{x,z,radius},this.time,this.relays.count,!!this.result||p.health<=0,this.ally);
 }
 cueAlly(){
  if(!this.allyCueState()?.canCall)return false;
  this.allyCueUntil=this.time+DUO_CUE_DURATION;
  this.allyCueReadyAt=this.time+DUO_CUE_COOLDOWN;
  return true;
 }
 allyCueState(){
  if(!this.ally)return null;
  const p=this.sim.player,ring=this.zone(),cooldown=Math.max(0,this.allyCueReadyAt-this.time);
  const available=!this.result&&this.ally.health>0&&p.health>0&&gap(p,ring)<=ring.radius-cueMargin(ring.radius);
  return {canCall:available&&cooldown===0,active:available&&this.time<this.allyCueUntil,cooldown};
 }
 zone(){return zoneProgress(this.center,this.finale,this.time);}
 zoneBrief(){
  const current=this.zone();
  const stop=INITIAL_ZONE_WAIT+(OPENING_RADIUS-this.finale.radius)/ZONE_SHRINK_PER_SECOND;
  const showdown=hasShowdown(this.finale);
  const phase=this.time<INITIAL_ZONE_WAIT?'waiting':this.time<stop?'closing':
   !showdown?'final':this.time<SHOWDOWN_AT?'showdown-wait':'showdown';
  const showdownEnd=SHOWDOWN_AT+(FINAL_RADIUS-SHOWDOWN_RADIUS)/SHOWDOWN_RATE;
  const next=phase==='waiting'?INITIAL_ZONE_WAIT:phase==='closing'?stop:
   phase==='showdown-wait'?SHOWDOWN_AT:phase==='showdown'?showdownEnd:this.time;
  // Nested rings give a unique deadline at this position, including
  // the pause before showdown. The estimate assumes the player stands still.
  const outside=gap(this.sim.player,current)>current.radius;
  let cutoff=null;
  if(!outside){
   let lo=this.time,hi=Math.min(ROUND_LIMIT,this.time+EDGE_LOOKAHEAD);
   const reached=t=>{const r=zoneProgress(this.center,this.finale,t);return gap(this.sim.player,r)>r.radius;};
   if(reached(hi)){
    for(let i=0;i<9;i++){const t=(lo+hi)/2;if(reached(t))hi=t;else lo=t;}
    cutoff=Math.max(1,Math.ceil(lo-this.time));
   }
  }
  return {phase,cutoff,seconds:Math.max(0,Math.ceil(next-this.time)),
   final:{...this.finale,...(phase.startsWith('showdown')?{radius:SHOWDOWN_RADIUS}:{})},
   outside,roundSeconds:Math.max(0,Math.ceil(ROUND_LIMIT-this.time)),
   walk:!this.result&&(outside||cutoff)?this.compass.read(this.sim):null};
 }
 snapshot(){
  const p=this.sim.player,ally=this.ally,opponentsRemaining=this.bots.filter(b=>b!==ally&&b.health>0).length;
  // An elimination can land between two match ticks, just before the runtime pauses.
  if(this.result||p.health<=0)this.trail.step(this.sim,this.zone(),this.time,this.relays.count,true,this.ally);
  return {trail:this.trail.view,relay:this.relays.view,relayCount:this.relays.count,relayShares:this.relays.shared,
   mode:this.mode,remaining:opponentsRemaining+Number(p.health>0)+Number(!!ally&&ally.health>0),
   opponentsRemaining,ally:ally?{id:ally.id,health:ally.health,x:ally.x,z:ally.z,y:ally.y,
    intent:ally.royaleIntent,effort:ally.royaleExertion,stamina:ally.royaleStamina,navigation:ally.royaleNavigation,
    aid:ally.royaleAid??null,pulse:ally.royalePulse??0,
    blocked:ally.blocked>=2||!!ally.goal?.resting&&ally.goal.type==='buddy'}:null,allyCue:this.allyCueState(),
   result:this.result,winnerId:this.winnerId,playerEliminated:p.health<=0,playerExit:this.playerExit,elapsed:this.time};
 }
}
