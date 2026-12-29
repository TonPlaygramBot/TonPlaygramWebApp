import {HYDROGRAPHY} from '../../tirana-environment/hydrography.mjs';
import {WORLD} from '../shared/centralWorld.mjs';
import {LANA_SOLO_WATER_LEVEL,lanaCraftAnchors} from '../lanaWatercraftLayout.mjs';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cross=(ax,az,bx,bz)=>ax*bz-az*bx;
const path=HYDROGRAPHY.paths.find(p=>p.lana&&p.id==='733080610');
const anchors=lanaCraftAnchors(HYDROGRAPHY.paths);
const buildReach=(line,width,roads)=>{
  let length=0;
  const segments=line.slice(1).map((b,i)=>{
    const a=line[i],dx=b[0]-a[0],dz=b[1]-a[1],size=Math.hypot(dx,dz);
    const s={a,dx:dx/size,dz:dz/size,size,start:length};length+=size;return s;
  });
  function project(x,z) {
    let best=null;
    for(const {a,dx,dz,size,start} of segments){
      const t=clamp((x-a[0])*dx+(z-a[1])*dz,0,size),rx=x-a[0]-t*dx,rz=z-a[1]-t*dz,d2=rx*rx+rz*rz;
      if(!best||d2<best.d2)best={along:start+t,offset:rx*dz-rz*dx,d2};
    }
    return best;
  }
  function at(along,offset){
    const s=segments.find(v=>along<v.start+v.size)||segments.at(-1),t=along-s.start;
    return {x:s.a[0]+s.dx*t+s.dz*offset,z:s.a[1]+s.dz*t-s.dx*offset,heading:Math.atan2(-s.dx,-s.dz)};
  }
  const home=anchors[1]&&project(anchors[1].x,anchors[1].z);
  if(!home)return null;
  // Only the continuous, visible reach containing the existing moored craft.
  // All mapped deck centreline crossings bound navigation, with room for the hull.
  let min=4,max=length-4;
  for(const s of segments)for(const r of roads){
    if(!r.bridge)continue;
    const rx=r.a[0]-s.a[0],rz=r.a[1]-s.a[1],dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1];
    const d=cross(s.dx,s.dz,dx,dz);
    if(Math.abs(d)<.01)continue;
    const t=cross(rx,rz,dx,dz)/d,u=cross(rx,rz,s.dx,s.dz)/d;
    if(t<0||t>s.size||u<0||u>1)continue;
    const position=s.start+t,clearance=Math.max(7,r.w/2+4);
    if(position<home.along)min=Math.max(min,position+clearance);
    else max=Math.min(max,position-clearance);
  }
  if(max-min<40)return null;
  return Object.freeze({min,max,halfWidth:width/2-1.15,project,at});
};
export const LANA_REACH=path&&buildReach(path.line,path.width,WORLD.roads);
export const LANA_JET_SKI_DOCKS=Object.freeze(LANA_REACH?anchors.map((a,index)=>{
  const {along}=LANA_REACH.project(a.x,a.z);
  // The old 11.45 m offset intersects a solid along all three landings.
  // Use the clear pedestrian strip beyond the bank fixtures, preserving
  // each hull's position, the channel limits and the normal clearance test.
  return Object.freeze({id:'lana-ski:'+index,index,along,homeX:a.x,homeZ:a.z,
    ...LANA_REACH.at(along,15),heading:a.yaw+Math.PI});
}):[]);
export const LANA_SKI_Y=LANA_SOLO_WATER_LEVEL;
const endpoint=(q,r)=>q.along<=r.min+.015||q.along>=r.max-.015;
export function stepLanaJetSki(craft,command,dt,reach=LANA_REACH){
  if(!reach||!Number.isFinite(dt)||dt<=0)return craft;
  const seconds=Math.min(dt,.05),steer=clamp(command.x||0,-1,1),throttle=clamp(command.y||0,-1,1);
  craft.speed=command.brake?craft.speed*Math.exp(-7*seconds):clamp(
    (craft.speed+throttle*(throttle<0?4:7.5)*seconds)*Math.exp(-(throttle?.43:1.9)*seconds),-3.2,12);
  const turn=steer*(.63+.65*Math.min(1,Math.abs(craft.speed)/5))*(craft.speed<-.25?-1:1);
  craft.heading-=turn*seconds;
  craft.roll+=(-steer*Math.min(1,Math.abs(craft.speed)/9)*.24-craft.roll)*Math.min(1,seconds*7);
  const nextX=craft.x-Math.sin(craft.heading)*craft.speed*seconds, nextZ=craft.z-Math.cos(craft.heading)*craft.speed*seconds;
  const q=reach.project(nextX,nextZ),along=clamp(q.along,reach.min,reach.max),offset=clamp(q.offset,-reach.halfWidth,reach.halfWidth);
  if(along!==q.along||offset!==q.offset||endpoint(q,reach)){
    const fixed=reach.at(along,offset);craft.x=fixed.x;craft.z=fixed.z;craft.speed*=Math.exp(-9*seconds);
  }else{craft.x=nextX;craft.z=nextZ;}
  return craft;
}
export class LanaJetSki {
  constructor(sim){this.sim=sim;this.current=null;}
  boardable(dock){
    const {player:p,body:b,mission,world}=this.sim;
    if(!dock||this.current||mission.type!=='free'||p.aircraftId||p.carId||p.arrest||p.health<=0||!b.grounded||b.crouched||b.action||distance(p,dock)>3.7)return false;
    const y=world.surface(dock.x,dock.z,0);
    return !this.sim.access?.travel&&!this.sim.access?.parachute.open&&Math.abs(b.y-y)<1.45&&
      world.clearance({...dock,y:y+.08},1.78,.36)&&!this.sim.cars().some(c=>distance(c,dock)<2.15);
  }
  board(id){
    const dock=LANA_JET_SKI_DOCKS.find(d=>d.id===id);
    if(!this.boardable(dock))return false;
    const {player:p,body:b}=this.sim;
    this.current={dock,x:dock.homeX,z:dock.homeZ,heading:dock.heading,speed:0,roll:0};
    b.aim=false;b.guard=false;b.sprint=false;b.focus=null;b.pitch=0;
    this.align();
    return true;
  }
  landing(){
    const dock=this.current?.dock;
    if(!dock)return null;
    const world=this.sim.world,y=world.surface(dock.x,dock.z,0)+.08;
    return {...dock,y};
  }
  exitReason(){
    if(!this.current)return 'Jet ski nuk është i disponueshëm';
    if(Math.abs(this.current.speed)>1)return 'Freno para se të zbresësh';
    const p=this.current,d=p.dock;
    if(distance(p,{x:d.homeX,z:d.homeZ})>6)return 'Kthehu te pika ku hipën';
    const landing=this.landing();
    if(!this.sim.world.clearance(landing,1.78,.36))return 'Zbritja është e bllokuar';
    // A car stopped across the upper bank may occupy the otherwise clear exit.
    if(this.sim.cars().some(c=>distance(c,landing)<2.15))return 'Zbritja është e bllokuar';
    return '';
  }
  exit(){
    if(this.exitReason())return false;
    this.returnToBank();return true;
  }
  returnToBank(){
    if(!this.current)return false;
    const {player:p,body:b}=this.sim,landing=this.landing();
    this.current=null;
    Object.assign(p,{x:landing.x,z:landing.z,speed:0,heading:landing.heading});
    Object.assign(b,{y:landing.y,yaw:landing.heading,pitch:0,vy:0,vx:0,vz:0,grounded:true,interaction:'free',focus:null});
    return true;
  }
  step(dt){
    if(!this.current)return;
    const craft=this.current,prior={x:craft.x,z:craft.z};
    stepLanaJetSki(craft,this.sim.intent,dt);
    if(LANA_JET_SKI_DOCKS.some(d=>d!==craft.dock&&distance(craft,{x:d.homeX,z:d.homeZ})<2.05)){
      craft.x=prior.x;craft.z=prior.z;craft.speed*=Math.exp(-12*Math.min(dt,.05));
    }
    this.align();
  }
  returnRoute(){
    const craft=this.current;
    if(!craft)return [];
    const start=LANA_REACH.project(craft.x,craft.z).along,end=craft.dock.along,steps=Math.ceil(Math.abs(end-start)/14);
    const route=[{x:craft.x,z:craft.z}];
    for(let i=1;i<steps;i++)route.push(LANA_REACH.at(start+(end-start)*i/steps,0));
    route.push({x:craft.dock.homeX,z:craft.dock.homeZ});
    return route;
  }
  align(){
    const c=this.current,{player:p,body:b}=this.sim;
    Object.assign(p,{x:c.x,z:c.z,heading:c.heading,speed:c.speed});
    Object.assign(b,{y:LANA_SKI_Y+.49,vy:0,vx:0,vz:0,grounded:false,interaction:'watercraft',aim:false});
  }
}
