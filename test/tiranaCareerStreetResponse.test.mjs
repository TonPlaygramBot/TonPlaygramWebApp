import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets-november/shared/streetSafety.mjs';
import {citySpatialGrids,obstacleGap} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {CombatSimulation} from '../webapp/src/games/tiranastreets-november/street-career/CombatSimulation.mjs';
import {ArrestSimulation} from '../webapp/src/games/tiranastreets-november/street-career/ArrestSimulation.mjs';
import {PolicePursuit} from '../webapp/src/games/tiranastreets-november/street-career/PolicePursuit.mjs';
import {updateWatch} from '../webapp/src/games/tiranastreets-november/street-career/neighbourhoodWatch.mjs';
import {MovableBins} from '../webapp/src/games/tiranastreets-november/street-career/city/movableBins.mjs';
import {FIRE_BASES,FireResponse} from '../webapp/src/games/tiranastreets-november/street-career/city/fireResponse.mjs';
import {careerFixtureSolids} from '../webapp/src/games/tiranastreets-november/street-career/city/careerFixtureSolids.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {shardBins} from '../webapp/src/games/tirana-city-completion/shardBins.mjs';

const bins=shardBins(WORLD.roads,groundHeight);
function simulation(){
  const player={x:10,z:10,id:'local',health:100,wanted:0};
  const state={mode:'solo',missionId:'free-roam',players:{local:player},elapsed:0,npcs:[],cars:[],traffic:[],units:[],effects:[],effectSeq:0};
  const body={yaw:0,y:0,interaction:'free',grounded:true};
  const sim={state,player,body,world:new StreetWorld([],false),intent:{x:0,y:1},streetKitOnly:true,
    hooks:{life:{clear:()=>true}},events:[],event(k){this.events.push(k);}};
  sim.combat=new CombatSimulation(sim);
  sim.arrest=new ArrestSimulation(sim);
  sim.hooks.life.pursuit=new PolicePursuit(sim);
  updateWatch(state,[]);
  return sim;
}

test('eight authored containers opposite Shard stay off the road and clear mapped solids',()=>{
  assert.equal(bins.length,8);
  const w=new StreetWorld(undefined,true,'solo');
  assert.equal(w.solids.filter(s=>String(s.id).startsWith('bin:shard-verge-')).length,8);
  for (const b of bins){
    assert.ok(clearStreetPoint(b,.8),b.id);
    const s=w.nearby(b.x,b.z).find(s=>s.id==='bin:'+b.id);
    assert.ok(s?.wheeled);
    assert.ok(w.clearance(b,1.285,.925,s),b.id);
    assert.ok(!w.clearance(b,1.8));
  }
  assert.equal(shardBins([],groundHeight).length,0);
});

test('a push moves only the session polygon, its fire and the lane stop, then police restore the exact spot',()=>{
  const sim=simulation(),b=bins[4];
  const source=Array.from(careerFixtureSolids(WORLD)).find(s=>s.id==='bin:'+b.id);
  const original=structuredClone(source.p);
  const world=sim.world=new StreetWorld([source],false);
  const moves=new MovableBins(sim);
  const dx=Math.sin(b.yaw),dz=Math.cos(b.yaw);
  Object.assign(sim.body,{yaw:b.yaw,y:b.y});
  Object.assign(sim.player,{x:b.x+.86*dx,z:b.z+.86*dz});
  const start={...sim.player};
  const fire={x:b.x,y:b.y+.5,z:b.z};
  sim.combat.fixtureFires.set(source.id,fire);
  for(let i=0;i<152;i++){
    moves.push(1/60);
    sim.player.x-=dx*1.35/60;sim.player.z-=dz*1.35/60;
    sim.state.elapsed+=1/60;
  }
  const bin=moves.moves.get(b.id);
  assert.ok(bin&&Math.hypot(bin.x-b.x,bin.z-b.z)>3);
  assert.ok(world.clearance(b,1.7));
  assert.equal(world.cast({...start,y:b.y+.7},{x:-dx,y:0,z:-dz},6).objectId,source.id);
  assert.ok(Math.abs(fire.x-bin.x)<1e-6);
  assert.deepEqual(source.p,original);
  const car={x:bin.x,z:bin.z+8,heading:0,w:2,d:4};
  assert.ok(obstacleGap(car,moves.moves)<5);
  sim.player.x+=9;
  const n={x:bin.x-1.28*dx,z:bin.z-1.28*dz,health:100,id:'officer',kind:'police',speed:0};
  sim.state.npcs.push(n);
  sim.state.elapsed+=4;
  moves.step();assert.equal(moves.jobs.size,0);
  sim.combat.fixtureFires.clear();sim.state.elapsed+=1;
  moves.step();assert.ok(moves.jobs.has(n));
  for(let i=0;i<360&&moves.moves.size;i++){
    sim.state.elapsed+=1/60;
    moves.officer(n,1/60);
    moves.step();
  }
  assert.equal(moves.moves.size,0);
  assert.equal(obstacleGap(car,moves.moves),Infinity);
  assert.equal(world.clearance(b,1.7),false);
});

