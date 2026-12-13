import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DISPATCH_STOPS, DistrictDispatch, dispatchOffers, dispatchPlan, normalizeDispatch} from '../webapp/src/games/tiranastreets-november/street-career/districtDispatch.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {createCampaign,STREET_SAVE_KEY} from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import {createState, FREE_ROAM, MISSIONS} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WEAPONS, STARTER_WEAPON} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {buildMapGraph,findMapRoute} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';

const simState=(mode='solo')=>createState([{id:'local',name:'Turi'}],FREE_ROAM.id,mode);
const actor=()=>({x:-23,z:193,cash:100,health:100});
function visit(board,p) {
  p.x=board.target.x;p.z=board.target.z;
  const id=board.targetId;
  assert.ok(board.visit(id,p));
  assert.equal(board.visit(id,p),'');
}

// Place a pedestrian on a clear approach, allowing for parked cars at the curb.
function faceStop(sim) {
  const point=sim.dispatch.target;
  for(const yaw of [-Math.PI/2,Math.PI/2,0,Math.PI]){
    const x=point.x+Math.sin(yaw)*1.3,z=point.z+Math.cos(yaw)*1.3;
    const y=sim.world.surface(x,z);
    if(!sim.world.clearance({x,y:y+.08,z},1.78,.36))continue;
    Object.assign(sim.player,{x,z});
    Object.assign(sim.body,{grounded:true,y,yaw,pitch:0,aim:false});
    sim.setIntent({yaw,pitch:0});
    if(sim.candidates().some(c=>c.kind==='courier')) return;
  }
  assert.fail('No clear handoff at '+point.name);
}

test('13 stops have a clear standing spot, a walking route and a nearby collection',()=>{
  const sim=new StreetSimulation(simState());
  const walk=buildMapGraph(WORLD,'walk');
  assert.equal(DISPATCH_STOPS.length,13);
  for (const stop of DISPATCH_STOPS) {
    const y=sim.world.surface(stop.x,stop.z)+.08;
    assert.ok(Math.abs(y-groundHeight(stop.x,stop.z))<.5,stop.name+" must be at street level");
    assert.ok(sim.world.clearance({...stop,y},1.78,.36),stop.name);
    const route=findMapRoute(walk,sim.player,stop);
    assert.ok(route.reachable,stop.name);
    assert.ok(route.accessDistance<1,stop.name);
    assert.ok(sim.dispatch.start('local',stop));
    faceStop(sim);
    assert.ok(sim.dispatch.cancel());
    for(let i=0;i<3;i++){
      const offers=dispatchOffers({completed:i,sequence:i,streak:0},stop);
      assert.equal(offers.length,2);
      for(const o of offers){
        assert.equal(o.pickup.id,stop.id);
        assert.equal(new Set(o.stops).size,3);
      }
      assert.notDeepEqual(offers[0].stops,offers[1].stops);
    }
  }
});

test('two drops in either order preserve the agreed fee and deadline and pay at most once',()=>{
  const board=new DistrictDispatch(),p=actor();
  assert.equal(board.start('priority',p),true);
  assert.equal(board.start('local',p),false);
  assert.equal(board.visit(board.targetId,p),'');
  assert.equal(board.swap(),false);
  board.tick(20,p);
  assert.equal(board.active.time,0);
  visit(board,p);
  const first=board.task();
  assert.equal(board.swap(),true);
  assert.notEqual(first.followStopId,board.targetId);
  assert.deepEqual(first.bill,board.task().bill);
  Object.assign(p,board.target);
  assert.equal(board.visit(first.followStopId,p),'');
  visit(board,p);
  assert.equal(board.swap(),false);
  assert.equal(p.cash,100);
  const last=board.targetId;
  visit(board,p);
  assert.equal(board.visit(last,p),'');
  assert.equal(board.data.completed,1);
  assert.equal(board.data.streak,1);
  assert.equal(p.cash,100+first.bill.total);
  assert.equal(board.task(),undefined);
  assert.equal(dispatchOffers(board.data,p)[0].loyalty,6);
});

test('a damaged car is safe to board, one new impact counts once and a late route still pays its base',()=>{
  const board=new DistrictDispatch(),p=actor();
  board.start('local',p);
  visit(board,p);
  const bill=board.task().bill;
  const car={id:'A',health:50};
  board.tick(.1,p,car);
  assert.equal(board.active.condition,100);
  car.health=43;p.health=98;
  board.tick(.1,p,car);
  board.tick(.1,p,car);
  board.tick(.1,p,{id:'B',health:1});
  assert.equal(board.active.condition,93);
  board.tick(bill.seconds,p);
  assert.equal(board.task().remaining,0);
  visit(board,p); visit(board,p);
  assert.equal(board.data.streak,0);
  assert.equal(board.data.earnings,bill.base);
  assert.equal(p.cash,100+bill.base);
});

