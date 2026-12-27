import assert from 'node:assert/strict';
import test from 'node:test';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {markStreet} from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import {moveTrucks,readyTruck,supplyWave} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {canBoard} from '../webapp/src/games/tiranastreets-november/revolucion/vanBoarding.mjs';
import {burnSeconds} from '../webapp/src/games/tiranastreets-november/revolucion/vehicleFire.mjs';
import {districts,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {CombatSimulation} from '../webapp/src/games/tiranastreets-november/street-career/CombatSimulation.mjs';
import {vehicleDamageAppearance} from '../webapp/src/games/tiranastreets-november/street-career/vehicleDamageAppearance.mjs';

const game=(district=1,count=60)=>new CareerMarch({district,serial:123,phase:'riot'},count);
function mark(s,hit,kind='flare') {
  assert.ok(markStreet(s,{kind,id:++s.duel.serial,author:-1},{...hit,material:'metal'}));
}
function advance(s,seconds,check) {
  s.nextEffect=Infinity;
  s.session.director.duration=60;
  for (let i=0;i<seconds*60;i++) {
    step(s,{x:0,y:0},1/60,true);
    check?.();
  }
}

test('Career stages the standing FNSH rank behind the full bodies of both service trucks',()=>{
  for (let district=0;district<7;district++) for (const count of [30,60,100]) {
    const {state:s}=game(district,count);
    const rank=s.duel.actors.filter(a=>a.unit==='fnsh');
    const first=s.trucks.filter(t=>!t.reserveUnit);
    assert.equal(first.length,2);
    for (const a of rank) for(const t of first) {
      assert.ok(a.z<t.z-3.5,`${district}/${count}, officer ${a.id} at ${a.z}, truck ${t.z}`);
    }
  }
});

test('damage cancels only the struck truck and leaves a solid, permanently disabled unit',()=>{
  const march=game(),s=march.state,[t,other]=s.trucks;
  const position=toWorld(1,{x:0,z:-6});
  assert.ok(march.join(position,0,0));
  const unrelated={type:'water',source:other.model,age:-1};
  s.hazards.push({type:'water',source:t.model,age:.2},unrelated);
  supplyWave(t,.2,.2);
  for (let i=0;i<3;i++) mark(s,{vehicle:0},'chalk');
  assert.deepEqual(s.hazards,[unrelated]);
  const z=t.z;
  moveTrucks(s.trucks,90);
  march.leave();
  march.observe(.2,position,false);
  assert.ok(march.join(position,0,0));
  assert.equal(t.state,'offline');
  assert.equal(t.z,z);
  assert.equal(t.offStreet,false);
  assert.equal(t.water,0);
  assert.ok(!readyTruck(t) && !supplyWave(t,.5,.5));
  assert.equal(s.duel.score,1);
});

test('a reachable FNSH officer runs to a panel and sprays before extinguishing',()=>{
  const {state:s}=game(),[t,other]=s.trucks;
  other.water=0;
  const helper=s.duel.actors.find(a=>a.unit==='fnsh');
  Object.assign(helper,{x:t.x+4,z:t.z});
  for (const a of s.duel.actors) if (a!==helper) a.hidden=true;
  mark(s,{vehicle:0});
  let aimed=0;
  advance(s,7,()=>{
    if (helper.extinguishing?.spray) {
      assert.equal(helper.extinguishing.vehicle,t.fire);
      aimed++;
    }
  });
  assert.ok(aimed>100);
  assert.equal(t.fire,null);
  assert.equal(t.charred,false);
  assert.equal(helper.extinguishing,null);
  assert.ok(t.energy>0 && t.water>0 && t.state!=='offline');
});

test('a second working truck spends water on a fire without hitting the crowd',()=>{
  const {state:s}=game(),[target,source]=s.trucks;
  for (const a of s.duel.actors) a.hidden=true;
  mark(s,{vehicle:0});
  assert.ok(!readyTruck(target));
  advance(s,1.7);
  assert.equal(source.rescueJet?.target,target.fire);
  assert.ok(!readyTruck(source) && !s.hazards.length);
  advance(s,3);
  assert.ok(!target.fire && !target.charred);
  assert.ok(source.water<.5 && source.water>0 && readyTruck(source));
});

test('a blocked stream cannot prevent burnout, including for a parked van after leaving',()=>{
  const march=game(),s=march.state,[target]=s.trucks;
  for (const a of s.duel.actors) a.hidden=true;
  s.duel.walls.push({minX:-1,maxX:1,minY:0,maxY:8,minZ:-64,maxZ:0});
  mark(s,{vehicle:0});
  advance(s,burnSeconds+1);
  assert.ok(target.charred && !target.fire && !readyTruck(target));
  assert.equal(target.state,'offline');
  const position=toWorld(1,{x:0,z:-6});
  march.join(position,0,0);
  mark(s,{van:true});
  mark(s,{van:true,custody:true});
  march.leave();
  for (let i=0;i<60;i++) march.observe(.2,position,false);
  assert.ok(s.duel.van.charred && s.duel.van.custody.charred);
  assert.ok(!canBoard(s.duel.van,s.elapsed));
  assert.equal(game().state.trucks[0].charred,false);
});

test('a parked Career car shares the nearest Flaka hit, response and out-of-district wreck deadline',()=>{
  for (const rescued of [true,false]) {
    const march=game(),s=march.state;
    const p=toWorld(1,{x:0,z:0});
    const heading=districts[1].yaw;
    const car={id:'local',model:'sedan',health:140,...toWorld(1,{x:0,z:-6}),heading,speed:0};
    const driven={...car,id:'occupied',driver:'npc'};
    const sim={player:p,state:{cars:[driven,car],elapsed:0,effects:[],effectSeq:0}};
    sim.combat=new CombatSimulation(sim);
    march.join(p,heading,0);
    march.select('flare');
    for (const a of s.duel.actors) a.hidden=true;
    s.nextEffect=Infinity;
    const play=()=>march.play(1/60,p,{x:0,y:0,yaw:heading,pitch:0},true,sim);
    play();
    const impact=sweep(s,{x:0,y:1,z:0},{x:0,y:1,z:-7});
    assert.equal(s.session.field.streetCars[0]?.id,car.id);
    assert.equal(impact?.streetCar,0);
    mark(s,impact);
    play();
    assert.ok(car.burning && !driven.burning && sim.combat.fires.has(car.id));
    if (rescued) {
      for (let i=0;i<300;i++) {
        sim.state.elapsed+=1/60;
        play();
        sim.combat.step(1/60);
      }
      assert.ok(!car.destroyed && !car.charred && !car.burning);
      assert.ok(s.trucks.some(t=>t.water<1));
    } else {
      march.leave();
      sim.state.elapsed=burnSeconds+.1;
      sim.combat.step(1/60);
      assert.ok(car.destroyed && car.charred && !car.burning && !car.exploded);
      assert.equal(car.health,0);
      assert.ok(vehicleDamageAppearance(car).brightness<.1);
    }
    if (march.joined) march.leave();
    assert.ok(march.join(p,heading,0));
    play();
    assert.equal(s.session.field.streetCars.some(q=>q.id===car.id),rescued);
    assert.equal(car.destroyed===true,!rescued);
    assert.equal(sim.combat.fires.size,0);
    assert.equal(driven.health,140);
  }
});
