import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRacer,makeTrack,STEP,stepRace,RACING_PACE} from '../webapp/src/games/kartroyale/simulation.mjs';
import {resampleCircuit} from '../webapp/src/games/kartroyale/grandRouteCore.mjs';
import {getRaceItemCues,raceItemPickups,stepRaceItems,shouldAIUseRaceItem,RACE_ITEM_RULES} from '../webapp/src/games/kartroyale/raceItems.mjs';
const track={...resampleCircuit([[0,0],[0,2000],[2000,2000],[2000,0]],720),width:20};
const make=(id='a')=>Object.assign(createRacer(track,id,id),{x:0,z:300,yaw:0,velocityYaw:0,speed:20,groundY:0,index:11});
const tick=(rs,time=5)=>stepRaceItems(rs,track,STEP,time);
const fireAt=5+RACE_ITEM_RULES.lockTime+STEP;
function arm(racers,...launchers){
 for(const r of launchers){r.raceItem='rocket';r.input.useItem=true;}
 tick(racers);
 for(const r of launchers)r.input.useItem=false;
 tick(racers,5+STEP);
}
function fire(racers,...launchers){
 for(const r of launchers)r.input.useItem=true;
 tick(racers,fireAt);
}

test('pickup layout is bounded, deterministic, evenly includes all supplies and snapshots have no shared state',()=>{
 const a=raceItemPickups(track),b=raceItemPickups(JSON.parse(JSON.stringify(track)));
 assert.deepEqual(a,b);assert.ok(a.length<=RACE_ITEM_RULES.maxPickups);
 assert.deepEqual([...new Set(a.map(p=>p.kind))].sort(),['boost','hazard','rocket','shield','tireRepair']);
 const r=make(),s=make('b');r.itemCooldowns[0]=20;
 assert.equal(s.itemCooldowns[0],undefined);
 assert.deepEqual(JSON.parse(JSON.stringify(r)).itemCooldowns,{'0':20});
});
test('swept pickup crossing collects one slot; parallel miss, full slot and cooldown cannot farm it',()=>{
 const p=raceItemPickups(track)[0],r=make();
 Object.assign(r,{x:p.x,z:p.z+4});
 stepRaceItems([r],track,STEP,5,[{x:p.x,z:p.z-4}]);
 assert.equal(r.raceItem,'rocket');assert.equal(r.itemCooldowns[p.id],17);
 r.raceItem=null;tick([r],6);assert.equal(r.raceItem,null);
 const miss=Object.assign(make('miss'),{x:p.x+5,z:p.z+4});
 stepRaceItems([miss],track,STEP,5,[{x:p.x+5,z:p.z-4}]);assert.equal(miss.raceItem,null);
 const full=Object.assign(make('full'),{x:p.x,z:p.z,raceItem:'shield'});tick([full]);assert.equal(full.raceItem,'shield');
});
test('personal supplies are fair to simultaneous side-by-side racers',()=>{
 const p=raceItemPickups(track)[1],a=Object.assign(make(),{x:p.x-.4,z:p.z}),b=Object.assign(make('b'),{x:p.x+.4,z:p.z});
 tick([a,b]);assert.equal(a.raceItem,p.kind);assert.equal(b.raceItem,p.kind);
});
test('use is rising-edge only, boost temporary, shields expire and empty presses do not invent items',()=>{
 const r=make();r.raceItem='boost';r.input.useItem=true;tick([r]);
 assert.equal(r.raceItem,null);assert.equal(r.turbo,1.8);
 r.raceItem='shield';tick([r]);assert.equal(r.raceItem,'shield');assert.equal(r.itemShield,0);
 r.input.useItem=false;tick([r]);r.input.useItem=true;tick([r]);assert.equal(r.itemShield,4);
 r.input.useItem=false;for(let i=0;i<241;i++)tick([r]);assert.equal(r.itemShield,0);
 r.input.useItem=true;tick([r]);assert.equal(r.itemRocket,null);
});
test('rocket travels visibly, hits earliest target, slows without damaging or retiring, and cannot hit owner',()=>{
 const a=make(),b=Object.assign(make('b'),{z:320}),c=Object.assign(make('c'),{z:330});
 arm([a,b,c],a);fire([a,b,c],a);assert.equal(a.itemRocket.targetId,b.id);assert.equal(b.speed,20);
 for(let i=0;i<30;i++)tick([a,b,c],fireAt+(i+1)*STEP);
 assert.equal(a.itemRocket,null);assert.equal(a.speed,20);assert.ok(Math.abs(b.speed-13.6)<1e-10);assert.equal(c.speed,20);
 assert.equal(b.health,100);assert.equal(b.retired,false);assert.equal(b.progress,make('x').progress);
});
test('rival receives a persisted pre-launch warning and can activate a shield on the launch tick',()=>{
 const a=make(),b=Object.assign(make('b'),{z:308,raceItem:'shield'});
 arm([a,b],a);
 assert.deepEqual(getRaceItemCues(a,[a,b],5+STEP),{lock:'targeting',incoming:null});
 const [restoredA,restoredB]=JSON.parse(JSON.stringify([a,b]));
 assert.equal(getRaceItemCues(restoredB,[restoredA,restoredB],5+STEP).incoming,'targeted');
 assert.equal(getRaceItemCues(a,[a,b],fireAt).lock,'ready');
 b.input.useItem=true;
 fire([a,b],a);
 assert.equal(getRaceItemCues(b,[a,b],fireAt).incoming,'rocket');
 for(let i=0;i<20;i++)tick([a,b],fireAt+(i+1)*STEP);
 assert.equal(b.speed,20);assert.equal(b.itemEventKind,'blocked');assert.equal(a.itemRocket,null);
 assert.equal(getRaceItemCues(b,[a,b],fireAt+.5).incoming,null);
});
test('multiple rockets do not stack speed punishment and finished/disconnected racers are excluded',()=>{
 const target=Object.assign(make('target'),{z:307}),a=Object.assign(make(),{x:-.6}),b=Object.assign(make('b'),{x:.6});
 arm([a,b,target],a,b);fire([a,b,target],a,b);
 for(let i=0;i<14;i++)tick([a,b,target],fireAt+(i+1)*STEP);
 assert.ok(Math.abs(target.speed-13.6)<1e-10, 'simultaneous hits do not stack');
 const done=Object.assign(make('done'),{finished:true,raceItem:'shield',input:{useItem:true}});tick([done]);assert.equal(done.itemShield,0);
 const gone=Object.assign(make('gone'),{disconnected:true,itemRocket:{x:0,y:.65,z:300,vx:0,vz:52,life:1,id:1}});tick([gone]);assert.equal(gone.itemRocket,null);
});
test('AI uses acquired rockets only with a forward rival and shields only against approaching projectiles',()=>{
 const r=make(),target=Object.assign(make('target'),{z:325});r.raceItem='rocket';
 assert.equal(shouldAIUseRaceItem(r,[r,target],track,5),true);
 target.x=10;assert.equal(shouldAIUseRaceItem(r,[r,target],track,5),false);
 r.raceItem='shield';target.itemRocket={x:0,z:280,vx:0,vz:52};assert.equal(shouldAIUseRaceItem(r,[r,target],track,5),true);
 target.itemRocket.vz=-52;assert.equal(shouldAIUseRaceItem(r,[r,target],track,5),false);
});
test('fixed-step integrated race uses item input and serializable state; server accepts only boolean useItem',()=>{
 const r=make();r.raceItem='shield';r.input.useItem=true;stepRace([r],track,STEP,5);assert.equal(r.itemShield,4);
 const restored=JSON.parse(JSON.stringify(r));stepRace([restored],track,STEP,5+STEP);assert.ok(restored.itemShield<4);
 assert.deepEqual(RACING_PACE,{cruise:31,turbo:41});
 const server=readFileSync(new URL('../bot/services/kartRoyale.js',import.meta.url),'utf8');
 assert.match(server,/useItem: d\.useItem === true/);
 assert.doesNotMatch(server,/raceItem:\s*d\./);
});

