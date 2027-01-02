import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, FREE_ROAM } from '../shared/engine.mjs';
import { buildingAccessSites } from '../shared/buildingAccess.mjs';
import { bashkiaSouthPortal } from '../../tirana-city-source/bashkiaSouth.mjs';
import { StreetSimulation } from './StreetSimulation.mjs';
import { StreetWorld } from './spatialCore.mjs';
import { MOTOR } from './playerCore.mjs';

const hall = buildingAccessSites().find(s => s.buildingId === '175108137');
const gate = bashkiaSouthPortal(hall.building.p);
const approach = (out, side = 0) => ({
  x: gate.x + gate.nx * out + gate.nz * side,
  z: gate.z + gate.nz * out - gate.nx * side,
  y: .08
});
function session(career, world) {
  const state = createState([{ id:'local', name:'Test' }], FREE_ROAM.id, 'solo', false, 'normal', 2026);
  return new StreetSimulation(state, world, { civicWalk:false, streetKitOnly:career });
}
function stand(sim, point) {
  Object.assign(sim.player, { x:point.x, z:point.z });
  Object.assign(sim.body, { y:point.y, grounded:true });
}
const action = (sim,kind='access-enter') => sim.access.candidates()
  .find(a => a.kind === kind && a.targetId.startsWith(hall.id + ':'));

test('the Ministry-side door reaches the same Career lobby and returns to its own pavement', () => {
  const sim = session(true, new StreetWorld(undefined,true,'solo'));
  const before = JSON.stringify(hall);
  const use = (kind,point) => {
    const door = action(sim,kind);
    assert.ok(door,kind);
    assert.equal(sim.access.execute(door),true);
    assert.equal(sim.access.candidates().length,0);
    for(let n=0;n<8;n++)sim.access.step(.125);
    assert.equal(sim.access.travel,null);
    assert.equal(sim.body.interaction,'free');
    assert.ok(Math.hypot(sim.player.x-point.x, sim.player.z-point.z, sim.body.y-point.y)<.01);
  };
  for(const d of [3.6,3.2,2.8,2.4,2]) {
    const point = approach(d);
    assert.ok(sim.world.clearance(point,MOTOR.standing),'blocked pavement at '+d);
    stand(sim,point);
    assert.equal(action(sim)?.label,'HYR · Bashkia · Administrata');
  }
  use('access-enter',hall.lobbyPoint);
  use('access-leave',approach(2.8));
  stand(sim,hall.entrance);
  assert.equal(action(sim)?.targetId,hall.id+':access-enter');
  use('access-enter',hall.lobbyPoint);
  use('access-leave',hall.entrance);
  assert.equal(JSON.stringify(hall),before);
});

test('secondary entrance rejects stale prompts and stays out of other modes', () => {
  const sim = session(true,new StreetWorld([],false));
  stand(sim,approach(2.8));
  const stale = action(sim);
  assert.ok(stale);
  for(const p of [approach(-.2),approach(2,3),approach(8),{...approach(2.8),y:6}]) {
    stand(sim,p);
    assert.equal(action(sim),undefined);
    assert.equal(sim.access.execute(stale),false);
  }
  const legacy = session(false,new StreetWorld([],false));
  stand(legacy,approach(2.8));
  assert.equal(action(legacy),undefined);
  stand(legacy,hall.entrance);
  assert.equal(action(legacy)?.targetId,hall.id+':access-enter');
  assert.equal(bashkiaSouthPortal(hall.building.p.slice(1)),undefined);
});
