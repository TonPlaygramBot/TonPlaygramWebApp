import assert from 'node:assert/strict';
import test from 'node:test';
import {createState,FREE_ROAM} from '../shared/engine.mjs';
import {lifeAction} from '../shared/cityLife.mjs';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {StreetWorld} from './spatialCore.mjs';

function session(mode){
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,mode);
  Object.assign(state,{npcs:[],traffic:[],cars:[],units:[],nextDispatch:1e9});
  const sim=new StreetSimulation(state,new StreetWorld([],false));
  const p=sim.player;
  p.weapon='egg';
  p.inventory.egg={ammo:1,reserve:3};
  return sim;
}

for(const mode of ['solo','royale-local-3d'])test(mode+' shares the shorter timer across movement, animation, UI and inventory',()=>{
  const sim=session(mode),{player,body,state}=sim,inv=player.inventory.egg;
  const duration=WEAPON_BY_ID.get(player.weapon).reload*.8;
  for(const fps of [30,60,120]){
    Object.assign(inv,{ammo:1,reserve:3});
    const start=state.elapsed;
    assert.ok(sim.execute('reload'));
    assert.ok(Math.abs(body.action.duration-duration)<1e-8);
    assert.equal(player.reloadAt,body.action.start+body.action.duration);
    assert.equal(sim.execute('reload'),false);
    assert.ok(sim.execute('sprint'));
    assert.ok(sim.execute('crouch'));
    sim.step(1/fps);
    assert.ok(body.crouched);
    assert.equal(sim.execute('sprint'),false);
    assert.ok(sim.execute('crouch'));
    assert.equal(body.action.kind,'reload');
    while(state.elapsed-start+1/fps<duration-1e-8)sim.step(1/fps);
    assert.deepEqual(inv,{ammo:1,reserve:3});
    sim.step(1/fps);
    assert.equal(body.action,null);
    assert.equal(player.reloadAt,0);
    assert.deepEqual(inv,{ammo:4,reserve:0});
    sim.step(1/fps);
    assert.equal(sim.events.filter(e=>e.kind==='reload-complete'&&e.at>start).length,1);
  }
});

test('pause cancels the countdown and blocks concurrent inputs, other modes retain their own clock',()=>{
  const sim=session('solo'),p=sim.player;
  assert.ok(sim.execute('reload'));
  sim.step(.02);
  sim.pause();
  for(const id of ['sprint','crouch','reload'])assert.equal(sim.execute(id),false);
  assert.equal(p.reloadAt,0);
  assert.deepEqual(p.inventory.egg,{ammo:1,reserve:3});
  sim.resume();
  sim.state.mode='coop';
  lifeAction(sim.state,p,'reload');
  assert.equal(p.reloadAt,sim.state.elapsed+WEAPON_BY_ID.get('egg').reload);
});
