import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chooseRoyaleGoal,RoyaleMatch3D} from './royaleMatch3D.mjs';
import {ROYALE_HUMANS} from './royaleHumanRoster.mjs';
const profile={pace:4,scan:40,engage:25,delay:1.2};
const anchor={x:0,z:0},arena={center:anchor,radius:40};
test('3D opponents favour a valid pickup, adapt to a changed zone and skip a blocked item',()=>{
 const bot={id:'a',x:1,z:1,weapon:null};
 const loot=[{id:'blocked',x:4,z:2},{id:'backup',x:7,z:2},{id:'used',x:2,z:1,collected:true}];
 assert.equal(chooseRoyaleGoal(bot,profile,arena,loot,[],0).point.id,'blocked');
 assert.equal(chooseRoyaleGoal({...bot,skipPickup:'blocked'},profile,arena,loot,[],0).point.id,'backup');
 assert.equal(chooseRoyaleGoal({...bot,x:42},profile,arena,loot,[],0).type,'zone');
});
const world=()=>({
 surface(){return 0;},clearance(){return true;},clear(){return true;},
 move(q,dx,dz){q.x+=dx;q.z+=dz;return false;}
});
test('only 29 contest actors in a 30-place local round; distinct bundled models assigned',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[],traffic:[],units:[]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const m=new RoyaleMatch3D(sim,anchor,{seatCount:99,avatars:ROYALE_HUMANS.map(a=>a.id)});
 assert.equal(m.snapshot().remaining,30);
 assert.equal(sim.state.npcs.length,29);
 assert.ok(sim.state.npcs.every(n=>n.kind==='royale-opponent'&&n.role==='contestant'));
 assert.equal(new Set(sim.state.npcs.map(n=>n.avatarId)).size,5);
 assert.equal(new Set(ROYALE_HUMANS.map(a=>a.url)).size,5);
 assert.deepEqual([sim.state.traffic,sim.state.units],[[],[]]);
 const before=sim.state.npcs.map(bot=>[bot.x,bot.z]);
 for(let i=0;i<8;i++)m.step(.05);
 assert.notDeepEqual(sim.state.npcs.map(bot=>[bot.x,bot.z]),before);
 for(const bot of sim.state.npcs)bot.health=0;
 for(let i=0;i<4;i++)m.step(.05);
 assert.equal(m.snapshot().result,'You win');
});
test('blocked opponents do not fake movement and invalid spawns cannot award a win',()=>{
 const sim={world:{...world(),move(){}},state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const m=new RoyaleMatch3D(sim,anchor,{seatCount:3});
 const before=sim.state.npcs.map(bot=>[bot.x,bot.z]);
 for(let i=0;i<12;i++)m.step(.05);
 assert.deepEqual(sim.state.npcs.map(bot=>[bot.x,bot.z]),before);
 assert.ok(sim.state.npcs.every(bot=>bot.speed===0));
 const noSpawns=new RoyaleMatch3D({...sim,world:{...world(),clearance(){return false;}}},anchor);
 assert.equal(noSpawns.snapshot().result,'No valid opponent spawn points');
});

test('Turi elimination is immediate but AI settle the remaining match and determine one last survivor',()=>{
 const player={...anchor,id:'local',health:0};
 const sim={world:world(),state:{npcs:[],pickups:[]},player,body:{grounded:true,y:.08},cars:()=>[]};
 const m=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:3});
 let [a,b]=sim.state.npcs;
 Object.assign(a,{x:1,z:0,health:20,weapon:'virtual-tag'});
 Object.assign(b,{x:3,z:0,health:9,weapon:'virtual-tag'});
 assert.equal(m.snapshot().playerEliminated,true);
 assert.equal(m.snapshot().result,null);
 for(let i=0;i<22;i++)m.step(.05);
 assert.equal(m.snapshot().remaining,1);
 assert.equal(m.snapshot().winnerId,a.id);
 assert.match(m.snapshot().result,/AI player 1 wins/);
 const n=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:3});
 [a,b]=sim.state.npcs;
 Object.assign(a,{x:1,z:0,health:9,weapon:'virtual-tag'});
 Object.assign(b,{x:3,z:0,health:9,weapon:'virtual-tag'});
 for(let i=0;i<22;i++)n.step(.05);
 assert.equal(n.snapshot().winnerId,null);
 assert.equal(n.snapshot().result,'Draw');
});

