// Per-entrant movement and route choices. No wall clock, shared random stream
// or dependence on how often the renderer presents an actor.
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const turn=2.3999632297;

export function createRunner(seed,slot){
 let state=(seed^Math.imul(slot+1,0x9e3779b9))>>>0;
 const sample=()=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/0x100000000;
 };
 return {
  pace:.94+.12*sample(),heading:sample()*Math.PI*2,
  recovery:11+sample()*4,threshold:14+sample()*9,
  stride:1.05+sample()*.72,rest:.62+sample()*.58,
  stamina:100,tired:false,restUntil:0,burstUntil:0,nextBurst:0,
  waypoint:null,visit:0,lastStop:null,regroup:false,
  focusLimit:4+sample()*2.1,focusId:null,focused:0,resetUntil:0
 };
}

// Charge for actual displacement rather than input. A blocked avatar doesn't
// spend a sprint and the slower recovery pace has a separate release threshold.
export function startRunnerTick(bot,dt){
 const r=bot.runner;
 if(bot.royaleExertion==='burst'||bot.royaleExertion==='run')
  r.stamina=Math.max(0,r.stamina-bot.speed*dt*(bot.royaleExertion==='burst'?3.2:2.05));
 else r.stamina=Math.min(100,r.stamina+dt*r.recovery*(bot.speed>.1?.43:1));
 if(r.stamina<=r.threshold){r.tired=true;r.burstUntil=0;}
 else if(r.stamina>=58)r.tired=false;
 bot.royaleStamina=r.stamina;
 bot.royaleExertion=r.tired?'recover':'rest';
 r.lastSpeed=bot.speed;
}

// Break up long stationary pairs while the arena still has room to explore.
// This only yields a turn. It never grants a score, health or immunity.
export function resetAfterContest(bot,arena,now,elapsed){
 const r=bot.runner;
 if(arena.radius<=15){r.resetUntil=0;return false;}
 if(r.resetUntil>now)return true;
 const id=bot.contestId??null;
 r.focused=id&&id===r.focusId?r.focused+elapsed:0;
 r.focusId=id;
 if(r.focused<r.focusLimit)return false;
 r.focused=0;
 r.focusId=null;
 r.waypoint=null;
 r.resetUntil=now+.8+r.rest;
 bot.observed=null;
 return true;
}

export function runnerPace(bot,profile,goal,distance,now,elapsed,early){
 const r=bot.runner;
 const urgent=goal==='zone'||goal==='retreat'||goal==='buddy'&&r.regroup;
 const run=urgent||goal==='search'&&distance>5&&profile.id!=='survivor'||
  goal==='roam'&&!early&&profile.id==='sprinter';
 if(!run)r.burstUntil=0;
 if(urgent&&distance>6&&!r.tired&&r.stamina>55&&now>=r.nextBurst){
  r.burstUntil=now+r.stride;
  r.nextBurst=r.burstUntil+3+r.rest;
 }
 const burst=urgent&&distance>3&&now<r.burstUntil;
 const effort=r.tired?'recover':burst?'burst':run?'run':'walk';
 const cruise=goal==='roam'?(early?.64:.82):1;
 const factor=r.tired?(urgent?.94:.76):burst?1.47:run?1.16:cruise;
 // Ease in from a standing pose, but always respect the cap of the new gait.
 const speed=goal==='retreat'?profile.pace*1.16:Math.min(profile.pace*r.pace*factor,r.lastSpeed+elapsed*19);
 return {effort,stride:Math.min(distance,speed*elapsed)};
}

