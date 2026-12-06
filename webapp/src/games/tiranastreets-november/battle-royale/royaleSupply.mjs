import {reserveCapacity} from '../shared/ammunition.mjs';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
// Local arcade reward only. The handoff neither changes saves nor credits currency.
const KINDS=Object.freeze({
 standard:Object.freeze({name:'standard',at:60,arrival:3.2,lifetime:16,health:30,armor:24,carrier:'plane',cache:'gear'}),
 bonus:Object.freeze({name:'bonus',at:42,arrival:2.6,lifetime:10,health:20,armor:18,carrier:'helicopter',cache:'medical'}),
 opening:Object.freeze({name:'bonus',at:24,arrival:2.8,lifetime:13,health:24,armor:12,carrier:'plane',cache:'medical'}),
 finale:Object.freeze({name:'standard',at:80,arrival:2.8,lifetime:9,health:22,armor:16,carrier:'helicopter',cache:'gear'})
});
const finite=Number.isFinite;
const SUPPLY_GEAR=['polyPistol01Attack','polySmg01Attack','polyShotgun01Attack'];
function gearGrant(player){
 const inventory=player.inventory;
 if(!inventory)return null;
 for(const id of SUPPLY_GEAR){
  const gear=WEAPON_BY_ID.get(id);
  if(gear&&!Object.hasOwn(inventory,id))return {id,ammo:gear.magazine,reserve:gear.magazine*2};
 }
 for(const id of [player.weapon,...SUPPLY_GEAR]){
  if(!id||!Object.hasOwn(inventory,id))continue;
  const gear=WEAPON_BY_ID.get(id),slot=inventory[id],capacity=reserveCapacity(gear);
  if(capacity&&slot&&finite(slot.reserve)&&slot.reserve<capacity)
   return {id,reserve:Math.min(capacity,slot.reserve+gear.magazine*2)};
 }
 return null;
}
const groundPos=(world,terrain,x,z)=>{
 const base=terrain(x,z);
 if(!finite(base))return null;
 const floor=world.surface(x,z,base+1);
 if(!finite(floor)||Math.abs(floor-base)>.85)return null;
 const head={x,y:floor+.06,z};
 if(!world.clearance(head,1.8,.42))return null;
 const safe={...head};
 return !world.move(safe,0,0,1.8,.28)&&Math.hypot(safe.x-x,safe.z-z)<.08?{x,y:floor,z}:null;
};
export class RoyaleSupply {
 site=null; tried=false; status='idle';
 constructor(kind='standard'){this.kind=Object.hasOwn(KINDS,kind)?KINDS[kind]:KINDS.standard;}
 step(time,zone,roads,world,terrain,player,previous=[]){
  if(this.site&&this.status!=='claimed'&&this.status!=='expired'){
   if(time>=this.site.at+this.kind.arrival+this.kind.lifetime||Math.hypot(this.site.x-zone.x,this.site.z-zone.z)>zone.radius-2)this.status='expired';
   else this.status=time>=this.site.at+this.kind.arrival?'ready':'incoming';
  }
  if(this.tried||time<this.kind.at||zone.radius<18)return;
  // Evaluate the city roads once at expiry-free activation, not in the frame loop.
  this.tried=true;
  if(time>=this.kind.at+2)return;
  const preferred=zone.radius*(this.kind.name==='bonus'?.49:.33),candidates=[];
  for(const {a,b,w,tunnel,walk,bridge,layer} of roads){
   if(w<4||tunnel||bridge||walk||layer>0)continue;
   if(Math.min(a[0],b[0])-zone.x>zone.radius||zone.x-Math.max(a[0],b[0])>zone.radius||
      Math.min(a[1],b[1])-zone.z>zone.radius||zone.z-Math.max(a[1],b[1])>zone.radius)continue;
   const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   if(len<3)continue;
   const u=Math.max(.12,Math.min(.88,((zone.x-a[0])*dx+(zone.z-a[1])*dz)/(len*len)));
   for(const offset of [0,.25,-.25]){
    const t=Math.max(.12,Math.min(.88,u+offset));
    const x=a[0]+dx*t,z=a[1]+dz*t,d=Math.hypot(x-zone.x,z-zone.z);
    if(d>zone.radius*.58)continue;
    const away=Math.hypot(x-player.x,z-player.z);
    candidates.push({x,z,score:Math.abs(d-preferred)+Math.max(0,12-away)});
   }
  }
  candidates.sort((a,b)=>a.score-b.score);
  // Some playable blocks have pedestrian courts but no wide road in the
  // smaller ring. Probe a bounded grid after roads, under the same checks.
  const court=[];
  for(const r of [preferred,zone.radius*.16,zone.radius*.48,0]){
   for(let i=0;i<(r?12:1);i++){
    const angle=i*Math.PI/6;
    const x=zone.x+Math.cos(angle)*r,z=zone.z+Math.sin(angle)*r;
    court.push({x,z,score:Math.max(0,12-Math.hypot(x-player.x,z-player.z))});
   }
  }
  court.sort((a,b)=>a.score-b.score);
  for(const {x,z} of [...candidates.slice(0,96),...court]){
   if(previous.some(p=>Math.hypot(x-p.x,z-p.z)<11))continue;
   const pos=groundPos(world,terrain,x,z);if(!pos)continue;
   // Reject decks and roofs above the open ground beneath a falling prop.
   if(Math.abs(world.surface(x,z,pos.y+14)-pos.y)>.65)continue;
   const neighbor=[[-1.5,0],[1.5,0],[0,-1.5],[0,1.5]].filter(([dx,dz])=>{
    const next=groundPos(world,terrain,x+dx,z+dz);
    return next&&Math.abs(next.y-pos.y)<.55&&world.clear(
     {x,y:pos.y+.65,z},{x:next.x,y:next.y+.65,z:next.z},[]);
   });
   if(neighbor.length<2)continue;
   this.site={...pos,at:time};this.status='incoming';return;
  }
 }
 canClaim(player,body){
  const s=this.site;
  return !!s&&this.status==='ready'&&player.health>0&&body.grounded&&!player.carId&&!player.aircraftId&&
   Math.hypot(s.x-player.x,s.z-player.z)<2.4&&Math.abs(s.y-body.y)<1.1;
 }
 claim(player,body){
  if(!this.canClaim(player,body))return false;
  const grant=this.kind.cache==='gear'?gearGrant(player):null;
  if(player.health>=100&&(player.armor||0)>=100&&!grant)return false;
  if(grant){
   const {id,ammo,reserve}=grant;
   if(ammo!==undefined)player.inventory[id]={ammo,reserve};
   else player.inventory[id].reserve=reserve;
  }
  player.health=Math.min(100,player.health+this.kind.health);
  player.armor=Math.min(100,Math.max(0,player.armor||0)+this.kind.armor);
  this.status='claimed';return true;
 }
 view(time,player,body){
  if(!this.site||this.status==='expired'||this.status==='claimed')return undefined;
  return {...this.site,kind:this.kind.name,status:this.status,seconds:this.status==='incoming'?Math.max(0,Math.ceil(this.site.at+this.kind.arrival-time)):Math.max(0,Math.ceil(this.site.at+this.kind.arrival+this.kind.lifetime-time)),
   elevation:this.status==='incoming'?Math.max(0,13*(1-(time-this.site.at)/this.kind.arrival)):0,
   cache:this.kind.cache,carrier:this.kind.carrier,
   flyby:this.status==='incoming'?Math.min(1,Math.max(0,(time-this.site.at)/this.kind.arrival)):undefined,
   canClaim:this.canClaim(player,body)&&(player.health<100||(player.armor||0)<100||
    (this.kind.cache==='gear'&&!!gearGrant(player)))};
 }
}