test('entire squad adopts a valid fallback game item in a dry drop zone',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0});
 for(let i=0;i<56;i++)match.step(.05);
 assert.ok(match.bots.every(bot=>!bot.weapon));
 for(let i=0;i<112;i++)match.step(.05);
 assert.ok(match.bots.every(bot=>bot.weapon==='polyPistol01Attack'));
 assert.ok(match.bots.some(bot=>bot.goal.type==='contest'));
 assert.ok(match.bots.every(bot=>[bot.x,bot.y,bot.z,bot.speed].every(Number.isFinite)));
});

test('blocked direct path and first side try the other side within the same tick',()=>{
 const sim={world:{...world(),clear(){return false;},move(q,dx,dz){if(dz<-.15){q.x+=dx;q.z+=dz;}}},state:{npcs:[],pickups:[]},player:{x:0,z:0,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:2}), bot=match.bots[0];
 Object.assign(bot,{x:-5,z:0,weapon:'virtual-tag'});
 for(let i=0;i<3;i++)match.step(.05);
 assert.ok(bot.z<-.15);
 assert.equal(sim.player.health,100);
});

test('aim reacts first, tagged health requires a clear game path and avoids stacked instant losses',()=>{
 let canSee=false;
 const sim={world:{...world(),clear(_,target){return canSee&&target.x===0;}},state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:6});
 match.bots.forEach((b,i)=>Object.assign(b,{x:4,z:i*.08,weapon:'virtual-tag',contestId:null}));
 // Closest actors remain valid opponents, but should not apply a score through an obstruction.
 for(let i=0;i<4;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 // Put bots along different compass headings; Turi is nearest for each contestant.
 match.bots.forEach((b,i)=>{const a=i*2*Math.PI/match.bots.length;Object.assign(b,{x:4*Math.cos(a),z:4*Math.sin(a),contestId:null,nextTag:0});});
 canSee=true;
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 // A staggered local scan is allowed before the preparation pose.
 for(let i=0;i<9;i++)match.step(.05);
 assert.ok(match.bots.some(b=>b.anim==='aim'));
 for(let i=0;i<12;i++)match.step(.05);
 assert.ok(sim.player.health<100&&sim.player.health>=46);
});


test('visible opponents telegraph before scoring again after a broken line of sight',()=>{
 let visible=true;
 const sim={world:{...world(),clear(){return visible;}},state:{npcs:[],pickups:[]},
  player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:2}),bot=match.bots[0];
 Object.assign(bot,{x:0,z:-4,heading:0,weapon:'arcade-item'});
 for(let i=0;i<6;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 assert.equal(bot.anim,'aim');
 visible=false;
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(bot.aimTarget,null);
 visible=true;
 for(let i=0;i<6;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 for(let i=0;i<9;i++)match.step(.05);
 assert.equal(sim.player.health,91);
});

test('wounded virtual contestant moves to an occluded clear position and holds briefly',()=>{
 let samples=0,open=false;
 const sim={world:{...world(),clear(from,to){samples++;return open||(Math.abs(from.x)<1.5&&to.z===0);}},
  state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:2}),bot=match.bots[0];
 Object.assign(bot,{x:0,z:-4,heading:0,weapon:'arcade-item'});
 for(let i=0;i<3;i++)match.step(.05);
 bot.health=38;
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(bot.goal.type,'retreat');
 assert.equal(bot.anim,'run');
 assert.ok(Math.abs(bot.goal.point.x)>1.5);
 assert.ok(samples<=5);
 for(let i=0;i<17;i++)match.step(.05);
 assert.equal(bot.goal.type,'retreat');
 assert.ok(Math.abs(bot.x)>1.5);
 assert.equal(bot.anim,'cover');
 assert.equal(bot.speed,0);
 assert.equal(sim.player.health,100);
 open=true;
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(bot.anim,'idle','do not present cover when the game sightline reopens');
});

