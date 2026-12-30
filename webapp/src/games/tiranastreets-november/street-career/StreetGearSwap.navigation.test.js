import {it,expect,vi} from 'vitest';
import {StreetCareerRuntime} from './StreetCareerRuntime';

// Exercise the production input handlers without constructing the WebGL city.
vi.mock('./StreetRenderer',()=>({}));
vi.mock('./StreetSimulation.mjs',()=>({}));
vi.mock('./city/CareerDistricts',()=>({}));
vi.mock('./city/CityMarkers',()=>({}));
vi.mock('../audio',()=>({}));

function pursuing() {
  const player={health:100,arrest:{phase:'pursuit'},weapon:'ak47VolleyAttack',reloadAt:3,
    inventory:{ak47VolleyAttack:{ammo:1,reserve:5},adaptiveCombatRifleAttack:{ammo:9,reserve:2}},
    carriedSlots:['ak47VolleyAttack','adaptiveCombatRifleAttack',null]};
  return Object.assign(Object.create(StreetCareerRuntime.prototype),{
    ready:true,paused:false,emit:vi.fn(),persist:vi.fn(),
    state:{phase:'active',players:{local:player}},
    simulation:{player,streetKitOnly:true,arrest:{locked:false,resisting:false},
      body:{action:{kind:'reload'},interaction:'free',sprint:true},access:{parachute:{}},syncPlayerWeapons:vi.fn()},
  });
}

it('allows a valid Career swap during pursuit and reload without consuming ammo or unlocking committed actions',()=>{
  const game=pursuing(),sim=game.simulation;
  expect(game.action('equip:not-owned')).toBe(false);
  expect(sim.body.action.kind).toBe('reload');
  expect(game.action('equip:adaptiveCombatRifleAttack')).toBe(true);
  expect(sim.player).toMatchObject({weapon:'adaptiveCombatRifleAttack',reloadAt:0,inventory:{ak47VolleyAttack:{ammo:1,reserve:5}}});
  expect(sim.body).toMatchObject({sprint:true,action:null});
  sim.body.action={kind:'vault'};
  expect(game.action('equip:ak47VolleyAttack')).toBe(false);
  sim.body.action={kind:'equip'};
  sim.streetKitOnly=false;
  expect(game.action('equip:ak47VolleyAttack')).toBe(false);
  sim.streetKitOnly=true;
  sim.arrest.locked=true;
  expect(game.action('equip:ak47VolleyAttack')).toBe(false);
});

it('buffers only the last street press during recovery and discards it at a bag change',()=>{
  const game=pursuing(),bag=game.streetKit={active:true,select:vi.fn(()=>true),duel:{player:{action:{spent:true}}}};
  game.selectMarchKit('nova');
  game.selectMarchKit('ink');
  game.finishKitSwap();
  expect(bag.select).not.toHaveBeenCalled();
  bag.duel.player.action=null;
  game.finishKitSwap();
  game.finishKitSwap();
  expect(bag.select.mock.calls).toEqual([['ink']]);
  bag.duel.player.action={spent:true};
  game.selectMarchKit('staff');
  bag.active=false;
  game.finishKitSwap();
  bag.active=true;
  bag.duel.player.action=null;
  game.finishKitSwap();
  expect(bag.select.mock.calls).toEqual([['ink']]);
});

it('waits for the throw to finish in a march, never switching after an escort starts',()=>{
  const game=pursuing(),player={action:{phase:'active'}};
  const active={select:vi.fn(()=>true),state:{duel:{player},session:{field:{player:{}}}}};
  game.marches={joined:true,active};
  game.selectMarchKit('staff');
  game.finishKitSwap();
  expect(active.select).not.toHaveBeenCalled();
  player.action=null;
  game.finishKitSwap();
  expect(active.select.mock.calls).toEqual([['staff']]);
  player.action={phase:'recover'};
  game.selectMarchKit('ink');
  active.escorted=true;
  game.finishKitSwap();
  active.escorted=false;
  player.action=null;
  game.finishKitSwap();
  expect(active.select.mock.calls).toEqual([['staff']]);
});
