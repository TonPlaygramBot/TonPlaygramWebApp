import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, MISSIONS } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { WEAPONS, STARTER_WEAPON } from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import { createCampaign, STREET_SAVE_KEY } from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import { StreetSimulation } from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import { StreetWorld } from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import { arcadeActionCue } from '../webapp/src/games/tiranastreets-november/street-career/arcadeActionCue.mjs';
import { groundHeight } from '../webapp/src/games/tirana-east/terrainCore.mjs';
import { captureCheckpoint, restoreCheckpoint } from '../webapp/src/games/tiranastreets-november/street-career/checkpointCore.mjs';

const campaign = createCampaign(MISSIONS, WEAPONS, STARTER_WEAPON);
const profile = () => ({ ...campaign.fresh(), completed: ['first-shift', 'rinia-rescue'], best: { 'first-shift': 18 } });
const makeSimulation = (id) => {
  const sim = new StreetSimulation(createState([{id:'local',name:'Test'}],id,'solo'),new StreetWorld([],false));
  sim.state.npcs=[]; sim.state.cars=[]; sim.state.traffic=[]; sim.state.units=[];
  sim.state.nextDispatch=1e9;
  return sim;
};
function park(sim, point) {
  const car = {id:'owned',model:'sedan',x:point.x,z:point.z,heading:0,speed:0,vx:0,vz:0,steering:0,health:140,driver:'local'};
  sim.state.cars=[car];
  Object.assign(sim.player,{x:point.x,z:point.z,carId:car.id,speed:0,wanted:0});
  sim.body.interaction='driving'; sim.intent.brake=true; sim.job.vehicleId=car.id;
}
function onFoot(sim, point) {
  sim.state.cars=[];
  Object.assign(sim.player,{x:point.x,z:point.z+2,carId:null,speed:0,wanted:0});
  Object.assign(sim.body,{interaction:'free',grounded:true,y:groundHeight(point.x,point.z+2)+.08,yaw:0,pitch:-.4});
  Object.assign(sim.intent,{yaw:0,pitch:-.4,brake:false});
}
const tick = (sim,n) => { for(let i=0;i<n;i++) sim.step(1/60); };

test('legacy save key, old grades and job IDs survive while the new branch opens in sequence',()=>{
  assert.equal(STREET_SAVE_KEY,'tirana-streets:street-career:v1');
  const raw=profile(); raw.records={'first-shift':{grade:'gold',runs:3,integrity:100}};
  const normalized=campaign.normalize(raw);
  assert.deepEqual(normalized.completed,raw.completed);
  assert.equal(normalized.best['first-shift'],18);
  assert.equal(normalized.records['first-shift'].runs,3);
  assert.ok(campaign.available(normalized,'echo-vault'));
  assert.equal(campaign.available(normalized,'relay-delivery'),false);
  assert.equal(campaign.available(normalized,'silent-beacon'),false);
  for(const id of ['echo-vault','relay-delivery','silent-beacon']) {
    assert.equal(MISSIONS.filter(m=>m.id===id).length,1);
    assert.equal(MISSIONS.find(m=>m.id===id).soloOnly,true);
  }
});

test('Echo Vault actual simulation gates pickup and escape, plays one fictional flash and completes',()=>{
  const sim=makeSimulation('echo-vault'), m=sim.mission;
  assert.equal(sim.job.director.operationStage,'approach');
  park(sim,m.approach); tick(sim,70);
  assert.equal(sim.job.director.operationStage,'secure');
  onFoot(sim,m.combatZone);
  tick(sim,4);
  sim.state.objectiveRemaining=1;
  sim.finishInteract({targetId:'objective:0'});
  assert.equal(sim.job.director.operationStage,'secure','active opponents prevent recovery');
  sim.state.objectiveRemaining=0;
  assert.equal(sim.execute('interact','objective:0'),true);
  tick(sim,40);
  assert.equal(sim.job.director.operationStage,'escape');
  assert.equal(sim.job.director.alarmRaised,false);
  assert.equal(sim.execute('interact','objective:0'),false,'a stale interaction cannot collect again');
  const flashes=sim.events.filter(e=>e.kind==='mission-flash');
  assert.equal(flashes.length,1);
  assert.equal(arcadeActionCue(flashes[0]),'ring');
  park(sim,m.stops[0]); tick(sim,60);
  assert.equal(sim.player.finished,false);
  tick(sim,130);
  assert.equal(sim.player.finished,true);
  const updated=campaign.resolve(campaign.begin(profile(),m.id),sim.state,'local');
  assert.ok(updated?.completed.includes(m.id));
  assert.ok(campaign.available(updated,'relay-delivery'));
});

test('relay delivery completes pickup and both ordered contacts, unlocking Silent Beacon',()=>{
  const sim=makeSimulation('relay-delivery'), m=sim.mission;
  assert.equal(m.stops.length,3);
  onFoot(sim,m.stops[1]); tick(sim,5);
  assert.equal(sim.execute('interact','objective:1'),false);
  for(let i=0;i<m.stops.length;i++){
    onFoot(sim,m.stops[i]); tick(sim,5);
    assert.equal(sim.execute('interact',`objective:${i}`),true,`leg ${i}`);
    tick(sim,40);
  }
  assert.equal(sim.player.finished,true);
  assert.equal(sim.job.director.delivered,2);
  const unlocked={...profile(),completed:[...profile().completed,'echo-vault']};
  const updated=campaign.resolve(campaign.begin(unlocked,m.id),sim.state,'local');
  assert.ok(campaign.available(updated,'silent-beacon'));
});

test('Silent Beacon requires five continuous seconds for extraction',()=>{
  const sim=makeSimulation('silent-beacon'), m=sim.mission;
  sim.job.director.operationStage='escape';
  park(sim,m.stops[0]);
  sim.state.objectiveRemaining=0;
  tick(sim,181);
  assert.equal(sim.player.finished,false);
  assert.ok(sim.job.director.hold>=3);
  tick(sim,125);
  assert.equal(sim.player.finished,true);
});

test('Echo alarm changes extraction to seven seconds and resumes from a checkpoint without a second reward',()=>{
  const sim=makeSimulation('echo-vault'), m=sim.mission;
  sim.job.director.operationStage='secure';
  onFoot(sim,m.combatZone);
  sim.state.objectiveRemaining=0;
  sim.job.director.damageTaken=20;
  sim.finishInteract({targetId:'objective:0'});
  assert.equal(sim.job.director.alarmRaised,true);
  assert.match(sim.objective().detail,/Alarm active.*7 seconds/);

  const first=campaign.begin(profile(),m.id);
  first.active.phase=captureCheckpoint(sim);
  const checkpoint=campaign.normalize(JSON.parse(JSON.stringify(first))).active.phase;
  assert.equal(checkpoint.job.director.alarmRaised,true);
  assert.ok(restoreCheckpoint(sim,checkpoint,campaign.apply));
  assert.equal(sim.events.filter(e=>e.kind==='mission-flash').length,1);

  park(sim,m.stops[0]); tick(sim,180);
  assert.equal(sim.player.finished,false,'normal extraction window cannot end alarm branch');
  tick(sim,250);
  assert.equal(sim.player.finished,true);
  const completed=campaign.resolve(first,sim.state,'local');
  assert.equal(completed.loadout.cash,sim.player.cash+m.reward);
  const replay={...sim.state,players:{local:{...sim.player,cash:completed.loadout.cash}}};
  const repeat=campaign.resolve(campaign.begin(completed,m.id),replay,'local');
  assert.equal(repeat.loadout.cash,completed.loadout.cash);
  assert.equal(repeat.records[m.id].runs,2);
});
