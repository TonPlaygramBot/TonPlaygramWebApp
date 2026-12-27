import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {stepState,emptyInput} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {vehicleSeparation} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {vehicleBlocks} from '../webapp/src/games/tiranastreets-november/shared/forceTactics.mjs';

const dt=1/60;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const barrier=(x,z,w,h=5)=>({id:'wall',p:[[x-w,z],[x+w,z],[x+w,z+.18],[x-w,z+.18]],h,baseY:groundHeight(x,z)});
const cop=(id,x,z)=>({id,x,z,kind:'police',health:100,heading:0,speed:0,motion:'walk',
  forceCharacter:'patrol_officer',weapon:'',nextShot:0,anim:'idle'});

function scene(solids=[],mode='solo'){
  const p={id:'local',x:0,z:0,health:100,armor:0,wanted:75,lastCrime:0,lastDamage:-100,
    inventory:{},input:emptyInput(),inputAt:-100,heading:0,speed:0};
  const s={mode,missionId:'free-roam',phase:'active',elapsed:0,difficulty:'normal',players:{local:p},
    npcs:[],units:[],cars:[],traffic:[],effects:[],effectSeq:0,policeVersion:1,dispatchQueue:{},pickups:[]};
  const sim=new StreetSimulation(s,new StreetWorld(solids,false),{civicWalk:false});
  // Exercise the live city hooks but control the suspect's trajectory exactly.
  const tick=(frames=1,move=()=>{})=>{
    for(let i=0;i<frames;i++){
      move();
      sim.body.y=groundHeight(p.x,p.z)+.08;
      stepState(s,dt,{life:sim.hooks.life,movePlayer(){}});
    }
  };
  const patrol=(z=14)=>{
    const unit={id:'unit',kind:'patrol',driver:'npc',role:'patrol',forceVehicle:'patrol_sedan',
      model:'police',home:{x:0,z},x:0,z,speed:0,heading:0,target:p.id,duty:'responding',
      responding:true,path:[],pathIndex:0,nextRoute:0,squadId:'pair'};
    const crew=[0,1].map(seat=>({...cop('seat-'+seat,0,z),unit:unit.id,seat,squadId:'pair',motion:'drive'}));
    s.npcs.push(...crew);s.units.push(unit);return {unit,crew};
  };
  return {sim,p,s,tick,patrol};
}

test('a solo street officer closes on a running suspect but can be outrun by sprinting',()=>{
  const {p,s,sim,tick}=scene(),n=cop('foot',0,17);
  s.npcs.push(n);p.speed=6.2;sim.body.travelZ=-p.speed;
  const run=()=>{p.z-=p.speed*dt;};
  tick(180,run);
  assert.equal(n.anim,'run');assert.ok(n.speed>6.2&&n.speed<10);
  const gap=distance(p,n);
  assert.ok(gap<17&&gap>10,gap);
  p.speed=10;sim.body.travelZ=-10;
  tick(120,run);
  assert.ok(distance(p,n)>gap+4);
  assert.equal(s.effects.length,0);
});

test('an unseen turn preserves the last observed position, then sight can be regained or lost for good',()=>{
  const {p,s,sim,tick}=scene(),n=cop('foot',0,22);
  s.npcs.push(n);p.speed=6;tick();
  const report={...n.lastSeen},at=n.lastSeenAt;
  sim.world.indexSolid(barrier(0,-2,80));
  Object.assign(p,{z:-6,x:20});
  tick(60);
  assert.equal(p.searching,true);
  assert.deepEqual(n.lastSeen,report);assert.equal(n.lastSeenAt,at);
  assert.ok(n.z<19&&Math.abs(n.x)<.2,'keeps running to the report');
  p.z=1;tick();
  assert.equal(p.searching,false);assert.ok(n.lastSeenAt>at);
  assert.deepEqual(n.lastSeen,{x:20,z:1});
  p.z=-6;tick(25*60);
  assert.equal(p.wanted,0);assert.equal(p.searching,false);
  assert.equal(s.effects.length,0);
});

