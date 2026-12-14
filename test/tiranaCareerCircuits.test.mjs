import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICT_CIRCUITS, circuitChoices, circuitStop } from '../webapp/src/games/tiranastreets-november/street-career/districtCircuits.mjs';
import { DistrictDispatch, normalizeDispatch } from '../webapp/src/games/tiranastreets-november/street-career/districtDispatch.mjs';
import { StreetSimulation } from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import { createCampaign } from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import { createState, FREE_ROAM, MISSIONS } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { WEAPONS, STARTER_WEAPON } from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';

const runner=()=>({cash:0,health:100,x:0,z:0});
function visit(d,p) {
  const id=d.targetId;
  const message=d.visit(id,Object.assign(p,d.target));
  assert.ok(message,id);
  assert.equal(d.visit(id,p),'','duplicate handoff');
}
function complete(d,p,seconds) {
  while(d.active){
    d.tick(seconds,p);
    visit(d,p);
  }
}

test('six closed circuits cover all handoffs and only settle once at the desk',()=>{
  const coverage=new Set();
  assert.equal(DISTRICT_CIRCUITS.length,6);
  for(const c of DISTRICT_CIRCUITS){
    c.order.forEach(id=>coverage.add(id));
    const d=new DistrictDispatch(),p=runner();
    assert.ok(d.start('circuit:'+c.id,p));
    assert.equal(d.start('priority',p),false);
    assert.equal(d.chooseNext(c.urgent),false);
    d.tick(500,p);
    assert.equal(d.active.time,0);
    const agreed=d.task().bill;
    assert.equal(d.target.id,c.depot);
    visit(d,p);
    assert.equal(d.swap(),false);
    const prior=d.targetId;
    const option=circuitChoices(d.active).find(a=>a.stop.id===c.urgent);
    assert.ok(option.delta>=0);
    assert.ok(d.chooseNext(c.urgent));
    assert.deepEqual(d.task().bill,agreed);
    assert.equal(d.visit(prior,Object.assign(p,circuitStop(c.urgent))),'');
    assert.equal(d.target.id,c.urgent);
    d.tick(12,p);
    visit(d,p);
    assert.equal(d.task().circuit.rush,'earned');
    assert.equal(d.chooseNext(c.urgent),false);
    while(!d.task().circuit.back) {
      assert.equal(d.chooseNext(c.depot),false);
      d.tick(12,p);
      visit(d,p);
    }
    assert.equal(d.task().nextDrive,0);
    assert.equal(d.task().nextWalk,0);
    assert.equal(d.target.id,c.depot);
    assert.equal(d.data.completed,0);
    assert.equal(p.cash,0);
    visit(d,p);
    assert.equal(p.cash,agreed.total);
    assert.equal(d.data.completed,1);
    assert.equal(d.receipt.circuit.stamps.length,c.order.length-2);
    assert.equal(d.receipt.via,d.receipt.circuit.stamps.map(s=>s.name).join(' → '));
    assert.equal(d.receipt.circuit.medal,3);
    assert.equal(d.data.records[c.id].runs,1);
    assert.equal(d.receipt.circuit.personalBest,true);
  }
  assert.equal(coverage.size,27);
});

test('late and damaged orders give the correct fee and never erase a better medal or best time',()=>{
  const d=new DistrictDispatch(),p=runner();
  d.start('circuit:avenue',p);
  complete(d,p,5);
  const first=d.data.records.avenue;
  assert.equal(first.bestMs,20000);
  d.start('circuit:avenue',p);
  const bill=d.task().bill;
  visit(d,p);
  p.health=85;
  d.tick(bill.seconds,p);
  assert.equal(d.task().circuit.rush,'missed');
  assert.equal(d.task().available,bill.base);
  complete(d,p,20);
  assert.equal(d.receipt.circuit.medal,1);
  assert.equal(d.receipt.circuit.personalBest,false);
  assert.deepEqual(d.data.records.avenue,{...first,runs:2});
  assert.equal(d.receipt.earned,bill.base);
  assert.equal(d.data.streak,0);
  p.cash=9999998;
  d.start('circuit:market',p);
  visit(d,p);
  d.tick(250,p);
  assert.equal(d.task().circuit.rush,'missed');
  complete(d,p,5);
  assert.equal(d.receipt.circuit.medal,2);
  assert.equal(d.receipt.paid,2);
  assert.equal(p.cash,10000000);
});

test('ordered splits, condition and records survive the existing Career save and story suspension',()=>{
  const p=runner(),d=new DistrictDispatch(),campaign=createCampaign(MISSIONS,WEAPONS,STARTER_WEAPON);
  d.start('circuit:market',p);
  complete(d,p,21);
  d.start('circuit:crosscity',p);
  visit(d,p);
  assert.ok(d.chooseNext('zogu'));
  d.tick(100,p);
  visit(d,p);
  p.health=94;
  d.tick(42,p);
  visit(d,p);
  let payload;
  const store={getItem:()=>payload,setItem:(k,v)=>{payload=v;}};
  assert.ok(campaign.save(store,{...campaign.fresh(),dispatch:d.data}));
  const story=campaign.begin(campaign.load(store),'first-shift');
  const restored=new DistrictDispatch(campaign.abandon(story).dispatch);
  assert.deepEqual(restored.data,d.data);
  assert.equal(restored.task().circuit.rush,'earned');
  assert.deepEqual(restored.task(),d.task());
  assert.equal(restored.targetId,d.targetId);
  assert.equal(restored.cancel(),true);
  assert.equal(restored.data.records.crosscity,undefined);
  assert.equal(restored.data.records.market.runs,1);
  assert.equal(restored.data.streak,0);
});

