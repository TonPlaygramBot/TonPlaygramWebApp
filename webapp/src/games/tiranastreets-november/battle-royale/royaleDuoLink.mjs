// One optional, match-local plan for the Duo companion. This selects walking
// goals only. Relay charge, eligibility and rewards belong to RoyaleRelays.
import {RELAY_RADIUS,canShareRelay} from './royaleRelay.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const eyes=q=>({x:q.x,y:q.y+1,z:q.z});
// A curb or small enclosed plaza can block every stop on a single arc.
// Keep alternate distances inside the existing shared-recovery radius.
const around=[[0,4],[.87,4],[-.87,4],[Math.PI,4],[0,5.5],[0,2.5]];
// Some landings face a wall and only open alongside the rail.
const exitTurns=[0,.82,-.82,1.9,-1.9];
const safe=(q,ring,margin)=>gap(q,ring)<=ring.radius-margin;

function groundAt(world,x,z,y){
 const floor=world.surface(x,z,y+.28);
 if(!Number.isFinite(floor)||Math.abs(floor-y)>.55)return null;
 const point={x,z,y:floor+.08};
 return world.clearance(point,1.78,.36)?point:null;
}

// Join a flight already underfoot, including the short landing after a
// corner. A runner on the street underneath must still use the entrance.
function stairLeg(ally,path){
 for(let i=path.length-1;i>0;i--){
  const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
  const t=((ally.x-a.x)*dx+(ally.z-a.z)*dz)/(dx*dx+dz*dz);
  if(t<0||t>1||Math.abs(ally.y-a.y-t*(b.y-a.y))>.8)continue;
  if(Math.hypot(ally.x-a.x-t*dx,ally.z-a.z-t*dz)<.55)return i;
 }
 return 0;
}

export class DuoLink {
 headingTo=null;
 meeting=null;
 stairs=null;

 // Only the existing Royale staircases connect floors. Approach the open
 // end, finish any landing turn, then return to normal shoulder spacing.
 // The regular swept movement still decides every individual step.
 stairGoal(ally,motion,arena,world,cars){
  let plan=this.stairs;
  this.stairs=null;
  const routes=world.royaleRoofStairs;
  if(!motion.active||!routes?.length||!safe(motion,arena.outlook,2))return null;
  const nearExit=p=>Math.abs(p.y-motion.y)<.55&&gap(p,motion)<12;
  const inside=p=>safe(p,arena.outlook,2);
  if(!plan||!nearExit(plan.path.at(-1))){
   if(Math.abs(ally.y-motion.y)<1.2)return null;
   const up=motion.y>ally.y;
   plan=null;
   for(const route of routes){
    const from=up?route.start:route.roof,to=up?route.roof:route.start;
    if(!nearExit(to)||gap(ally,from)>24)continue;
    const path=route.turn?[from,route.turn,to]:[from,to];
    const leg=stairLeg(ally,path);
    if(!leg&&Math.abs(from.y-ally.y)>.55)continue;
    if(!path.every(inside)||!world.clear(eyes(to),eyes(motion),cars()))continue;
    plan={path,leg};
    break;
   }
  }
  if(!plan||!plan.path.every(inside))return null;
  const {path}=plan;
  const point=path[plan.leg];
  if(gap(ally,point)<.1&&Math.abs(ally.y-point.y)<.35)plan.leg++;
  if(plan.leg===path.length)return null;
  this.stairs=plan;
  // When Turi stands at the foot, step clear of the final tread on a
  // checked continuation instead of declaring a meetup in his space.
  const separation=gap(ally,motion);
  if(separation<2.1&&Math.abs(ally.y-motion.y)<.6&&world.clear(eyes(ally),eyes(motion),cars())){
   if(separation>=1.25)return {type:'buddy',point:{x:ally.x,z:ally.z},wait:true};
   const end=path.at(-1),previous=path.at(-2);
   if(end.y<previous.y&&plan.leg===path.length-1){
    const angle=Math.atan2(end.z-previous.z,end.x-previous.x);
    for(const turn of exitTurns){
     const exit=groundAt(world,end.x+2*Math.cos(angle+turn),end.z+2*Math.sin(angle+turn),end.y);
     if(exit&&inside(exit)&&gap(exit,motion)>=1.35&&world.clear(eyes(end),eyes(exit),cars()))
      return {type:'buddy',point:exit,navigation:'trail',stairs:true,stopDistance:.08};
    }
   }
   this.stairs=null;
   return null;
  }
  return {type:'buddy',point:path[plan.leg],navigation:'trail',stairs:true,stopDistance:.08};
 }