test('only a decisive accepted opponent score emits replay attribution; callback is before health change',()=>{
 const fixture=(health,x)=>({world:world(),state:{npcs:[],pickups:[]},player:{x,z:0,id:'local',health},
  body:{grounded:true,y:.08},cars:()=>[]});
 const sim=fixture(18,0),match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:3});
 const [a,b]=match.bots;
 Object.assign(a,{x:-4,z:0,heading:Math.PI/2,weapon:'arcade-item'});
 Object.assign(b,{x:4,z:0,heading:-Math.PI/2,weapon:'arcade-item'});
 const attributions=[];
 match.onPlayerEliminatedBy=bot=>attributions.push([bot.id,sim.player.health]);
 for(let i=0;i<18;i++)match.step(.05);
 assert.equal(sim.player.health,0);
 // Opponents first reach the scoring window at the same tick.
 assert.deepEqual(attributions,[[b.id,18]]);
 for(let i=0;i<10;i++)match.step(.05);
 assert.equal(attributions.length,1);
 const zoneOnly=fixture(1,120),outside=new RoyaleMatch3D(zoneOnly,anchor,{openingSeconds:0,seatCount:2});
 outside.onPlayerEliminatedBy=()=>assert.fail('zone losses must not emit replay attribution');
 for(let i=0;i<3;i++)outside.step(.05);
 assert.equal(zoneOnly.player.health,0);
});

test('close unarmed entrants do not both chase the same ground pickup or head to an upper floor',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[
  {id:'stairs-top',weapon:'upper-token',x:22,z:0,y:7},
  {id:'left',weapon:'left-token',x:26,z:-1,y:.08},
  {id:'right',weapon:'right-token',x:26,z:1,y:.08}
 ]},player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:3});
 const [first,second]=match.bots;
 Object.assign(first,{x:22,z:-.4});Object.assign(second,{x:22,z:.4});
 for(let i=0;i<3;i++)match.step(.05);
 assert.deepEqual([first.goal.point.id,second.goal.point.id],['left','right']);
 for(let i=0;i<36;i++)match.step(.05);
 assert.deepEqual([first.weapon,second.weapon],['left-token','right-token']);
 assert.equal(sim.state.pickups[0].collected,undefined);
});

test('ring movement anticipates closure and stays spread across different bearings',()=>{
 const arena={center:anchor,radius:50,shrinkSpeed:1.55};
 const early={...profile,zoneLead:3.5},late={...profile,zoneLead:0};
 const bot={id:'a',x:41,z:0,weapon:null};
 assert.equal(chooseRoyaleGoal(bot,late,arena,[],[],0).type,'roam');
 const goal=chooseRoyaleGoal(bot,early,arena,[],[],0);
 assert.equal(goal.type,'zone');
 assert.ok(Math.hypot(goal.point.x,goal.point.z)<30);
 const opposite=chooseRoyaleGoal({...bot,x:-41},early,arena,[],[],1);
 assert.ok(goal.point.x>20&&opposite.point.x< -20);
 const returnPass=chooseRoyaleGoal({...bot,x:39,zoneCommitted:true},early,arena,[],[],0);
 assert.equal(returnPass.type,'zone','do not repeatedly switch goals at the ring threshold');
 const reroute=chooseRoyaleGoal({...bot,zoneRepath:1,side:0},early,arena,[],[],0);
 assert.notDeepEqual(reroute.point,goal.point);
});

