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
 const m=new RoyaleMatch3D(sim,anchor,{seatCount:3});
 let [a,b]=sim.state.npcs;
 Object.assign(a,{x:1,z:0,health:20,weapon:'virtual-tag'});
 Object.assign(b,{x:3,z:0,health:9,weapon:'virtual-tag'});
 assert.equal(m.snapshot().playerEliminated,true);
 assert.equal(m.snapshot().result,null);
 for(let i=0;i<4;i++)m.step(.05);
 assert.equal(m.snapshot().remaining,1);
 assert.equal(m.snapshot().winnerId,a.id);
 assert.match(m.snapshot().result,/AI player 1 wins/);
 const n=new RoyaleMatch3D(sim,anchor,{seatCount:3});
 [a,b]=sim.state.npcs;
 Object.assign(a,{x:1,z:0,health:9,weapon:'virtual-tag'});
 Object.assign(b,{x:3,z:0,health:9,weapon:'virtual-tag'});
 for(let i=0;i<4;i++)n.step(.05);
 assert.equal(n.snapshot().winnerId,null);
 assert.equal(n.snapshot().result,'Draw');
});
