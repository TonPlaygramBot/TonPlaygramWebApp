import test from 'node:test';
import assert from 'node:assert/strict';
import { CareerKitSimulation } from '../webapp/src/games/tiranastreets-november/street-career/city/careerKitSimulation.mjs';
import { CareerMarch } from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import { openCityEvents } from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import { kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { novaPulses } from '../webapp/src/games/tiranastreets-november/revolucion/nova.mjs';
import { CombatSimulation } from '../webapp/src/games/tiranastreets-november/street-career/CombatSimulation.mjs';

import { StreetWorld } from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import { careerFixtureSolids } from '../webapp/src/games/tiranastreets-november/street-career/city/careerFixtureSolids.mjs';

function street(stop='air') {
  const kit=new CareerKitSimulation();
  const player={id:'local',x:0,z:0,health:86,weapon:'pistol',wanted:0,inventory:{pistol:{ammo:5}}};
  const state={mode:'solo',missionId:'free-roam',phase:'active',elapsed:0,npcs:[],effects:[],effectSeq:0};
  const car={id:'test-car',x:0,z:-2.4,speed:0,health:120,heading:0};
  const provoked=[];
  const sim={state,player,access:{},body:{y:5,yaw:0,pitch:0,stamina:100,interaction:'free'},
    world:{cast(from,d,range){
      const t=(-2-from.z)/d.z,block=stop!=='air' && t>=0 && t<=range;
      const distance=block?t:range;
      return {kind:block?stop:'air',objectId:block?car.id:undefined,distance,
        point:{x:from.x+d.x*distance,y:from.y+d.y*distance,z:from.z+d.z*distance}};
    }},
    eye:()=>({x:0,y:6.3,z:0}),cars:()=>stop==='car'?[car]:[],
    arrest:{provoke:(target,reason)=>provoked.push([target.id,reason])},
    damage:(target,amount)=>{target.health-=amount;}};
  sim.combat=new CombatSimulation(sim);
  function run(steps,held=false) {
    for(let i=0;i<steps;i++) {
      const intent={fire:held};
      kit.filter(intent);
      if (kit.active) assert.equal(intent.fire,false);
      state.elapsed+=1/60;
      kit.step(sim,1/60);
    }
  }
  return {kit,sim,player,state,car,provoked,run};
}

test('all six Revolucion items can be selected and used on a quiet Career street without a district',()=>{
  for(const kind of Object.keys(kits)) {
    const {kit,sim,player,run}=street();
    assert.equal(kit.select(kind),true);
    const stock=kit.ammo[kind];
    kit.fireEdge('down');
    run(36);
    assert.ok(sim.body.stamina<100);
    if(kind!=='pad'){
      assert.equal(kit.ammo[kind],stock-1);
      assert.equal(kit.duel.shots[0].kind,kind);
      assert.ok(kit.duel.shots[0].y>5);
    }
    if (kind==='nova') {
      run(191);
      assert.equal(kit.duel.player.action.pulses,novaPulses);
      assert.equal(kit.ammo[kind],stock-1);
    }
    run(350);
    assert.equal(kit.status().busy,false);
    assert.equal(player.weapon,'pistol');
    assert.equal(player.inventory.pistol.ammo,5);
  }
});

test('obstructions stop the release and police react only to actual player contacts',()=>{
  for (const cover of ['wall','air']) for(const kind of ['pad','chalk','ink','bloom']) {
    const {kit,player,state,provoked,run}=street(cover);
    const officer={id:'p1',kind:'police',x:0,y:5,z:kind==='pad'?-1:-4,health:100};
    state.npcs.push(officer);
    kit.select(kind);
    run(10,true);
    if(kind==='ink') {run(50,true); assert.equal(kit.duel.shots.length,0);}
    run(80);
    const hit=kind!=='bloom' && (kind==='pad'||cover==='air');
    assert.equal(provoked.length,hit?1:0);
    assert.equal(player.wanted,hit?55:0);
    assert.equal(officer.health,hit?100-kits[kind].points:100);
  }
});

test('parked vehicles use the Career Flaka fire and damage clocks',()=>{
  const {kit,sim,car,player,run}=street('car');
  kit.select('flare');
  run(1,true);
  run(56);
  assert.equal(car.burning,true);
  assert.ok(player.wanted>0);
  assert.ok(sim.combat.fires.has(car.id));
  run(550);
  sim.combat.step(1/60);
  assert.equal(car.charred,true);
  assert.equal(sim.combat.fires.size,0);
});

test('one bag follows Turi through a march, pause, cancelled gestures and explicit holstering',()=>{
  const {kit,sim,run}=street();
  const m=new CareerMarch(openCityEvents(5040000)[0],30);
  assert.equal(kit.select('pistol'),false);
  kit.select('ink');
  run(32,true);
  kit.fireEdge('cancel');
  run(30);
  assert.equal(kit.ammo.ink,32);
  run(1,true);
  run(42);
  assert.equal(kit.ammo.ink,31);
  m.join(m.target(),0,0);
  kit.join(m);
  assert.equal(kit.active,false);
  assert.equal(m.kit,'ink');
  assert.equal(m.state.duel.player.ammo,kit.ammo);
  m.state.duel.player.ammo.ink--;
  m.select('flare');
  m.leave();
  kit.leave(m);
  assert.equal(kit.kit,'flare');
  assert.equal(kit.active,false);
  assert.equal(kit.ammo.ink,30);
  kit.select('chalk');
  run(10,true);
  kit.pause();
  run(30);
  assert.equal(kit.ammo.chalk,12);
  run(1,true);
  kit.holster();
  const held={fire:true};
  kit.filter(held);
  assert.equal(held.fire,false);
  kit.filter({fire:false});
  const next={fire:true};
  kit.filter(next);
  assert.equal(next.fire,true);
  kit.select('nova');
  sim.player.carId='driver';
  run(1,true);
  assert.equal(kit.active,false);
});

test('mapped bins and booths stop the walker and throws on the same rotated faces',t=>{
  const fixtures=Array.from(careerFixtureSolids(WORLD));
  const bins=fixtures.filter(s=>s.id.startsWith('bin:'));
  const kiosks=fixtures.filter(s=>s.id.startsWith('kiosk:'));
  t.diagnostic(JSON.stringify({bins:bins.length,kiosksAndCoolers:kiosks.length}));
  assert.ok(bins.length>=600 && kiosks.length>=34);
  assert.equal(new Set(fixtures.map(s=>s.id)).size,fixtures.length);
  for (const s of fixtures) {
    // Some mapped recycling stations have adjacent containers. Check
    // each individual face without putting the ray inside its neighbour.
    const world=new StreetWorld([s],false);
    const [a,b,c]=s.p,x=(a[0]+c[0])/2,z=(a[1]+c[1])/2,y=s.baseY+s.h*.6;
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const dir={x:(a[1]-b[1])/d,y:0,z:(b[0]-a[0])/d};
    const from={x:(a[0]+b[0])/2-dir.x*.1,y,z:(a[1]+b[1])/2-dir.z*.1};
    const hit=world.cast(from,dir,1);
    assert.equal(hit.objectId,s.id);
    assert.ok(Math.abs(hit.distance-.1)<1e-6);
    assert.equal(world.clearance({x,y:s.baseY+.08,z},1.7),false);
    assert.equal(world.fracture(s.id,hit.point,1),null);
  }
});

test('swept stones, slingshot and Flaka stop at the first face and only ignite eligible contacts',()=>{
  const wall=(id,z)=>({id,fixture:true,baseY:5,h:2,p:[[-1,z],[1,z],[1,z-.2],[-1,z-.2]]});
  for (const kind of ['chalk','ink','flare']) for (const id of ['wall','trunk:lake-wood/1','bin:node/1','kiosk:node/2','signal:node/2']) {
    const {kit,sim,state,run}=street();
    sim.world=new StreetWorld([wall(id,-3),wall('bin:hidden',-3.25)],false);
    kit.select(kind);
    run(1,true);run(54);
    const hits=state.effects.filter(e=>e.kind==='hit');
    assert.equal(hits.length,1);
    const [hit]=hits;
    assert.deepEqual([hit.weapon,hit.objectId,hit.nz],[kind,id,1]);
    assert.ok(Math.abs(hit.z+3)<1e-7 && hit.incident.z<0);
    const burns=kind==='flare' && /^(trunk|bin|kiosk):/.test(id);
    assert.equal(sim.combat.fixtureFires.size,burns?1:0);
    assert.deepEqual(sim.combat.fireSources(sim.player).map(p=>p.z),burns?[hit.z]:[]);
    kit.holster();state.elapsed+=10;sim.combat.step(1/60);
    assert.equal(sim.combat.fixtureFires.size,0);
  }
});

test('Flaka stops civilian traffic including motorbikes, keeps a local burn and leaves one charred wreck',()=>{
  for(const bikeType of ['street-motorcycle','city-scooter',undefined,'city-bicycle']){
    const {kit,sim,state,car,run}=street('car');
    Object.assign(car,{bikeType,npcDriver:true,speed:7});
    kit.select('flare');run(1,true);run(55);
    if (bikeType==='city-bicycle') {assert.equal(sim.combat.fires.size,0);continue;}
    assert.ok(car.burning && !car.speed);
    const fire=sim.combat.fires.get(car.id),source=sim.combat.fireSources(sim.player)[0];
    assert.ok(Math.abs(source.z+2)<1e-7);
    car.x+=2;
    assert.ok(Math.abs(sim.combat.fireSources(sim.player)[0].x-source.x-2)<1e-7);
    state.elapsed=fire.started+4;sim.combat.step(1/60);
    assert.ok(Math.abs(fire.street.fire.age-4)<1e-6);
    state.elapsed=fire.until;sim.combat.step(1/60);sim.combat.step(1/60);
    assert.ok(!car.burning && car.charred && car.destroyed);
    assert.equal(state.effects.filter(e=>e.kind==='vehicle-disabled').length,1);
    assert.equal(state.effects.filter(e=>e.kind==='vehicle-explosion').length,0);
  }
});

for (const kind of ['staff','bat']) test(kind+' pickup stays in the same bag, hits once inside reach and respects nearby cover',()=>{
  for (const [z,cover,hit] of [[-1.18,false,true],[-2.2,false,false],[-1.18,true,false]]) {
    const {kit,sim,state,run,provoked}=street();
    const actor={id:'pedestrian',kind:'walker',x:0,y:5,z,health:100};
    state.npcs.push(actor);
    if (cover) sim.world=new StreetWorld([{id:'kiosk:cover',baseY:5,h:2.6,fixture:true,
      p:[[-2,-.72],[2,-.72],[2,-.80],[-2,-.80]]}],false);
    assert.deepEqual([kit.ammo.ink,kit.ammo.flare,kit.ammo[kind]],[32,12,0]);
    assert.ok(kit.select(kind));
    run(1,true);
    run(10);
    assert.equal(actor.health,100);
    assert.equal(kit.hands().open,false);
    assert.ok(kit.hands().left);
    run(50);
    assert.equal(kit.ammo[kind],1);
    assert.equal(kit.duel.shots.length,0);
    assert.equal(provoked.length,hit?1:0);
    assert.equal(actor.health,hit?82:100);
    assert.equal(state.effects.filter(e=>e.kind==='hit' && e.objectId==='kiosk:cover').length,cover?1:0);
    const m=new CareerMarch(openCityEvents(0)[0],30);
    m.join(m.target(),0,0);
    kit.join(m);
    assert.equal(m.kit,kind);
    assert.equal(m.state.duel.player.ammo,kit.ammo);
    m.leave();
    kit.leave(m);
    assert.equal(kit.ammo[kind],1);
  }
});

test('the mapped shelter stops a hit on its glazing and keeps the entrance clear',()=>{
  const panels=Array.from(careerFixtureSolids(WORLD)).filter(s=>s.id.startsWith('shelter:'));
  assert.ok(panels.length>=4 && panels.length%4===0);
  const world=new StreetWorld(panels.slice(0,4),false);
  const back=panels[1], [a,b,c]=back.p;
  const center={x:(a[0]+c[0])/2,z:(a[1]+c[1])/2,y:back.baseY+1};
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dir={x:(b[1]-a[1])/d,y:0,z:(a[0]-b[0])/d};
  const from={x:center.x-1.4*dir.x,y:center.y,z:center.z-1.4*dir.z};
  assert.equal(world.cast(from,dir,1).kind,'air');
  const hit=world.cast(from,dir,2);
  assert.equal(hit.objectId,back.id);
  const {sim}=street();
  sim.combat.streetImpact(hit,'flare',dir);
  assert.ok(sim.combat.fixtureFires.has(back.id));
});

test('Career fireworks and flare give one civilian reaction per volley',()=>{
  for (const kind of ['nova','flare']) {
    const {kit,state,run,provoked}=street();
    const npc={id:1,kind:'walker',x:0,y:5,z:-1.8,health:100};
    state.npcs.push(npc);
    kit.select(kind);
    run(1,true);run(110);
    assert.equal(provoked.length,1);
    assert.equal(npc.health,kind==='nova'?91:86);
  }
});