test('a held button, an early second tap and a missing target never launch or spend the rocket',()=>{
 const a=make(),b=Object.assign(make('b'),{z:320});a.raceItem='rocket';a.input.useItem=true;
 tick([a]);assert.equal(a.itemRocketLock,null);
 a.input.useItem=false;tick([a,b],4.99);a.input.useItem=true;tick([a,b],5);
 assert.equal(a.itemRocketLock.targetId,b.id);
 a.input.useItem=false;tick([a,b],5+STEP);a.input.useItem=true;tick([a,b],5+STEP*2);
 assert.equal(a.itemRocket,null);
 tick([a,b],fireAt);assert.equal(a.itemRocket,null);assert.equal(a.raceItem,'rocket');
 a.input.useItem=false;tick([a,b],fireAt+STEP);
 a.input.useItem=true;tick([a,b],fireAt+STEP*2);assert.equal(a.raceItem,null);
});
test('an expired lock or a dodging rival clears the defender warning without spending the pickup',()=>{
 const a=make(),b=Object.assign(make('b'),{z:320});
 arm([a,b],a);b.x=12;tick([a,b],5+.23);
 assert.equal(a.itemRocketLock,null);assert.equal(getRaceItemCues(b,[a,b],5+.23).incoming,null);
 b.x=0;arm([a,b],a);
 const expired=5+RACE_ITEM_RULES.lockTime+RACE_ITEM_RULES.lockWindow+STEP;
 tick([a,b],expired);
 assert.equal(a.itemRocketLock,null);assert.equal(a.raceItem,'rocket');
 assert.equal(getRaceItemCues(b,[a,b],expired).incoming,null);
});
test('projectiles remain bounded by lane geometry',()=>{
 const r=make();
 r.itemRocket={id:1,x:8,y:.65,z:300,index:r.index,vx:52,vz:0,life:1};
 for(let i=0;i<20;i++)tick([r],5+(i+1)*STEP);
 assert.equal(r.itemRocket,null);
});

