import {entrantStep,vehicleBlocksStep} from './royaleFooting.mjs';
import {ReturnRoute} from './royaleReturnRoute.mjs';

// A short-lived tangent follows the same side of a wall around a corner.
// Recomputing this angle relative to a receding goal made bots ping-pong.
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function separateHeading(bot,heading,neighbors){
 const x=Math.cos(heading),z=Math.sin(heading);
 let steer=0;
 // Yield only to entrants ahead at the same level. Offsetting the heading
 // keeps separation within the original step and the swept movement rules.
 for(const other of neighbors){
  if(other===bot||other.health<=0||Math.abs(other.y-bot.y)>1.1)continue;
  const dx=other.x-bot.x,dz=other.z-bot.z;
  if(Math.abs(dx)>1.6||Math.abs(dz)>1.6||dx*x+dz*z<0)continue;
  const separation=dx*x+dz*z,side=dx*z-dz*x;
  if(separation>=1.6||Math.abs(side)>=.85)continue;
  const sign=side===0?1:Math.sign(side);
  steer+=sign*(1-separation/1.6)*(1-Math.abs(side)/.85);
 }
 return heading+Math.max(-.75,Math.min(.75,steer));
}

export function travelToRing(floor,bot,goal,stride,now,neighbors,plannedHeading,cars){
 const d=gap(bot,goal),heading=Math.atan2(goal.z-bot.z,goal.x-bot.x);
 const angle=plannedHeading??separateHeading(bot,heading,neighbors);
 const contact=cars?.length?{}:null;
 const straight=entrantStep(floor,bot,angle,stride,cars,contact);
 // A blocked diagonal slide can appear to make progress but moves back
 // along the obstruction. Leave the tangent only on a clear stride.
 const freeStride=Math.hypot(bot.x+Math.cos(angle)*stride-straight.x,bot.z+Math.sin(angle)*stride-straight.z)<.035;
 if(freeStride&&d-gap(straight,goal)>Math.min(d,stride)*.35){
  bot.wallRun=null;
  return straight;
 }
 const tangent=bot.wallRun;
 if(tangent&&now<tangent.expires){
  const q=entrantStep(floor,bot,tangent.angle,stride,cars);
  if(gap(bot,q)>stride*.4)return q;
 }
 const side=bot.side?1:-1;
 // A turn perpendicular to the goal can send a runner straight back into
 // an angled car. Follow its actual edge toward the goal when possible,
 // otherwise take the nearer corner. Break symmetric ties by runner side.
 if(contact?.axis!==undefined){
  const delta=contact.axis-heading,progress=Math.cos(delta);
  const turn=Math.abs(progress)>.12?Math.sign(progress):
   Math.abs(contact.offset)>.15?Math.sign(contact.offset):side*Math.sign(Math.sin(delta));
  const along=contact.axis+(turn<0?Math.PI:0);
  const q=entrantStep(floor,bot,along,stride,cars);
  if(gap(bot,q)>stride*.4){
   bot.wallRun={angle:along,expires:now+2.6};
   return q;
  }
 }
 for(const turn of [side,-side]){
  const angle=heading+turn*Math.PI/2;
  const q=entrantStep(floor,bot,angle,stride,cars);
  if(gap(bot,q)<=stride*.4)continue;
  bot.wallRun={angle,expires:now+2.6};
  return q;
 }
 bot.wallRun=null;
 return straight;
}

// Fixed roster order let the first few blocked runners repeatedly exhaust
// the budget. A map keeps requests in arrival order while their timestamps
// refresh. Expire inactive requests without reordering the simulation.
class ProbeOrder{
 #waiting=new Map();
 claim(runner,now,busy){
  if(!busy){
   for(const [next,last] of this.#waiting){
    if(now-last>.30){this.#waiting.delete(next);continue;}
    if(next!==runner)busy=true;
    break;
   }
  }
  if(busy){
   this.#waiting.set(runner,now);
   return false;
  }
  this.#waiting.delete(runner);
  return true;
 }
}

// Reuse the same checked street segments as the player's ring compass, only
// when repeated tangent steering has failed. One entrant may advance a plan
// per match update, sharing four candidate edges across the whole roster.
const simulationClock=()=>0;
const STALL_DELAY=1.7,RETRY_DELAY=.65;
export class EntrantRoutes{
 #order=new ProbeOrder();
 active=null;
 attempts=0;
 completed=0;
 lastAdvance=-1;

 releaseMeeting(bot){
  const r=bot.runner;
  if(r.route?.key!=='meet')return;
  if(this.active?.state===r.route)this.active=null;
  r.route=null;
  // A cancelled call must not delay the next ring return.
  r.probeAfter=0;
 }

 // Progress is measured against the current bend. A useful detour can
 // temporarily take the runner farther away from the final destination.
 #follow(bot,state,now,world,cars,d){
  const points=state.points;
  // Cutting a bend short by even a few centimetres can leave the next
  // stride on the wrong side of a narrow opening.
  const tolerance=state.key==='meet'&&points.length>1 ? .025 : .32;
  if(gap(bot,points[0])<tolerance&&Math.abs(bot.y-points[0].y)<.35){
   points.shift();
   state.hopBest=Infinity;
  }
  if(points.length&&now<state.until){
   const next=points[0],distance=gap(bot,next);
   if(distance<state.hopBest-.15){
    state.hopBest=distance;
    state.hopAt=now;
   }
   if(distance>=tolerance&&distance<3.2&&now-state.hopAt<1&&!vehicleBlocksStep(world,bot,next,cars()))return next;
   // A vehicle can move onto an otherwise valid bend. Give ordinary
   // steering a short chance to clear it before rejoining the probe queue.
   bot.wallRun=null;
   bot.runner.probeAfter=state.checkAt=now+RETRY_DELAY;
  }else state.checkAt=now+STALL_DELAY;
  state.best=d;
  state.points=null;
  return null;
 }