/** Arcade recovery cases are attached only to generated, walkable game routes. */
const CARE_RADIUS=2.4, REVEAL_RADIUS=9, TOP_MARGIN=.3, CAP=40;
const CARDINAL=[[1,0],[0,1],[-1,0],[0,-1]];
const FLAT_SAMPLES=[[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7]];
const within=(p,q,r)=>(p.x-q.x)**2+(p.z-q.z)**2<r*r;
const supportedRoof=(world,p)=>FLAT_SAMPLES.every(([dx,dz])=>{
 const x=p.x+dx,z=p.z+dz;
 return Math.abs(world.surface(x,z,p.y+TOP_MARGIN)-p.y)<.12&&world.clearance({x,y:p.y+.03,z},1.8,.42);
});
export class RoyaleRoofRecovery {
 #sites;
 #opened=new Set();
 #zone;
 #world;
 step(zone,world,terrain){
  this.#zone=zone;
  this.#world=world;
  if(this.#sites)return;
  this.#sites=[];
  const seen=new Set();
  for(const {id,roof,start} of world.royaleRoofStairs??[]){
   if(this.#sites.length>=CAP)break;
   if(!id||seen.has(id)||!roof||!start||![roof.x,roof.y,roof.z,start.x,start.z].every(finite))continue;
   const dx=roof.x-start.x,dz=roof.z-start.z,d=Math.hypot(dx,dz);
   const offsets=d>0?[[dx/d,dz/d],...CARDINAL]:CARDINAL;
   const site=offsets.map(([ux,uz])=>({x:roof.x+ux*2.6,z:roof.z+uz*2.6,y:roof.y,id})).find(p=>
    p.y>terrain(p.x,p.z)+3.5&&supportedRoof(world,p)&&!this.#sites.some(q=>within(p,q,4)&&Math.abs(p.y-q.y)<1));
   if(site){this.#sites.push(site);seen.add(id);}
  }
 }
 find(player,body,radius){
  if(!this.#zone||!body.grounded||player.health<=0||player.carId||player.aircraftId)return undefined;
  let nearest, distance=radius*radius;
  for(const p of this.#sites??[]){
   const d=(p.x-player.x)**2+(p.z-player.z)**2;
   if(d>=distance||this.#opened.has(p.id)||Math.abs(p.y-body.y)>.6||
      !within(p,this.#zone,Math.max(0,this.#zone.radius-2)))continue;
   nearest=p;distance=d;
  }
  return nearest;
 }
 claim(player,body){
  if(player.health>=100&&(player.armor||0)>=100)return false;
  const p=this.find(player,body,CARE_RADIUS);
  if(!p||!supportedRoof(this.#world,p))return false;
  player.health=Math.min(100,player.health+24);
  player.armor=Math.min(100,Math.max(0,player.armor||0)+12);
  this.#opened.add(p.id);return true;
 }
 view(player,body){
  const p=this.find(player,body,REVEAL_RADIUS);
  if(!p)return undefined;
  return {x:p.x,y:p.y,z:p.z,kind:'roof',status:'ready',seconds:0,elevation:0,
   canClaim:within(p,player,CARE_RADIUS)&&(player.health<100||(player.armor||0)<100)&&supportedRoof(this.#world,p)};
 }
}

/** Bounded, distinct time windows; landed caches never respawn. */
export class RoyaleSupplySequence {
 #air=['opening','bonus','standard','finale'].map(kind=>new RoyaleSupply(kind));
 #landed=[];
 #roof=new RoyaleRoofRecovery();
 step(...args){
  for(const drop of this.#air){
   const before=drop.site;
   drop.step(...args,this.#landed);
   if(!before&&drop.site)this.#landed.push(drop.site);
  }
  this.#roof.step(args[1],args[3],args[4]);
 }
 claim(player,body){return this.#roof.claim(player,body)||this.#air.some(drop=>drop.claim(player,body));}
 view(time,player,body){
  const roof=this.#roof.view(player,body);
  if(roof?.canClaim)return roof;
  for(const drop of this.#air){
   const view=drop.view(time,player,body);
   if(view)return view;
  }
  return roof;
 }
}