test('blocked zone movement eventually probes a different inbound bearing without teleporting',()=>{
 const sim={world:{...world(),move(){}},state:{npcs:[],pickups:[]},
  player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:2});
 const [bot]=match.bots;
 Object.assign(bot,{x:110,z:0});
 for(let i=0;i<3;i++)match.step(.05);
 const original=bot.goal.point;
 for(let i=0;i<30;i++)match.step(.05);
 assert.notDeepEqual(bot.goal.point,original);
 assert.equal(bot.goal.type,'zone');
 assert.deepEqual([bot.x,bot.z,bot.speed],[110,0,0]);
});

test('an arcade score is followed by a readable recovery and a new preparation cue',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:2});
 const [bot]=match.bots;
 Object.assign(bot,{x:0,z:-4,heading:0,weapon:'arcade-item'});
 const tick=()=>{for(let i=0;i<3;i++)match.step(.05);};
 tick();
 assert.equal(bot.anim,'aim');
 assert.equal(sim.player.health,100);
 while(sim.player.health===100&&match.time<1)tick();
 assert.equal(sim.player.health,91);
 tick();
 assert.equal(bot.anim,'idle');
 assert.equal(bot.aimTarget,null);
 while(bot.anim==='idle'&&match.time<1.4)tick();
 assert.equal(bot.anim,'aim');
 assert.equal(sim.player.health,91);
 assert.ok(bot.aimReadyAt>match.time);
});

test('several ready entrants cannot drain the player across consecutive short ticks',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{openingSeconds:0,seatCount:5});
 match.bots.forEach((b,i)=>{
  const a=i*2*Math.PI/match.bots.length;
  Object.assign(b,{x:4*Math.cos(a),z:4*Math.sin(a),heading:Math.atan2(-Math.cos(a),-Math.sin(a)),weapon:'arcade-item'});
 });
 const tick=()=>{for(let i=0;i<3;i++)match.step(.05);};
 while(sim.player.health===100&&match.time<1)tick();
 assert.ok(sim.player.health<100);
 tick();tick();
 assert.equal(sim.player.health,82);
 while(sim.player.health===82&&match.time<1.5)tick();
 assert.ok(sim.player.health<82,'budget recovers so prolonged play is still competitive');
});

test('all 29 opponents start in eight directions across three bands without moving Turi',()=>{
 const insertion={x:120,z:-85};
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...insertion,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const first=new RoyaleMatch3D(sim,insertion);
 const sectorCounts=Array(8).fill(0),bandCounts=Array(3).fill(0);
 const poses=first.bots.map(({id,x,y,z})=>({id,x,y,z}));
 assert.equal(poses.length,29);
 for(const {x,z} of poses){
  const heading=(Math.atan2(z-insertion.z,x-insertion.x)+2*Math.PI)%(2*Math.PI);
  const radius=Math.hypot(x-insertion.x,z-insertion.z);
  assert.ok(radius>25&&radius<110);
  sectorCounts[Math.floor(heading/(Math.PI/4))]++;
  bandCounts[radius<50?0:radius<78?1:2]++;
 }
 assert.ok(sectorCounts.every(n=>n>=3&&n<=4));
 assert.ok(bandCounts.every(n=>n>=8));
 for(let i=0;i<poses.length;i++)for(let j=i+1;j<poses.length;j++)
  assert.ok(Math.hypot(poses[i].x-poses[j].x,poses[i].z-poses[j].z)>5);
 assert.deepEqual(sim.player,{...insertion,id:'local',health:100});
 const next=new RoyaleMatch3D(sim,insertion);
 assert.deepEqual(next.bots.map(({id,x,y,z})=>({id,x,y,z})),poses);
 assert.ok(next.bots.every(bot=>bot.health===100&&!bot.weapon));
 assert.equal(next.snapshot().remaining,30);
});