test('pushing respects protected districts, surrounding walls and the 40m cell seam',()=>{
  const sim=simulation(),bin={id:'bin:mock',wheeled:true,yaw:0,h:1.285,baseY:groundHeight(38,0)+.065,
    p:[[37.22,-.495],[38.78,-.495],[38.78,.495],[37.22,.495]]};
  const w=sim.world=new StreetWorld([bin,{id:'wall',p:[[43,-2],[44,-2],[44,2],[43,2]],baseY:-5,h:40}],false);
  const moves=new MovableBins(sim);
  Object.assign(sim.player,{x:38,z:.86});sim.body.y=bin.baseY;
  updateWatch(sim.state,[{x:38,z:0,s:0,c:1,length:20}]);
  moves.push(1/60);assert.equal(moves.moves.size,0);
  const s=w.solids[0];
  assert.ok(w.rollBin(s,42,0));assert.ok(!w.nearby(38,0).includes(s));
  assert.equal(w.nearby(42,0).filter(o=>o===s).length,1);
  assert.equal(w.rollBin(s,42.3,0),false);
});

test('an outside pursuit yields to the crowd, without cancelling committed custody',()=>{
  const sim=simulation(),p=sim.player,n={id:'patrol',health:100,x:10,z:9,kind:'police'};
  sim.state.units.push({id:'backup',target:p.id});
  sim.arrest.provoke(n,'flare');
  sim.arrest.protectInCrowd(false);assert.ok(p.arrest);
  sim.arrest.protectInCrowd(true);
  assert.ok(!p.arrest);assert.equal(p.wanted,0);
  assert.equal(sim.state.units[0].duty,'returning');
  p.arrest={phase:'escort'};sim.arrest.protectInCrowd(true);assert.ok(p.arrest);
});

test('an available Shqiponja compact can leave during cuffing, never a motorbike or a wreck',()=>{
  const sim=simulation(),s=sim.state;
  Object.assign(sim.player,{x:1519,z:431});
  const car={driver:'npc',duty:'patrol',role:'shqiponja',forceVehicle:'shqiponja_compact',x:1500,z:424,id:'car'};
  s.units.push({...car,id:'bike',forceVehicle:'shqiponja_bike'},{...car,id:'wreck',destroyed:true},car);
  const n={id:'officer',kind:'police',health:100};
  s.npcs.push({id:'driver',unit:car.id,health:100});
  s.units.push({...car,id:'empty',x:1519,z:431});
  sim.arrest.provoke(n,'unarmed');
  sim.arrest.accept(n,'down');
  assert.equal(sim.arrest.van,car);assert.equal(car.driver,'custody');
  assert.ok(sim.arrest.arrivalLimit<12);
  sim.arrest.pathIndex=sim.arrest.path.length;
  assert.equal(sim.arrest.drive(1/60),false);
  Object.assign(car,{x:1517,z:431});sim.hooks.life.clear=()=>false;
  assert.equal(sim.arrest.drive(1/60),false);
  sim.arrest.release('');assert.equal(car.driver,'npc');
});

test('delayed response uses mapped lane nodes, has a single truck and no instant suppression',()=>{
  const sim=simulation(),b=bins[4],service=sim.combat.response;
  sim.combat.streetImpact({point:b,kind:'wall',objectId:'bin:'+b.id},'flare',{x:0,y:0,z:1});
  sim.state.elapsed=4;service.step(1/60);assert.ok(!service.truck);
  sim.state.elapsed=5;service.step(1/60);
  const truck=service.truck;
  assert.ok(FIRE_BASES.includes(truck.base));
  assert.ok(Math.hypot(truck.x-truck.base.x,truck.z-truck.base.z)<30);
  assert.ok(service.path.length>10);
  assert.ok(citySpatialGrids(sim.state).vehicles.near(truck.x,truck.z,5).includes(truck));
  assert.equal(sim.combat.fixtureFires.size,1);
});

test('a truck follows a lane, sprays only on arrival and returns, while a disconnected site never spawns one',()=>{
  for(const connected of [true,false]){
    const sim=simulation(),x=1500,z=424;
    const service=new FireResponse(sim,()=>connected?[{x:x-32,z},{x,z}]:[]);
    const site={x,z,y:groundHeight(x,z)+.75,until:300};
    sim.combat.fixtureFires.set('trunk:tree',site);service.alert('trunk:tree',site);
    let sprayed=0;
    for(let i=0;i<500;i++){
      sim.state.elapsed+=.05;service.step(.05);
      if(service.truck?.phase==='hose')sprayed+=.05;
    }
    assert.equal(sim.combat.fixtureFires.size,connected?0:1);
    assert.ok(connected?sprayed>=2.9:sprayed===0);
    assert.equal(sim.events.filter(k=>k==='fire-out').length,connected?1:0);
    assert.equal(service.calls.size,0);
  }
});