 // Start early only on a visible, on-foot approach to the current marker.
 // A short grace period bridges a slow step, never a departure or a lost ray.
 relayGoal(ally,motion,relay,arena,world,cars,now){
  const prior=this.headingTo;
  this.headingTo=null;
  if(!motion.active||!relay||relay.claimed||relay.seconds<=0||ally.health>=100||
    Math.abs(relay.y-motion.y)>=1.1||Math.abs(ally.y-relay.y)>=1.2||
    !safe(relay,arena.future,2))return null;
  const d=gap(motion,relay);
  if(d>15||!world.clear(eyes(motion),eyes(relay),cars()))return null;
  const vx=motion.vx,vz=motion.vz;
  const toward=(relay.x-motion.x)*vx+(relay.z-motion.z)*vz;
  const near=d<=RELAY_RADIUS;
  const closeIn=toward>d*Math.max(.8,Math.hypot(vx,vz)*.84);
  const continuing=prior&&prior.site===relay.stage&&now<prior.until&&toward>=-.1;
  if(!near&&!closeIn&&!continuing)return null;
  this.headingTo={site:relay.stage,until:near||closeIn?now+.58:prior.until};
  // Stop where sharing is possible. No need to run into the player, and
  // never treat the other side of a wall as a successful rendezvous.
  if(canShareRelay(ally,relay,world,cars())&&gap(ally,motion)>1.25)
   return {type:'buddy',point:{x:ally.x,z:ally.z},wait:true,aid:near?'sharing':'ready'};
  const bearing=Math.atan2(ally.z-relay.z,ally.x-relay.x);
  let detour=null;
  for(const [turn,radius] of around){
   const x=relay.x+Math.cos(bearing+turn)*radius,z=relay.z+Math.sin(bearing+turn)*radius;
   const point=groundAt(world,x,z,relay.y);
   if(!point||!safe(point,arena.future,1.8)||gap(point,motion)<1.35||
     !world.clear(eyes(point),eyes(relay),cars()))continue;
   const goal={type:'buddy',point,aid:'joining'};
   // Prefer a direct approach. If every slot needs a bend, the shared
   // route checker can still try the first valid one.
   if(world.clear(eyes(ally),eyes(point),cars()))return goal;
   detour??=goal;
  }
  return detour;
 }

 // Meet the returning player on the safe side of the next closing ring.
 // Keep a checked position through small heading changes, then release it
 // once both can walk together without immediately triggering a return.
 insideGoal(ally,motion,arena,world,cars,now){
  const ring=arena.outlook,prior=this.meeting;
  this.meeting=null;
  if(!motion.active||ring.radius<10)return null;
  const inset=Math.min(7,ring.radius*.24);
  if(safe(motion,ring,inset+(prior?1.6:0)))return null;
  const bearing=Math.atan2(motion.z-ring.z,motion.x-ring.x);
  const desired=ring.radius-inset-2;
  let point=prior?.point;
  if(!point||now>=prior.until||!safe(point,ring,inset)||
      Math.cos(bearing-prior.angle)<.88||ally.blocked>=2){
   point=null;
   for(const turn of [0,.34,-.34]){
    const x=ring.x+Math.cos(bearing+turn)*desired,z=ring.z+Math.sin(bearing+turn)*desired;
    const candidate=groundAt(world,x,z,ally.y);
    if(!candidate)continue;
    point??=candidate;
    if(world.clear(eyes(ally),eyes(candidate),cars())){point=candidate;break;}
   }
   if(!point)return null;
   this.meeting={point,angle:bearing,until:now+2};
  }else this.meeting=prior;
  return {type:'buddy',point,wait:gap(ally,point)<.85,aid:'inside'};
 }
}