test('blocked and missing surfaces use cleared alternatives without crossing the arena bounds',()=>{
 const fake={...world(),surface(x,z){return z>0&&x>0?NaN:2;},
  clearance(q){return q.x<0||q.z>0||Math.hypot(q.x,q.z)>76;}};
 const sim={world:fake,state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor);
 assert.equal(match.bots.length,29);
 for(const b of match.bots){
  assert.equal(b.y,2.08);
  assert.ok(fake.clearance(b)&&Number.isFinite(fake.surface(b.x,b.z)));
  assert.ok(Math.hypot(b.x,b.z)<110);
 }
});

test('touchdown gives Turi an opening window even when an opponent is already close',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:2});
 const [bot]=match.bots;
 Object.assign(bot,{x:0,z:-4,heading:0,weapon:'arcade-item',start:{x:0,z:-4}});
 for(let i=0;i<234;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 assert.equal(bot.goal.type,'roam');
 assert.ok(bot.speed<3);
 Object.assign(bot,{x:0,z:-4,heading:0});
 for(let i=0;i<60;i++)match.step(.05);
 assert.equal(bot.goal.type,'contest');
 assert.ok(sim.player.health<100,'normal competition resumes after touchdown grace');
});

test('the displayed ring uses the same delayed opening radius as arcade zone loss',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor);
 assert.deepEqual(match.zone(),{...anchor,radius:115,anchorX:anchor.x,anchorZ:anchor.z});
 assert.equal(Math.min(...match.bots.map(b=>b.openingUntil)),12);
 assert.equal(Math.max(...match.bots.map(b=>b.openingUntil)),16.8);
 match.time=23;
 assert.equal(match.zone().radius,115);
 match.time=33;
 assert.equal(match.zone().radius,99.5);
 match.time=90;
 assert.equal(match.zone().radius,12);
});

test('final ring varies by run and remains nested while minimap anchor stays fixed',()=>{
 const site={x:25,z:-40};
 const make=zoneSeed=>new RoyaleMatch3D({world:world(),state:{npcs:[],pickups:[]},
  player:{...site,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]},site,{zoneSeed});
 const a=make(12345),b=make(67890),again=make(12345);
 a.time=b.time=again.time=23;
 const initial=a.zone();
 assert.deepEqual(initial,{...site,anchorX:site.x,anchorZ:site.z,radius:115});
 for(const seconds of [23.5,34,51,76,90,135]){
  const old=a.zone();
  a.time=b.time=again.time=seconds;
  const now=a.zone();
  assert.deepEqual(now,again.zone());
  assert.ok(Math.hypot(old.x-now.x,old.z-now.z)+now.radius<=old.radius+1e-8);
  assert.deepEqual([now.anchorX,now.anchorZ],[site.x,site.z]);
 }
 assert.equal(a.zone().radius,5);
 assert.notDeepEqual(a.zone(),b.zone());
});

test('finale rejects roof and water points; an uncertified map keeps a wider ring',()=>{
 const hazard={
  ...world(),
  surface(x,z,below){return x>0&&below===undefined?12:0;},
  move(q,dx,dz){if(q.z<0){q.z+=.18;return true;}q.x+=dx;q.z+=dz;return false;}
 };
 const make=world=>new RoyaleMatch3D({world,state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]},anchor,{zoneSeed:12345});
 const valid=make(hazard);valid.time=100;
 assert.equal(valid.zone().radius,12);
 assert.ok(valid.zone().x<0&&valid.zone().z>=0);
 const isolated=make({...world(),move(){return true;}});isolated.time=100;
 assert.deepEqual(isolated.zone(),{...anchor,anchorX:0,anchorZ:0,radius:36});
});

