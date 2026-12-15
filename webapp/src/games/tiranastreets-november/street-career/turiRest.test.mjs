import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState, FREE_ROAM} from '../shared/engine.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {StreetWorld} from './spatialCore.mjs';

function fixture() {
  const state = createState([{id:'local',name:'Turi'}], FREE_ROAM.id, 'solo');
  Object.assign(state, {npcs:[], cars:[], units:[], traffic:[]});
  const sim = new StreetSimulation(state, new StreetWorld([],false));
  sim.player.weapon = '';
  sim.body.combat = 'unarmed';
  return sim;
}
const restButton = (sim, available = true) =>
  sim.resolve(available).find(a => a.enabled && (a.id === 'rest' || a.id === 'rise'));
function crouch(sim) {
  assert.ok(sim.execute('crouch'));
  for (let i=0; i<4; i++) sim.step(1/60);
}
const lieDown = sim => assert.ok(sim.execute('rest', null, true));

test('Career offers rest only in the blocked jump slot and leaves gameplay crouched', () => {
  const sim = fixture(), p = sim.player, b = sim.body;
  assert.equal(restButton(sim), undefined);
  assert.ok(sim.resolve(true).find(a => a.id==='jump').enabled);
  crouch(sim);
  assert.equal(restButton(sim,false), undefined);
  assert.equal(sim.execute('rest'), false);
  assert.equal(restButton(sim).label, 'LIE DOWN');
  const snapshot = () => [p.x,p.z,p.heading,p.health,b.y,b.yaw,b.height,b.eye,b.locomotion,b.action,b.crouched,b.crouchWanted];
  const before = snapshot(), original = sim.resolve();
  lieDown(sim);
  for (let i=0; i<20; i++) sim.step(1/60);
  assert.ok(b.resting);
  assert.equal(restButton(sim).label, 'RISE');
  assert.deepEqual(sim.resolve(), original);
  assert.deepEqual(snapshot(), before);
  assert.ok(sim.execute('rise',null,true));
  assert.equal(b.resting,false);
  assert.deepEqual(snapshot(), before);
  assert.equal(sim.execute('rise',null,true), false);
  assert.ok(!b.resting);
});

test('movement, looking, taking another action and pausing all interrupt the pose', () => {
  const sim = fixture();
  crouch(sim);
  for (const input of [{x:.1}, {fire:true}, {yaw:.4}, {pitch:-.2}]) {
    lieDown(sim);
    const prior = sim.intent;
    sim.setIntent({...prior,...input});
    assert.equal(sim.body.resting,false);
    sim.setIntent(prior);
  }
  lieDown(sim);
  sim.pause();
  assert.equal(sim.body.resting,false);
  sim.resume();
  lieDown(sim);
  assert.ok(sim.execute('crouch'));
  assert.equal(sim.body.resting,false);
  sim.step(1/60);
  assert.ok(sim.resolve(true).find(a => a.id==='jump').enabled);
});

test('eligibility excludes combat, busy states, vehicles, previews and lost support', () => {
  const sim = fixture(), b = sim.body, p = sim.player;
  crouch(sim);
  for (const [object, key, value] of [
    [sim.state,'mode','royale-local-3d'], [sim,'mission',{type:'combat'}],
    [b,'guard',true], [b,'aim',true], [b,'grounded',false],
    [b,'action',{kind:'interacting'}], [p,'health',0], [p,'wanted',5], [p,'weapon','occupied'],
    [p,'carId','car-local'], [p,'aircraftId','flight'], [sim.access,'binoculars',true],
    [p,'lastDamage',sim.state.elapsed], [b,'vx',.2], [sim.state,'npcs',[{x:p.x+1,z:p.z}]]
  ]) {
    const old = object[key];
    object[key] = value;
    assert.equal(sim.canRest(), false, key);
    object[key] = old;
  }
  const floor = sim.world.surface.bind(sim.world);
  sim.world.surface = (x,z,y) => floor(x,z,y) + (x > p.x+1 ? .25 : 0);
  assert.equal(sim.execute('rest',null,true),false);
  sim.world.surface = floor;
  lieDown(sim);
  const clearance = sim.world.clearance.bind(sim.world);
  sim.world.clearance = (q,h,r) => r >= 1 ? false : clearance(q,h,r);
  sim.step(1/60);
  assert.equal(b.resting,false);
  assert.equal(restButton(sim),undefined);
});

test('a nearby vehicle, loss of health and mission transitions interrupt rest', () => {
  const sim = fixture(), p = sim.player;
  crouch(sim);
  lieDown(sim);
  sim.state.cars.push({id:'parked', model:'sedan', x:p.x+1, z:p.z, heading:0, speed:0});
  sim.step(1/60);
  assert.equal(sim.body.resting,false);
  sim.state.cars.length = 0;
  lieDown(sim);
  assert.ok(sim.beginMission('first-shift'));
  assert.equal(sim.body.resting,false);
  lieDown(sim);
  p.health = 0;
  sim.step(1/60);
  assert.equal(sim.body.resting,false);
});
