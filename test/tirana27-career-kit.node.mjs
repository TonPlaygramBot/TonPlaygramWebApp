import test from 'node:test';
import assert from 'node:assert/strict';
import { CareerKitSimulation } from '../webapp/src/games/tiranastreets-november/street-career/city/careerKitSimulation.mjs';
import { CareerMarch } from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import { openCityEvents } from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import { kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { novaPulses } from '../webapp/src/games/tiranastreets-november/revolucion/nova.mjs';
import { CombatSimulation } from '../webapp/src/games/tiranastreets-november/street-career/CombatSimulation.mjs';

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
  assert.equal(kit.ammo.ink,16);
  run(1,true);
  run(42);
  assert.equal(kit.ammo.ink,15);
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
  assert.equal(kit.ammo.ink,14);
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