test('player armor absorbs accepted scores, not ring loss, and replay names the decisive score after armor',()=>{
 const make=(x,health,armor)=>({world:world(),state:{npcs:[],pickups:[]},player:{x,z:0,id:'local',health,armor},
  body:{grounded:true,y:.08},cars:()=>[]});
 const create=(s,seatCount)=>new RoyaleMatch3D(s,anchor,{seatCount,openingSeconds:0,zoneSeed:7});
 const ready=(bot,x)=>Object.assign(bot,{x,z:0,heading:x>0?-Math.PI/2:Math.PI/2,weapon:'arcade-item'});
 const one=make(0,9,12), absorbed=create(one,2);
 ready(absorbed.bots[0],4);
 absorbed.onPlayerEliminatedBy=()=>assert.fail('armor should prevent decisive attribution');
 for(let i=0;i<18;i++)absorbed.step(.05);
 assert.deepEqual([one.player.health,one.player.armor],[9,3]);
 const two=make(0,9,6),decisive=create(two,3);
 const [left,right]=decisive.bots;ready(left,-4);ready(right,4);
 const attributions=[];
 decisive.onPlayerEliminatedBy=bot=>attributions.push(bot.id);
 for(let i=0;i<18;i++)decisive.step(.05);
 assert.deepEqual([two.player.health,two.player.armor],[0,0]);
 assert.deepEqual(attributions,[right.id]);
 const far=make(124,10,99),outside=create(far,2);
 outside.onPlayerEliminatedBy=()=>assert.fail('outside loss is not an opponent replay');
 for(let i=0;i<3;i++)outside.step(.05);
 assert.ok(far.player.health<10);
 assert.equal(far.player.armor,99);
});

