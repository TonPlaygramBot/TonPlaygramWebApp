// Rules for computer entrants inside the private 3D Tirana 27 arcade preview.
// Uses virtual game distances, the existing character controller and pickup state.
const profiles=Object.freeze([
 {id:'collector',pace:3.4,scan:52,engage:19,delay:1.35},
 {id:'explorer',pace:3.9,scan:43,engage:22,delay:1.50},
 {id:'sprinter',pace:4.6,scan:34,engage:25,delay:1.20},
 {id:'survivor',pace:3.6,scan:47,engage:18,delay:1.65}
]);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const ROYALE_ACTOR_KIND='royale-opponent';
export function chooseRoyaleGoal(bot,profile,arena,pickups,others,index){
 if(gap(bot,arena.center)>arena.radius-6)return {type:'zone',point:arena.center};
 let item=null,best=profile.scan;
 if(!bot.weapon)for(const p of pickups){
  if(p.collected||p.kind==='ammo'||p.id===bot.skipPickup)continue;
  const d=gap(bot,p);if(d<best&&gap(p,arena.center)<arena.radius-3){best=d;item=p;}
 }
 if(item)return {type:'pickup',point:item};
 let target=null;best=profile.engage;
 for(const other of others){
  if(other.id===bot.id||other.health<=0)continue;
  const d=gap(bot,other);if(d<best&&gap(other,arena.center)<arena.radius){best=d;target=other;}
 }
 if(target&&bot.weapon)return {type:'contest',point:target};
 const angle=index*2.399963+(bot.turn??0)*.78,range=arena.radius*(.28+(index%4)*.13);
 return {type:'roam',point:{x:arena.center.x+Math.cos(angle)*range,z:arena.center.z+Math.sin(angle)*range}};
}
export class RoyaleMatch3D{
 constructor(sim,anchor,{seatCount=30,avatars=[]}={}){
  this.sim=sim;this.center={x:anchor.x,z:anchor.z};this.avatars=avatars;
  this.time=0;this.acc=0;this.result=null;this.winnerId=null;this.bots=[];
  const n=Math.min(29,Math.max(0,(Number.isFinite(seatCount)?Math.trunc(seatCount):30)-1));
  for(let i=0;i<n;i++){
   let point;
   for(let j=0;j<14&&!point;j++){
    const angle=(i+j*7)*2.399963,r=24+((i*13+j*5)%75),x=anchor.x+Math.cos(angle)*r,z=anchor.z+Math.sin(angle)*r;
    const q={x,z,y:sim.world.surface(x,z,2)+.08};
    if(sim.world.clearance(q,1.78,.36)&&gap(q,anchor)>18&&this.bots.every(b=>gap(b,q)>3))point=q;
   }
   if(!point)continue;
   this.bots.push({...point,id:'royale-player-'+(i+1),kind:ROYALE_ACTOR_KIND,role:'contestant',avatarId:avatars.length?avatars[this.bots.length%avatars.length]:undefined,
    motion:'idle',heading:0,speed:0,health:100,weapon:null,downUntil:0,turn:0,nextTag:0,goal:null});
  }
  sim.state.npcs=this.bots;
  if(!this.bots.length)this.result='No valid opponent spawn points';
 }
 step(dt){
  const {sim,bots,center}=this,p=sim.player;
  if(this.result||!p||!Number.isFinite(dt)||dt<=0)return;
  this.acc+=Math.min(.10,dt);
  if(this.acc<.12)return;
  const elapsed=this.acc;this.acc=0;this.time+=elapsed;
  const radius=Math.max(12,115-Math.max(0,this.time-18)*1.55),arena={center,radius};
  // Only the existing isolated preview's entities participate.
  const actors=[...bots,p];const floor=sim.world;
  const tags=new Map();
  for(let i=0;i<bots.length;i++){
   const b=bots[i],profile=profiles[i%profiles.length];
   if(b.health<=0){b.speed=0;continue;}
   b.speed=0;b.motion='idle';
   if(this.time>=(b.retryPickupAt??0))b.skipPickup=null;
   b.goal=chooseRoyaleGoal(b,profile,arena,sim.state.pickups,actors,i);
   const {point,type}=b.goal,d=gap(b,point);
   if(type==='pickup'&&d<1.55&&!point.collected){
    b.weapon=point.weapon;point.collected=true;
   }else if(type==='contest'&&d<9&&this.time>=b.nextTag&&point.health>0&&
       (point!==p||sim.body.grounded)&&floor.clear({...b,y:b.y+1.1},{x:point.x,z:point.z,y:(point===p?sim.body.y:point.y)+1.1},sim.cars())){
    // Abstract arcade scoring only; not ammunition or real-world ballistics.
    b.nextTag=this.time+profile.delay;tags.set(point,(tags.get(point)||0)+9);
   }else if(d<1.9){
    b.speed=0;b.motion='idle';b.turn=(b.turn+1)%16;
   }else if(type!=='contest'||d>5){
    const x0=b.x,z0=b.z,step=Math.min(d,profile.pace*elapsed);
    const dx=(point.x-x0)*step/d,dz=(point.z-z0)*step/d;
    const q={x:x0,z:z0,y:b.y};
    floor.move(q,dx,dz,1.78,.28);
    if(gap(q,b)<step*.15)floor.move(q,-dz,dx,1.78,.28);
    const moved=gap(q,b);
    if(moved>.015){b.blocked=0;b.x=q.x;b.z=q.z;b.y=q.y;b.heading=Math.atan2(q.x-x0,q.z-z0);b.speed=moved/elapsed;b.motion='walk';}
    else{
      b.turn=(b.turn+1)%16;b.blocked=(b.blocked??0)+1;
      if(type==='pickup'&&b.blocked>=3){b.skipPickup=point.id;b.retryPickupAt=this.time+4;b.blocked=0;}
    }
   }
  }
  for(const actor of actors)if(actor.health>0){
   const zoneLoss=gap(actor,center)>radius?18*elapsed:0;
   actor.health=Math.max(0,actor.health-(tags.get(actor)||0)-zoneLoss);
  }
  const living=actors.filter(a=>a.health>0);
  if(living.length<=1){
   const winner=living[0];
   this.winnerId=winner?.id??null;
   this.result=!winner?'Draw':winner===p?'You win':`AI player ${winner.id.split('-').at(-1)} wins`;
  }else if(this.time>=135){this.result='Time limit · draw';}
 }
 snapshot(){return {remaining:this.bots.filter(b=>b.health>0).length+Number(this.sim.player.health>0),result:this.result,winnerId:this.winnerId,playerEliminated:this.sim.player.health<=0,elapsed:this.time};}
}