test('v1 saves resume the chosen drop, filter invalid state, keep campaign checkpoints separate and rotate stale targets',()=>{
  const c=createCampaign(MISSIONS,WEAPONS,STARTER_WEAPON);
  const p=actor(),board=new DistrictDispatch();
  const old=c.fresh();delete old.dispatch;
  assert.deepEqual(c.normalize(old).dispatch,normalizeDispatch());
  board.start('priority',p);
  visit(board,p);board.swap();board.tick(12,p);
  let data;
  const storage={getItem:k=>k===STREET_SAVE_KEY?data:null,setItem:(k,v)=>{assert.equal(k,STREET_SAVE_KEY);data=v;}};
  assert.ok(c.save(storage,{...old,dispatch:board.data}));
  const read=c.load(storage);
  const active=c.begin(read,'first-shift');
  const resumed=new DistrictDispatch(c.abandon(active).dispatch);
  assert.deepEqual(resumed.task(),board.task());
  assert.equal(resumed.active.time,12);
  for (const bad of [{stops:['x','x','x']},{stage:4},{condition:NaN},{time:-1}]){
    const dispatch={...board.data,active:{...board.active,...bad}};
    assert.equal(c.normalize({...old,dispatch}).dispatch.active,null);
  }
  const previous=resumed.targetId;
  assert.equal(resumed.cancel(),true);
  assert.equal(resumed.cancel(),false);
  assert.equal(resumed.data.earnings,0);
  assert.equal(resumed.start('priority',p),true);
  assert.equal(resumed.visit(previous,p),'');
});

test('fixed-step handoffs recheck range, floor and facing, pause freezes cargo, missions suspend it',()=>{
  const sim=new StreetSimulation(simState());
  const d=sim.dispatch, p=sim.player;
  assert.ok(d.start('local',p));
  const step=n=>{for(let i=0;i<n;i++)sim.step(1/60);};
  const face=()=>faceStop(sim);
  function handoff(){
    face();
    const id=d.targetId;
    assert.equal(sim.resolve().find(a=>a.id==='interact'&&a.enabled)?.targetId,id);
    assert.ok(sim.execute('interact',id));
    step(32);
    assert.notEqual(d.targetId,id);
  }
  face();
  sim.body.y+=9;
  assert.ok(!sim.candidates().some(a=>a.kind==='courier'));
  face();
  sim.body.yaw+=Math.PI;
  assert.ok(!sim.candidates().some(a=>a.kind==='courier'));
  face();
  assert.ok(sim.execute('interact',d.targetId));
  p.x-=7;
  step(32);
  assert.equal(d.active.stage,0);
  const initialCash=p.cash;
  handoff();
  sim.pause();
  const before=d.active.time;
  step(120);
  assert.equal(d.active.time,before);
  sim.resume();
  assert.ok(sim.beginMission('first-shift'));
  step(16);
  assert.equal(sim.dispatchTask(),undefined);
  assert.equal(d.active.time,before);
  assert.ok(sim.beginMission(FREE_ROAM.id));
  handoff();handoff();
  assert.equal(d.data.completed,1);
  assert.equal(p.cash,initialCash+d.data.last);
  assert.equal(sim.events.filter(e=>e.kind==='checkpoint'&&e.targetId?.startsWith('dispatch:')).length,3);
  assert.equal(new StreetSimulation(simState(),sim.world,{civicWalk:false}).dispatch,null);
  assert.equal(new StreetSimulation(simState('royale-local-3d'),sim.world).dispatch,null);
});

test('clean streaks and ranks improve fees, the street cash cap survives a save, cancellation breaks the streak',()=>{
  const d=new DistrictDispatch(),p=actor();
  for(let run=0;run<6;run++){
    assert.equal(d.level,run<2?'Runner':'Courier');
    assert.ok(d.start('local',p));
    assert.equal(d.task().bill.loyalty,Math.min(5,run)*6);
    visit(d,p); visit(d,p); visit(d,p);
  }
  assert.equal(d.level,'Dispatcher');
  assert.equal(d.data.streak,6);
  const cashCap=10_000_000;
  p.cash=cashCap-1;
  d.start('local',p); visit(d,p); visit(d,p); visit(d,p);
  assert.equal(p.cash,cashCap);
  assert.equal(d.data.last,1);
  d.start('priority',p);visit(d,p);
  assert.ok(d.cancel());
  assert.equal(d.data.streak,0);
  assert.equal(normalizeDispatch({earnings:cashCap}).earnings,cashCap);
});