const duoFixture=(seatCount=30)=>{
 const sim={world:world(),state:{npcs:[],pickups:[],traffic:[],units:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 return {sim,match:new RoyaleMatch3D(sim,anchor,{mode:'duo',seatCount,openingSeconds:0,zoneSeed:17,
  avatars:ROYALE_HUMANS.map(a=>a.id)})};
};
test('Duo gives one nearby distinct teammate and 28 rivals; solo remains one plus 29',()=>{
 const {match,sim}=duoFixture();
 const snap=match.snapshot();
 assert.equal(snap.mode,'duo');
 assert.equal(snap.remaining,30);
 assert.equal(snap.opponentsRemaining,28);
 assert.equal(snap.ally.id,'royale-duo-ally');
 assert.ok(Math.hypot(snap.ally.x,snap.ally.z)<16);
 assert.equal(match.bots.filter(n=>n.role==='duo-ally').length,1);
 assert.equal(new Set(match.bots.map(n=>n.id)).size,29);
 assert.ok(match.bots.slice(1).every(n=>Math.hypot(n.x,n.z)>20));
 assert.deepEqual([sim.state.traffic,sim.state.units],[[],[]]);
 const solo=new RoyaleMatch3D(sim,anchor,{zoneSeed:17});
 assert.deepEqual([solo.snapshot().mode,solo.snapshot().ally,solo.snapshot().opponentsRemaining],['solo',null,29]);
});

test('the ally follows with a gap, cannot score on Turi and can score against a rival',()=>{
 const {sim,match}=duoFixture(3),[ally,rival]=match.bots;
 Object.assign(ally,{x:12,z:0,heading:Math.PI,weapon:'virtual-token'});
 Object.assign(rival,{x:42,z:42});
 for(let i=0;i<48;i++)match.step(.05);
 assert.ok(ally.x<10&&ally.x>2);
 assert.equal(sim.player.health,100);
 assert.equal(ally.goal.type,'buddy');
 Object.assign(ally,{x:0,z:-3,heading:0,nextTag:0,recoverUntil:0});
 Object.assign(rival,{x:0,z:3,health:30,nextTag:99});
 for(let i=0;i<24;i++)match.step(.05);
 assert.equal(sim.player.health,100);
 assert.ok(rival.health<30);
 assert.equal(ally.contestId,rival.id);
});

test('with no rivals left both living teammates win, but a living ally cannot win after Turi loses',()=>{
 const first=duoFixture(3),[ally,rival]=first.match.bots;
 rival.health=0;
 for(let i=0;i<3;i++)first.match.step(.05);
 assert.equal(first.match.snapshot().remaining,2);
 assert.equal(first.match.snapshot().result,'You win');
 assert.equal(first.match.snapshot().winnerId,'local');
 assert.equal(ally.health,100);
 const second=duoFixture(3),[otherAlly]=second.match.bots;
 second.sim.player.health=0;
 second.match.step(.05);
 assert.equal(second.match.snapshot().result,'You were eliminated');
 assert.equal(second.match.snapshot().winnerId,null);
 assert.equal(otherAlly.health,100);
 assert.equal(second.match.snapshot().elapsed,0);
 const restart=new RoyaleMatch3D(second.sim,anchor,{mode:'solo',zoneSeed:17});
 assert.equal(restart.snapshot().ally,null);
 assert.ok(second.sim.state.npcs.every(n=>n.role==='contestant'));
});

test('Come here briefly prefers buddy movement over contest without a teleport; cooldown is simulation time',()=>{
 const {sim,match}=duoFixture(3),[ally,rival]=match.bots;
 Object.assign(ally,{x:10,z:0,heading:0,weapon:'virtual-token'});
 Object.assign(rival,{x:10,z:4,health:100,nextTag:99});
 assert.deepEqual(match.snapshot().allyCue,{canCall:true,active:false,cooldown:0});
 assert.equal(match.cueAlly(),true);
 assert.equal(match.cueAlly(),false);
 assert.deepEqual(match.snapshot().allyCue,{canCall:false,active:true,cooldown:7});
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(ally.goal.type,'buddy');
 assert.ok(ally.x<10&&ally.x>9);
 assert.equal(sim.player.health,100);
 while(match.time<3.3)match.step(.05);
 assert.equal(match.snapshot().allyCue.active,false);
 assert.equal(match.snapshot().allyCue.canCall,false);
 while(match.time<7.1)match.step(.05);
 assert.equal(match.snapshot().allyCue.canCall,true);
});

test('Come here never overrides ring return, cannot draw the ally outside and is disabled in Solo or after elimination',()=>{
 const {sim,match}=duoFixture(3),[ally,rival]=match.bots;
 Object.assign(rival,{x:-30,z:30,nextTag:99});
 assert.equal(match.cueAlly(),true);
 Object.assign(ally,{x:117,z:0});
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(ally.goal.type,'zone');
 sim.player.x=112;
 for(let i=0;i<3;i++)match.step(.05);
 assert.equal(match.snapshot().allyCue.active,false);
 assert.equal(match.cueAlly(),false);
 sim.player.x=0;
 assert.equal(match.snapshot().allyCue.active,false,'returning inside does not resume a cancelled cue');
 sim.player.health=0;
 assert.equal(match.cueAlly(),false);
 const solo=new RoyaleMatch3D(sim,anchor);
 assert.equal(solo.cueAlly(),false);
 assert.equal(solo.snapshot().allyCue,null);
});

test('blocked Come here makes no fake motion and a dead ally cannot be called',()=>{
 const {sim,match}=duoFixture(3),[ally,rival]=match.bots;
 sim.world.move=()=>true;
 Object.assign(ally,{x:10,z:0});
 Object.assign(rival,{x:-30,z:30,nextTag:99});
 assert.equal(match.cueAlly(),true);
 for(let i=0;i<30;i++)match.step(.05);
 assert.deepEqual([ally.x,ally.z,ally.speed],[10,0,0]);
 ally.health=0;
 assert.equal(match.cueAlly(),false);
 assert.equal(match.snapshot().allyCue.active,false);
});

test('only two entrants pursue distant Turi; nearby rival rounds can still finish',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:7,openingSeconds:0,zoneSeed:17});
 const positions=[[10,0],[-10,0],[1,18],[-1,18],[1,-18],[-1,-18]];
 match.bots.forEach((b,i)=>Object.assign(b,{x:positions[i][0],z:positions[i][1],weapon:'arcade-item'}));
 for(let i=0;i<3;i++)match.step(.05);
 const seekers=match.bots.filter(b=>b.goal.type==='search'&&b.goal.point.id==='local');
 assert.equal(seekers.length,2);
 assert.ok(match.bots.some(b=>b.goal.point.id?.startsWith('royale-player-')));
 assert.equal(sim.player.health,100);
});

