// One optional, match-local plan for the Duo companion. This selects walking
// goals only. Relay charge, eligibility and rewards belong to RoyaleRelays.
import {RELAY_RADIUS,canShareRelay} from './royaleRelay.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const eyes=q=>({x:q.x,y:q.y+1,z:q.z});
// A curb or small enclosed plaza can block every stop on a single arc.
// Keep alternate distances inside the existing shared-recovery radius.
const around=[[0,4],[.87,4],[-.87,4],[Math.PI,4],[0,5.5],[0,2.5]];
const safe=(q,ring,margin)=>gap(q,ring)<=ring.radius-margin;

function groundAt(world,x,z,y){
 const floor=world.surface(x,z,y+.28);
 if(!Number.isFinite(floor)||Math.abs(floor-y)>.55)return null;
 const point={x,z,y:floor+.08};
 return world.clearance(point,1.78,.36)?point:null;
}

export class DuoLink {
 headingTo=null;
 meeting=null;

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