 waypoint(bot,goal,key,now,world,cars,meeting){
  const r=bot.runner;
  const d=gap(bot,goal);
  let state=r.route;
  if(!state||state.key!==key||gap(goal,state.goal)>3||Math.abs(bot.y-state.level)>1.2){
   r.route=state={key,goal:{x:goal.x,z:goal.z},level:bot.y,best:d,checkAt:meeting?now:now+STALL_DELAY,points:null};
  }
  // A call lasts only a few seconds. Use the shared queue immediately
  // for a known obstruction and release a path if the opening closes.
  if(meeting&&state.points&&(!state.points.every(meeting.safe)||!meeting.arrived(state.points.at(-1)))){
   state.points=null;
   bot.wallRun=null;
   r.probeAfter=state.checkAt=now+RETRY_DELAY;
  }
  if(state.points)return this.#follow(bot,state,now,world,cars,d);
  if(!meeting&&d<state.best-.5){state.best=d;state.checkAt=now+STALL_DELAY;}
  if(this.active&&now-this.active.last>.3)this.active=null;
  if(this.active?.state!==state){
   if(now<state.checkAt||!meeting&&d<2.7||now<(r.probeAfter??0))return null;
   if(!this.#order.claim(r,now,this.active!==null||this.lastAdvance===now))return null;
   const origin={x:bot.x,y:bot.y,z:bot.z};
   const target={x:goal.x,z:goal.z,radius:3};
   this.active={state,plan:new ReturnRoute(origin,target,now,bot.side?1:-1),last:now};
   r.probeAfter=now+4;
  }
  if(this.lastAdvance===now)return bot;
  const {plan}=this.active;
  if(!plan.current(bot,goal,now)||now-plan.time>1.25){
   this.active=null;
   return null;
  }
  this.active.last=this.lastAdvance=now;
  const before=plan.attempts;
  // The plan is limited by operations and match seconds. Renderer frame
  // jitter and processor speed should not change the route a seed takes.
  const blocked=meeting?(floor,from,to,traffic)=>!meeting.safe(to)||vehicleBlocksStep(floor,from,to,traffic):vehicleBlocksStep;
  const route=plan.advanceNodes(world,bot,plan.goal,cars(),simulationClock,blocked,meeting?.arrived);
  this.attempts+=plan.attempts-before;
  if(route&&(!meeting||route.every(meeting.safe))){
   state.points=route.map(({x,y,z})=>({x,y,z}));
   state.hopBest=Infinity;
   state.until=now+4.5;
   this.active=null;
   bot.wallRun=null;
   bot.escapeUntil=0;
   bot.detour=0;
   const next=this.#follow(bot,state,now,world,cars,d);
   if(next)this.completed++;
   return next;
  }
  if(plan.failed||!plan.queue.length||plan.attempts>=24){
   this.active=null;
   return null;
  }
  // Briefly look around at the actual blocked position, never snap to a node.
  return bot;
 }
}

// A committed runner chooses an entry on a walkable surface inside the
// future ring. Hold that choice while it remains suitable. The local route
// checker can then work on one destination even as the centre translates.
export class RingEntries {
 #order=new ProbeOrder();
 lastCheck=-1;
 choose(bot,requested,arena,world,cars,now){
  const runner=bot.runner,aim=arena.outlook??arena.future??{...arena.center,radius:arena.radius};
  const plan=runner.entry;
  let traffic;
  if(plan&&plan.until>now&&plan.repath===bot.zoneRepath&&
   gap(bot,plan.point)>1.4&&gap(aim,plan.point)<aim.radius-.6&&Math.abs(plan.level-bot.y)<1.2){
   traffic=cars();
   if(!vehicleBlocksStep(world,null,plan.point,traffic))return plan.point;
   runner.entry=null;
  }
  if(arena.radius<8||now<(runner.nextEntry??0))return requested;
  if(!this.#order.claim(runner,now,this.lastCheck===now))return requested;
  // At most one fan per decision across all entrants. The final few metres
  // retain the close-quarters movement and personal spacing rules.
  this.lastCheck=now;
  runner.nextEntry=now+.8;
  const angle=Math.atan2(requested.z-arena.center.z,requested.x-arena.center.x);
  const radius=aim.radius*(aim.radius<20?.38:.54);
  const side=bot.side===1?1:-1;
  let best=null;
  for(const offset of [0,side*.52,-side*.52]){
   const x=aim.x+Math.cos(angle+offset)*radius,z=aim.z+Math.sin(angle+offset)*radius;
   // Use the runner's step height so a deck stays distinct from traffic below.
   const floor=world.surface(x,z,bot.y+.28);
   if(!Number.isFinite(floor)||!world.clearance({x,y:floor+.08,z},1.78,.36))continue;
   const point={x,y:floor,z};
   traffic??=cars();
   if(vehicleBlocksStep(world,null,point,traffic))continue;
   best??=point;
   if(world.clear({x:bot.x,y:bot.y+1,z:bot.z},{x,y:floor+1,z},traffic)){
    best=point;
    break;
   }
  }
  if(best)runner.entry={point:best,until:now+3.4,level:bot.y,repath:bot.zoneRepath};
  return best??requested;
 }
}