test('delayed backup uses the original call and cannot read a hidden switch of vehicle',()=>{
  const {p,sim,s,patrol,tick}=scene([barrier(0,8,100)]);
  const {unit}=patrol(30);
  Object.assign(unit,{target:null,duty:'standby',responding:false});
  tick();p.x=24;p.carId='unseen';tick(200);
  assert.equal(unit.target,null);
  tick(20);
  assert.equal(unit.target,p.id);assert.equal(unit.duty,'search');
  assert.equal(unit.lastSeen.x,0);assert.equal(unit.lastSeen.carId,undefined);
  assert.equal(unit.lastSeenAt,dt);
  assert.equal(sim.hooks.life.pursuit.report.at,dt);
  p.wanted=0;tick();
  assert.equal(unit.target,null);assert.equal(unit.responding,false);
  assert.equal(s.units.length,1);
});

test('a patrol keeps pace inside the old dismount radius, brakes behind the car and never clips it',()=>{
  const {p,s,patrol,tick}=scene(),{unit,crew}=patrol();
  const car={id:'getaway',driver:p.id,heading:0,model:'sedan',x:0,z:0,speed:8};
  s.cars.push(car);p.speed=8;p.carId=car.id;
  let peak=0,braked=false;
  for(let i=0;i<480;i++){
    if(i===240)car.speed=p.speed=0;
    car.z=p.z-=p.speed*dt;
    tick();
    peak=Math.max(peak,unit.speed);braked||=unit.braking;
    assert.ok(!vehicleSeparation(unit,car));
    assert.ok(crew.every(n=>!n.deployed&&n.motion==='drive'&&distance(n,unit)<.01));
  }
  assert.ok(peak>9);assert.ok(braked);
  assert.ok(unit.speed<.5&&distance(unit,car)<13);
});

test('a stopped patrol dismounts at a free side, follows on foot and must reboard before driving off',()=>{
  const {p,s,patrol,tick}=scene([barrier(-1.8,13.35,.35),barrier(-1.8,14.55,.35)]),{unit,crew}=patrol();
  p.speed=6;
  tick(90);
  assert.ok(crew.every(n=>n.deployed&&n.motion==='walk'&&n.z<12));
  assert.equal(unit.speed,0);
  const position={...unit};
  Object.assign(p,{carId:'getaway',z:-18,speed:6});
  let returned=false;
  for(let i=0;i<300;i++){
    const before=crew.map(n=>({...n}));
    tick();
    for(const [j,n] of crew.entries()){
      if(before[j].deployed&&!n.deployed)assert.ok(distance(before[j],unit)<3,'returns to the door');
      if(n.deployed)assert.ok(distance(n,before[j])<.16);
    }
    if(crew.some(n=>n.deployed)){
      assert.equal(unit.speed,0);assert.equal(distance(unit,position),0);
    }else if(unit.speed>1){returned=true;break;}
  }
  assert.ok(returned);assert.equal(s.npcs.length,2);
});

test('an arrest chase detours around parked vehicles without walking or spraying through them',()=>{
  const {sim,s,p,tick}=scene(),n=cop('foot',0,12);
  s.npcs.push(n);sim.arrest.provoke(n,'unarmed');
  const parked={id:'parked',x:0,z:6,heading:0,speed:0,model:'sedan'};
  s.cars.push(parked);
  let detour=false;
  for(let i=0;i<480&&p.arrest.phase==='pursuit';i++){
    tick();
    assert.ok(!vehicleBlocks(n,n,parked,.32));
    detour||=Math.abs(n.x)>1.4;
  }
  assert.ok(detour);assert.equal(p.arrest.phase,'spray');
  assert.ok(s.elapsed>=4&&distance(n,p)<2.3);
});

test('a low barrier blocks the full car even when the driver can see over it',()=>{
  const {p,patrol,tick}=scene([barrier(0,10,60,.85)]);
  const {unit,crew}=patrol(23);
  p.carId='car';
  tick(240);
  assert.ok(unit.z>12.3&&unit.z<14);
  assert.equal(unit.speed,0);
  assert.ok(crew.every(n=>n.motion==='drive'&&!n.deployed));
});

test('the extra controller is scoped to the solo Career lifecycle',()=>{
  assert.equal(scene([],'royale-local-3d').sim.hooks.life.pursuit,undefined);
  assert.equal(scene([],'coop').sim.hooks.life.pursuit,undefined);
});