test('new courier quotes follow mapped delivery legs and can favour different orders by travel mode',()=>{
  const pickup=DISPATCH_STOPS.find(s=>s.id==='square');
  const player={...actor(),...pickup}, board=new DistrictDispatch();
  const [local,priority]=dispatchOffers(board.data,player);
  assert.deepEqual(local.stops,['square','center','rinia']);
  const route=(mode,stops)=>{
    const graph=buildMapGraph(WORLD,mode);
    const [a,b,c]=stops.map(id=>DISPATCH_STOPS.find(s=>s.id===id));
    return Math.round(findMapRoute(graph,a,b).distance)+Math.round(findMapRoute(graph,b,c).distance);
  };
  assert.equal(local.metres,route('walk',local.stops));
  assert.equal(priority.metres,route('drive',priority.stops));
  assert.equal(local.seconds,Math.ceil(35+local.metres/5));
  assert.equal(priority.seconds,Math.ceil(35+priority.metres/9));
  assert.ok(board.start('local',player));
  visit(board,player);
  const first=board.task(), plan=dispatchPlan(board.active);
  assert.ok(plan.walk.total<plan.walk.alternate);
  assert.ok(plan.drive.total>plan.drive.alternate);
  assert.equal(first.nextWalk,plan.walk.last);
  assert.equal(first.nextDrive,plan.drive.last);
  assert.ok(board.swap());
  const changed=dispatchPlan(board.active);
  assert.equal(changed.walk.total,plan.walk.alternate);
  assert.equal(changed.drive.total,plan.drive.alternate);
  assert.equal(board.task().location,plan.last);
  assert.deepEqual(first.bill,board.task().bill);
  const resumed=new DistrictDispatch(JSON.parse(JSON.stringify(board.data)));
  assert.deepEqual(resumed.task(),board.task());
  visit(resumed,player);
  assert.equal(resumed.task().nextDrive,0);
  assert.equal(resumed.task().nextWalk,0);
});

test('all pickup rotations prefer the shorter full route in the quoted mode',()=>{
  for(const stop of DISPATCH_STOPS)for(const sequence of [0,1,2]){
    const [local,priority]=dispatchOffers({completed:0,streak:0,sequence},stop);
    for(const offer of [local,priority]){
      const {walk,drive}=dispatchPlan({...offer,reversed:false});
      const plan=offer.kind==='local'?walk:drive;
      assert.equal(offer.metres,plan.total);
      assert.ok(plan.total<=plan.alternate);
      assert.ok(plan.first>0&&plan.last>0&&plan.total===plan.first+plan.last);
    }
  }
});

test('old v1 jobs retain the original terms, with the same live bonus calculation as the payout',()=>{
  const job={kind:'local',stops:['square','center','rinia'],stage:1,reversed:false,time:0,condition:100};
  const board=new DistrictDispatch({active:job,completed:2,streak:2}),p=actor();
  const [a,b,c]=job.stops.map(id=>DISPATCH_STOPS.find(s=>s.id===id));
  const direct=Math.round(Math.hypot(a.x-b.x,a.z-b.z)+Math.hypot(b.x-c.x,b.z-c.z));
  const {bill}=board.task();
  assert.equal(bill.seconds,Math.ceil(35+direct/5));
  assert.equal(bill.base,60+Math.round(direct/12));
  assert.equal(board.task().available,bill.total);
  board.tick(.1,p);
  p.health-=1;
  board.tick(.1,p);
  assert.equal(board.task().available,bill.base+bill.onTime);
  board.tick(bill.seconds,p);
  assert.equal(board.task().available,bill.base);
  visit(board,p);
  const amount=board.task().available;
  visit(board,p);
  assert.equal(board.data.last,amount);
});

test('a vehicle parked across the stop allows an unobstructed curb handoff with the same validated interaction',()=>{
  const sim=new StreetSimulation(simState());
  const stop=DISPATCH_STOPS[0], p=sim.player, board=sim.dispatch;
  board.start('local',stop);
  // Stand to the right of a single parked vehicle occupying the delivery pin.
  Object.assign(p,{x:stop.x+3.2,z:stop.z});
  Object.assign(sim.body,{y:sim.world.surface(p.x,p.z),yaw:Math.PI/2,pitch:0,grounded:true,aim:false});
  const car={...sim.state.cars[0],id:'parked',x:stop.x,z:stop.z,heading:0,w:2,d:4.5,speed:0,driver:null};
  sim.state.cars=[car];sim.state.traffic=[];sim.state.units=[];
  const marker={x:stop.x,y:sim.world.surface(stop.x,stop.z)+1.2,z:stop.z};
  assert.equal(sim.world.clear(sim.eye(),marker,sim.cars()),false);
  const action=sim.resolve().find(candidate=>candidate.kind==='courier');
  assert.equal(action?.enabled,true);
  assert.equal(sim.dispatchArrival.ready,true);
  assert.ok(sim.world.clear(sim.eye(),sim.dispatchArrival.point,sim.cars()));
  assert.deepEqual(board.target,stop);
  sim.body.y+=7;
  sim.finishInteract(action);
  assert.equal(board.active.stage,0);
  sim.body.y-=7;
  sim.finishInteract(action);
  assert.equal(board.active.stage,1);
  assert.equal(sim.dispatchArrival,undefined);
  sim.finishInteract(action);
  assert.equal(board.active.stage,1);
});
