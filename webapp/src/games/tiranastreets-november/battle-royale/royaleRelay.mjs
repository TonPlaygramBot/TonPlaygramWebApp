// Match-only pulse beacons. All clocks come from the existing round step.
// A successful route probe must finish inside the ring at *expiry*, too.
import {walkSegment} from './royaleWalk.mjs';
const windows=[[6,23],[30,50],[57,77]];
const offsets=[0,.55,-.55,1.15,-1.15,1.57,-1.57,2.3,-2.3,Math.PI];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const onFoot=sim=>sim.body.grounded&&!sim.player.carId&&!sim.player.aircraftId;
const inside=(q,zone,buffer=0)=>distance(q,zone)<=zone.radius-buffer;
const raise=q=>({x:q.x,y:q.y+1,z:q.z});
const DURATION=1.5;
export const RELAY_RADIUS=2.25;

function candidate(sim,slot,index,zone){
 const angle=Math.atan2(zone.z-sim.player.z,zone.x-sim.player.x)+offsets[index%offsets.length]*(slot===1?-1:1);
 const travel=(index<offsets.length?[16,14,11]:[9,8,7])[slot];
 const q={x:sim.player.x,y:sim.body.y,z:sim.player.z};
 if(!inside({x:q.x+Math.cos(angle)*travel,z:q.z+Math.sin(angle)*travel},zone,RELAY_RADIUS))return null;
 return {q,left:travel,dx:Math.cos(angle),dz:Math.sin(angle)};
}

// Spread swept route validation over ticks. Stop at discontinuous ground,
// ceilings, walls and vehicles. A blocked route never moves the real player.
function advanceProbe(sim,probe,zone){
 const {world}=sim,{q,dx,dz}=probe;
 const length=Math.min(probe.left,2.5);
 const cars=sim.cars();
 if(!walkSegment(world,q,length*dx,length*dz,cars))return false;
 probe.left-=length;
 if(probe.left>0)return true;
 return inside(q,zone,RELAY_RADIUS)&&!cars.some(c=>distance(c,q)<2.6);
}

export function canShareRelay(ally,site,world,cars){
 return distance(ally,site)<=7&&Math.abs(ally.y-site.y)<1.2&&world.clear(raise(ally),raise(site),cars);
}

function recover(actor,amount){
 const before=actor.health;
 actor.health=Math.min(100,before+amount);
 return actor.health-before;
}

export class RoyaleRelays {
 count=0;
 shared=0;
 slot=-1;
 view=null;
 step(sim,ally,now,dt,closeZone){
  const player=sim.player;
  const slot=windows.findIndex(([from,to])=>from<=now&&now<to);
  if(slot!==this.slot){
   this.slot=slot;
   this.probe=null;this.site=null;this.charge=0;this.index=0;this.claimed=false;this.view=null;
   this.until=slot<0?0:windows[slot][1];
   this.target=slot<0?null:closeZone(this.until);
  }
  if(slot<0||player.health<=0)return;
  if(this.claimed){
   if(now>=this.dismissAt)this.view=null;
   return;
  }
  if(!this.site){
   if(!onFoot(sim)||this.until-now<4)return;
   if(!this.probe){
    if(this.index>=offsets.length*2){
     if(now<this.retryAt)return;
     this.index=0;
    }
    this.probe=candidate(sim,slot,this.index++,this.target);
    this.retryAt=now+1;
   }
   if(!this.probe)return;
   if(!advanceProbe(sim,this.probe,this.target)){this.probe=null;return;}
   if(this.probe.left>0)return;
   this.site={...this.probe.q};
  }
  const site=this.site,dist=distance(player,site),body={x:player.x,y:sim.body.y,z:player.z};
  const inRange=dist<=RELAY_RADIUS&&Math.abs(body.y-site.y)<1.1&&onFoot(sim)&&
    sim.world.clear(raise(body),raise(site),sim.cars());
  this.charge=inRange?Math.min(DURATION,this.charge+dt):0;
  const view={...site,stage:slot+1,seconds:Math.ceil(this.until-now),meters:Math.ceil(dist),
   progress:this.charge/DURATION,near:inRange,claimed:false,health:0,armor:0,ally:0};
  // Show eligibility only while the player is charging. Use exactly the
  // same level and clear-path result at award time, without a second ray.
  const sharing=inRange&&ally?.health>0&&ally.health<100;
  if(sharing)view.shareReady=canShareRelay(ally,site,sim.world,sim.cars());
  this.view=view;
  if(this.charge<DURATION)return;
  this.claimed=true;this.count++;this.dismissAt=now+2.5;
  const amount=15+slot*5;
  view.claimed=true;
  view.health=recover(player,amount);
  const armor=Number.isFinite(player.armor)?player.armor:0;
  view.armor=Math.max(0,Math.min(100-armor,amount-view.health));
  if(view.armor)player.armor=armor+view.armor;
  if(view.shareReady){
   view.ally=recover(ally,amount);
   if(view.ally>0)this.shared++;
  }
 }
}