test('visible arcade traps consume one supply, hit a swept rival once, and never hit their owner',()=>{
 const a=make(),b=Object.assign(make('b'),{z:295});
 a.raceItem='hazard';a.input.useItem=true;tick([a,b]);
 const trap=a.tireHazard;
 assert.ok(trap);assert.equal(a.raceItem,null);
 stepRaceItems([a,b],track,STEP,5+STEP,[a,{x:0,z:295}]);assert.equal(a.tireDamage,0);
 b.z=301;
 stepRaceItems([a,b],track,STEP,5+2*STEP,[a,{x:0,z:295}]);
 assert.equal(a.tireHazard,null);assert.equal(b.tireDamage,RACE_ITEM_RULES.tireDamageDuration);
 const oldSpeed=b.speed;
 b.raceItem='tireRepair';b.input.useItem=true;tick([a,b],5+3*STEP);
 assert.equal(b.tireDamage,0);assert.equal(b.raceItem,null);assert.equal(b.speed,oldSpeed);
});
test('shield blocks a tire trap, healthy repair is not consumed, expired trap is cleared',()=>{
 const a=make(),b=Object.assign(make('b'),{z:297});
 a.raceItem='hazard';a.input.useItem=true;b.raceItem='shield';b.input.useItem=true;
 tick([a,b]);b.z=301;
 stepRaceItems([a,b],track,STEP,5+STEP,[a,{x:0,z:297}]);
 assert.equal(b.tireDamage,0);assert.equal(b.itemEventKind,'blocked');assert.equal(a.tireHazard,null);
 b.input.useItem=false;tick([a,b],5+2*STEP);b.raceItem='tireRepair';b.input.useItem=true;
 tick([a,b],5+3*STEP);assert.equal(b.raceItem,'tireRepair');
 a.input.useItem=false;tick([a],5+4*STEP);a.raceItem='hazard';a.input.useItem=true;tick([a],5+5*STEP);
 assert.ok(a.tireHazard);tick([a],18);assert.equal(a.tireHazard,null);
});
test('punctured tires lower pace without changing lap and gate progress',()=>{
 const healthy=make('healthy'),punctured=make('punctured');punctured.tireDamage=9;
 healthy.input.throttle=true;punctured.input.throttle=true;
 for(let i=0;i<240;i++){stepRace([healthy],track,STEP,5+i*STEP);stepRace([punctured],track,STEP,5+i*STEP);}
 assert.ok(punctured.speed<healthy.speed*.85);assert.equal(healthy.lap,punctured.lap);assert.equal(healthy.nextGate,punctured.nextGate);
});