// Keep a chosen destination while it is still useful. Sample a small fan of
// public park/street positions and avoid returning to the same corner.
export function exploreGoal(bot,profile,arena,world,now){
 const r=bot.runner;
 const {center,radius}=arena;
 let stop=r.waypoint;
 if(stop&&(now>=stop.until||stop.turn!==bot.turn||
    !stop.failed&&(gap(bot,stop)<1.9||gap(stop,center)>radius*.84))){
  r.lastStop=stop;
  stop=r.waypoint=null;
 }
 if(r.restUntil>now||r.tired&&r.stamina<r.threshold+5&&gap(bot,center)<radius*.65){
  if(now>=r.restUntil)r.restUntil=now+r.rest;
  return {type:'roam',point:{x:bot.x,z:bot.z},resting:true};
 }
 if(!stop){
  const angle=r.heading+turn*(++r.visit);
  const band=clamp(profile.patrol+.12*Math.sin(angle*3),.2,.72);
  // Use the personal band for direction. Walking to the opposite side of
  // a large ring before the stop expires is often impossible. Leave time
  // for bends, pivots and the slower pace of a tired runner.
  const seconds=5.5+r.stride*2;
  const reach=seconds*profile.pace*r.pace*(r.tired?.55:.68);
  for(let k=0;k<3;k++){
   const a=angle+turn*k;
   const dx=center.x+Math.cos(a)*radius*band-bot.x,dz=center.z+Math.sin(a)*radius*band-bot.z;
   const distance=Math.hypot(dx,dz);
   if(distance<1.95)continue;
   // The last two candidates also try shorter walks on a cluttered block.
   const scale=Math.min(1,reach*(1-k*.25)/distance);
   const x=bot.x+dx*scale,z=bot.z+dz*scale;
   if(Math.hypot(x-center.x,z-center.z)>radius*.84)continue;
   if(r.lastStop&&!r.lastStop.failed&&Math.hypot(x-r.lastStop.x,z-r.lastStop.z)<Math.min(5,radius*.5))continue;
   const y=world.surface(x,z,-Infinity);
   if(!Number.isFinite(y)||!world.clearance({x,z,y:y+.08},1.78,.36))continue;
   stop={x,z,turn:bot.turn,until:now+seconds};
   break;
  }
  // Back off for one tick group on a fully obstructed map.
  if(!stop)stop={x:bot.x,z:bot.z,turn:bot.turn,until:now+.7,failed:true};
  r.waypoint=stop;
 }
 return {type:'roam',point:stop,resting:!!stop.failed};
}

// A Duo partner remembers only the teammate's recent on-foot path. It can
// rejoin after a corner without cutting through buildings, cars or floors.
export class BuddyTrail{
 #steps=[];
 #prior=null;
 #latestUntil=0;

 record(sim,now){
  const {player:p,body}=sim;
  const valid=body.grounded&&!p.carId&&!p.aircraftId&&p.health>0&&
   Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(body.y);
  if(!valid||this.#prior&&(gap(p,this.#prior)>4||Math.abs(body.y-this.#prior.y)>1.1)){
   this.#steps.length=0;
   this.#prior=null;
   this.#latestUntil=0;
  }
  if(!valid)return;
  if(!this.#prior||gap(p,this.#prior)>=1.25){
   this.#prior={x:p.x,z:p.z,y:body.y,until:now+6};
   this.#steps.push(this.#prior);
  }
  while(this.#steps.length&&(this.#steps.length>18||this.#steps[0].until<now))this.#steps.shift();
 }

 follow(ally,player,arena,rendezvous,called,canJoin){
  const r=ally.runner;
  const d=gap(ally,player);
  const available=gap(player,arena.center)<=arena.radius-Math.min(6,arena.radius*.25);
  r.regroup=!!rendezvous||available&&(called||d>(r.regroup?6:player.health<40?10:17));
  // At a nearby corner, retrace the walk even without a call. Keep the
  // normal pace and priorities, and finish an already checked detour.
  if(rendezvous||!available||this.#steps.length<3||!r.regroup&&d>7)return null;
  if(r.route?.key==='meet'&&r.route.points)return null;
  if(d<=7&&(!canJoin||canJoin(player)))return null;
  let checks=0;
  for(let j=this.#steps.length-1;j>=0;j--){
   const step=this.#steps[j],distance=gap(ally,step);
   // Each sample has the same lifetime. Don't turn back to an older
   // footprint as the current bend comes within a stride.
   if(step.until<this.#latestUntil)break;
   if(distance>(d<=7?4.5:5.5)||distance<.22||Math.abs(ally.y-step.y)>=1.2||
      gap(step,player)<=2||gap(step,arena.center)>=arena.radius-1)continue;
   if(!canJoin||canJoin(step)){
    this.#latestUntil=step.until;
    return step;
   }
   if(++checks===3)break;
  }
  return null;
 }
}
