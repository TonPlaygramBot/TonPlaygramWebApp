// Local arcade reward only. The handoff neither changes saves nor credits currency.
const KINDS=Object.freeze({
 standard:Object.freeze({name:'standard',at:60,arrival:3.2,lifetime:16,health:30,armor:24}),
 bonus:Object.freeze({name:'bonus',at:42,arrival:2.6,lifetime:10,health:20,armor:18})
});
const finite=Number.isFinite;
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
 constructor(kind='standard'){this.kind=kind==='bonus'?KINDS.bonus:KINDS.standard;}
 step(time,zone,roads,world,terrain,player){
  if(this.site&&this.status!=='claimed'&&this.status!=='expired'){
   if(time>=this.site.at+this.kind.arrival+this.kind.lifetime||Math.hypot(this.site.x-zone.x,this.site.z-zone.z)>zone.radius-2)this.status='expired';
   else this.status=time>=this.site.at+this.kind.arrival?'ready':'incoming';
  }
  if(this.tried||time<this.kind.at||zone.radius<18)return;
  // Evaluate the city roads once at expiry-free activation, not in the frame loop.
  this.tried=true;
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
   const pos=groundPos(world,terrain,x,z);if(!pos)continue;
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
  if(player.health>=100&&(player.armor||0)>=100)return false;
  player.health=Math.min(100,player.health+this.kind.health);
  player.armor=Math.min(100,Math.max(0,player.armor||0)+this.kind.armor);
  this.status='claimed';return true;
 }
 view(time,player,body){
  if(!this.site||this.status==='expired'||this.status==='claimed')return undefined;
  return {...this.site,kind:this.kind.name,status:this.status,seconds:this.status==='incoming'?Math.max(0,Math.ceil(this.site.at+this.kind.arrival-time)):Math.max(0,Math.ceil(this.site.at+this.kind.arrival+this.kind.lifetime-time)),
   elevation:this.status==='incoming'?Math.max(0,13*(1-(time-this.site.at)/this.kind.arrival)):0,
   canClaim:this.canClaim(player,body)&&(player.health<100||(player.armor||0)<100)};
 }
}

/** Distinct time windows; neither cache can be claimed or respawn after closing. */
export class RoyaleSupplySequence {
 #regular=new RoyaleSupply();
 #bonus=new RoyaleSupply('bonus');
 step(...args){this.#regular.step(...args);this.#bonus.step(...args);}
 claim(player,body){return this.#bonus.claim(player,body)||this.#regular.claim(player,body);}
 view(time,player,body){return this.#regular.view(time,player,body)??this.#bonus.view(time,player,body);}
}