test('invalid saves cannot add, skip or duplicate signed stops or import the fee',()=>{
  const p=runner(),d=new DistrictDispatch();
  assert.equal(d.start('circuit:bogus',p),false);
  d.start('circuit:avenue',p);
  for(let i=0;i<3;i++){d.tick(9,p);visit(d,p);}
  const stops=[...d.active.stops];
  stops[2]=stops[1];
  for(const patch of [{circuit:'bogus'},{stops},{stage:4},{stage:-1},{stage:.5},{splits:[11,5]},
    {splits:[11,NaN]},{splits:[1,9999]},{splits:[]},{time:-1},{condition:102}]){
    assert.equal(normalizeDispatch({active:{...d.active,...patch}}).active,null);
  }
  const bad=new DistrictDispatch({active:{...d.active,total:1e7,rush:1e7},
    records:{avenue:{medal:9,runs:1,bestMs:1},foreign:{medal:3,runs:1,bestMs:1}}});
  assert.deepEqual(bad.data.records,{});
  assert.deepEqual(bad.task(),d.task());
});

test('real Career fixed steps, physical handoffs, signed receipts and checkpoints stay in sync',()=>{
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'solo');
  const sim=new StreetSimulation(state);
  const step=n=>{for(let i=0;i<n;i++)sim.step(1/60);};
  const d=sim.dispatch,p=sim.player;
  const initial=p.cash;
  assert.ok(d.start('circuit:avenue',p));
  for(let i=0;i<5;i++){
    const target=d.target;
    let choice;
    for(const yaw of [-Math.PI/2,Math.PI/2,0,Math.PI]){
      const x=target.x+1.3*Math.sin(yaw),z=target.z+1.3*Math.cos(yaw);
      const y=sim.world.surface(x,z);
      if(!sim.world.clearance({x,y:y+.08,z},1.78,.36))continue;
      Object.assign(p,{x,z});
      Object.assign(sim.body,{y,yaw,pitch:0,grounded:true,aim:false});
      sim.setIntent({yaw,pitch:0});
      choice=sim.resolve().find(a=>a.kind==='courier'&&a.enabled);
      if(choice)break;
    }
    assert.ok(choice,target.name);
    assert.equal(sim.dispatchArrival.desk,!i?'collect':i===4?'return':'deliver');
    assert.equal(sim.dispatchArrival.packages,Math.min(3,4-i));
    const id=d.targetId;
    assert.ok(sim.execute('interact',id));
    step(32);
    assert.notEqual(d.targetId,id);
    if(!i){
      const time=d.active.time;
      sim.pause();step(60);
      assert.equal(d.active.time,time);
      sim.resume();
      assert.ok(sim.beginMission('first-shift'));step(16);
      assert.equal(sim.dispatchTask(),undefined);
      assert.equal(d.active.time,time);
      assert.ok(sim.beginMission(FREE_ROAM.id));
    }
  }
  assert.equal(d.active,null);
  assert.equal(p.cash,initial+d.data.last);
  assert.equal(sim.events.filter(e=>e.kind==='checkpoint'&&e.targetId?.startsWith('dispatch:')).length,5);
});

test('express-first orders forecast and persist a real alternative without changing the quote',()=>{
  const p=runner(),d=new DistrictDispatch();
  for (const c of DISTRICT_CIRCUITS) {
    assert.ok(c.shortestTrip.metres<=c.express.metres);
    assert.equal(c.shortestTrip.metres,c.metres);
    assert.ok(c.express.rushArrival<c.rushLimit&&c.express.rushArrival<c.shortestTrip.rushArrival);
    assert.equal(c.express.order[1],c.urgent);
    assert.deepEqual([...c.express.order].sort(),[...c.order].sort());
    assert.ok(d.start('circuit:'+c.id,p));
    const bill=d.task().bill;
    const records=structuredClone(d.data.records);
    assert.ok(d.cancel());
    assert.ok(d.start('express:'+c.id,p));
    assert.deepEqual(d.task().bill,bill);
    assert.equal(d.target.id,c.depot);
    visit(d,p);
    assert.equal(d.target.id,c.urgent);
    const choices=circuitChoices(d.active);
    assert.equal(choices[0].leg,null);
    assert.equal(choices.reduce((s,r)=>s+(r.leg??0),0),c.express.metres);
    d.tick(c.express.rushArrival,p);
    visit(d,p);
    const resumed=new DistrictDispatch(JSON.parse(JSON.stringify(d.data)));
    assert.deepEqual(resumed.data.records,records);
    assert.deepEqual(resumed.active.stops,c.express.order);
    assert.equal(resumed.task().circuit.rush,'earned');
    assert.equal(resumed.active.stage,2);
    const before=p.cash;
    complete(resumed,p,8);
    assert.equal(p.cash,before+bill.total);
    assert.equal(resumed.receipt.circuit.stamps[0].name,circuitStop(c.urgent).name);
    assert.equal(resumed.data.records[c.id].runs,1);
    assert.ok(d.cancel());
  }
  assert.equal(d.start('express:bogus',p),false);
});
