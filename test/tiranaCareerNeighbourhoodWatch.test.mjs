import test from 'node:test';
import assert from 'node:assert/strict';
import {PolicePursuit} from '../webapp/src/games/tiranastreets-november/street-career/PolicePursuit.mjs';
import {ArrestSimulation} from '../webapp/src/games/tiranastreets-november/street-career/ArrestSimulation.mjs';
import {applyCityTraffic,openCityEvents} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {createFootPatrols} from '../webapp/src/games/tiranastreets-november/shared/patrols.mjs';
import {updateWatch,quietStreet,watchOnDuty} from '../webapp/src/games/tiranastreets-november/street-career/neighbourhoodWatch.mjs';
import {WORLD,SPAWN} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';

const closure={x:0,z:0,s:0,c:1,length:72};
const pair=(id,x,z)=>[0,1].map(i=>({id:id+i,x:x+i*7,z,kind:'police',patrol:true,role:'street-patrol',
  squadId:id,forceCharacter:'patrol_officer',path:[{x,z},{x:x+7,z}],motion:'walk',health:100}));
function street(){
  const npcs=[...pair('a',250,-20),...pair('b',450,0),...pair('c',20,-70)];
  const state={mode:'solo',missionId:'free-roam',elapsed:12,npcs};
  const player={id:'local',x:251,z:-20,wanted:55,lastCrime:11.8,health:100,weapon:''};
  const sim={state,player,body:{y:groundHeight(player.x,player.z)+.08},eye:()=>({y:1.66}),event(){},combat:{emit(){}}};
  sim.arrest=new ArrestSimulation(sim);
  const pursuit=new PolicePursuit(sim);
  const grids={people:{near:()=>npcs},vehicles:{near:()=>[]}};
  const observe=(visible=true)=>pursuit.observe(player,{clear:()=>visible},grids);
  updateWatch(state,[closure]);
  return {sim,player,state,pursuit,observe};
}

test('original paired routes cover outer sectors and retain a fixed local Career population',()=>{
  const npcs=createFootPatrols(WORLD,SPAWN,32,true);
  const state={npcs,mode:'solo',missionId:'free-roam',traffic:[]};
  const before=npcs.map(n=>[n.id,n.squadId,n.x,n.z,n.path]);
  const schedule=openCityEvents(1234567);
  applyCityTraffic(state,schedule);
  applyCityTraffic(state,schedule);
  assert.equal(npcs.length,32);
  assert.deepEqual(npcs.map(n=>[n.id,n.squadId,n.x,n.z,n.path]),before);
  for(const role of ['operacionale','shqiponja','plainclothes']){
    const team=npcs.filter(n=>n.role===role);
    assert.ok(team.some(n=>Math.hypot(n.x-SPAWN.x,n.z-SPAWN.z)>450),role);
    assert.ok(team.every(n=>n.path.every(p=>quietStreet(state,p))));
  }
  applyCityTraffic(state,[]);
  assert.ok(npcs.every(n=>n.role==='street-patrol'));
});

test('an actual nearby witness starts the existing warning and non-lethal custody sequence once',()=>{
  const {sim,state,player,observe,pursuit}=street();
  assert.equal(observe(false),false);
  assert.equal(player.arrest,undefined);
  assert.equal(observe(),true);
  assert.equal(player.arrest.reason,'unarmed');
  assert.equal(player.arrest.officerId,'a0');
  const witness=state.npcs[0],env={pursuit};
  pursuit.follow=()=>{};
  pursuit.canReach=()=>true;
  sim.arrest.officer(witness,player,.016,env);
  assert.equal(player.arrest.phase,'pursuit');
  state.elapsed+=4;
  sim.arrest.officer(witness,player,.016,env);
  assert.equal(player.arrest.phase,'spray');
  sim.arrest.release('');
  observe();
  assert.equal(player.arrest,undefined);
});

test('no new custody from a protest, idle player, old offence, armed conflict or vehicle',()=>{
  for(const change of [{x:52,z:-72},{wanted:0},{lastCrime:1},{weapon:'rifle'},{carId:'car'},{wanted:155}]){
    const {state,player,observe}=street();
    Object.assign(player,change);
    assert.equal(watchOnDuty(state,state.npcs[4]),false);
    observe();
    assert.equal(player.arrest,undefined);
  }
  const {state,player,observe}=street();
  updateWatch(state,[{...closure,x:254}]);
  assert.equal(observe(),false);
  assert.equal(player.arrest,undefined);
  for(const mode of ['coop','royale-local-3d']){
    const other={...state,mode,npcs:pair('other',240,-5)};
    updateWatch(other,[closure]);
    assert.equal(watchOnDuty(other,other.npcs[0]),false);
    assert.equal(other.npcs[0].role,'street-patrol');
  }
});