test('obstructed player is never chased on first sight; a seen point stays fixed and expires',()=>{
 let clear=false;
 const sim={world:{...world(),clear(){return clear;}},state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:2,openingSeconds:0,zoneSeed:17}),bot=match.bots[0];
 Object.assign(bot,{x:13,z:0,weapon:'arcade-item'});
 const tick=()=>{for(let i=0;i<3;i++)match.step(.05);};
 tick();
 assert.equal(bot.goal.type,'roam');
 clear=true;
 while(bot.goal.type==='roam'&&match.time<1)tick();
 assert.equal(bot.goal.type,'search');
 assert.equal(bot.goal.point.x,0);
 clear=false;sim.player.x=-4;
 tick();
 assert.equal(bot.goal.type,'search');
 assert.equal(bot.goal.point.x,0);
 while(match.time<2.4)tick();
 assert.equal(bot.observed,null);
 assert.equal(bot.goal.type,'roam');
 assert.equal(sim.player.health,100);
});

test('ground entrants ignore a visible rooftop player on a different floor',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:12},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:2,openingSeconds:0,zoneSeed:17}),bot=match.bots[0];
 Object.assign(bot,{x:5,z:0,weapon:'arcade-item'});
 for(let i=0;i<36;i++)match.step(.05);
 assert.equal(bot.goal.type,'roam');
 assert.equal(sim.player.health,100);
});

test('rivals can contest within the opening five seconds but Turi retains touchdown protection',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{seatCount:3,zoneSeed:17}),[a,b]=match.bots;
 Object.assign(a,{x:-3,z:0,heading:Math.PI/2,start:{x:-3,z:0}});
 Object.assign(b,{x:3,z:0,heading:-Math.PI/2,start:{x:3,z:0}});
 // Isolate opening pacing from long-distance navigation.
 sim.world.move=()=>false;
 while(a.health===100&&b.health===100&&match.time<5)match.step(.05);
 assert.ok(match.time<5,'at least one meaningful rival action happens in the opening five seconds');
 assert.ok(a.health<100||b.health<100);
 assert.equal(sim.player.health,100);
 assert.equal(match.bots.every(bot=>bot.goal.point.id!=='local'),true);
});

test('final ring warns before a bounded second close on certified ground',()=>{
 const sim={world:world(),state:{npcs:[],pickups:[]},player:{...anchor,id:'local',health:100},
  body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{zoneSeed:27});
 assert.deepEqual([match.zoneBrief().phase,match.zoneBrief().seconds],['waiting',23]);
 match.time=34;
 assert.equal(match.zoneBrief().phase,'closing');
 match.time=108;
 assert.deepEqual([match.zoneBrief().phase,match.zoneBrief().seconds],['showdown-wait',2]);
 const final=match.zoneBrief().final;
 Object.assign(sim.player,{x:final.x+8,z:final.z});
 sim.player.health=1;
 assert.equal(match.zoneBrief().outside,false);
 match.time=123;
 assert.equal(match.zone().radius,5.5);
 assert.equal(match.zoneBrief().outside,true);
 match.step(.07);match.step(.07);
 assert.equal(match.snapshot().playerExit,'zone');
 assert.equal(sim.player.health,0);
 assert.equal(match.zoneBrief().final.radius,5);
});
test('uncertified finale never presents or applies a second close',()=>{
 const sim={world:{...world(),move(){return true;}},state:{npcs:[],pickups:[]},
  player:{...anchor,id:'local',health:100},body:{grounded:true,y:.08},cars:()=>[]};
 const match=new RoyaleMatch3D(sim,anchor,{zoneSeed:27});
 match.time=124;
 assert.equal(match.zone().radius,36);
 assert.equal(match.zoneBrief().phase,'final');
});
