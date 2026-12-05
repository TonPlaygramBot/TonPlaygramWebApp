import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, FREE_ROAM, interact} from '../shared/engine.mjs';
import {DEFAULT_LOADOUT} from '../startingLoadout.mjs';
import {StreetSimulation} from '../street-career/StreetSimulation.mjs';
import {RoyaleGrenades} from './royaleStarter.mjs';

const members=[{id:'local',name:'Turi'}];
const create=()=>createState(members,FREE_ROAM.id,'royale-local-3d');
const step=(sim,n)=>{for(let i=0;i<n;i++)sim.step(1/60);};

test('actual city match begins with three loaded slots; rematch refills and Career is unchanged',()=>{
 const state=create(),p=state.players.local;
 assert.deepEqual(p.carriedSlots,DEFAULT_LOADOUT);
 assert.deepEqual(Object.keys(p.inventory),DEFAULT_LOADOUT);
 assert.ok(DEFAULT_LOADOUT.every(id=>p.inventory[id].ammo>0&&p.inventory[id].reserve>0));
 assert.equal(p.weapon,DEFAULT_LOADOUT[0]);
 p.inventory[p.weapon].ammo=0;
 assert.ok(create().players.local.inventory[p.weapon].ammo>0);
 assert.notDeepEqual(createState(members,FREE_ROAM.id,'solo').players.local.carriedSlots,DEFAULT_LOADOUT);
 assert.equal(state.npcs.length+state.units.length+state.traffic.length,0);
});

test('real 3D simulator consumes held fire, switches slots, and refills via reload without activating city AI',()=>{
 const state=create(),sim=new StreetSimulation(state,undefined,{civicWalk:false}),p=sim.player;
 const first=p.weapon,mag=p.inventory[first].ammo;
 step(sim,24);
 sim.setIntent({fire:true});step(sim,20);
 assert.ok(p.inventory[first].ammo<mag);
 assert.ok(state.effects.some(e=>e.kind==='shot'));
 sim.setIntent({fire:false});
 assert.ok(sim.execute('reload'));
 step(sim,240);
 assert.equal(p.inventory[first].ammo,mag);
 assert.equal(p.reloadAt,0);
 interact(state,'local','equip:'+p.carriedSlots[1]);
 assert.equal(p.weapon,DEFAULT_LOADOUT[1]);
 assert.equal(state.npcs.length+state.units.length+state.traffic.length,0);
 assert.equal(state.effects.length,0);
});

test('separate utility counts down from three once per use without replacing the selected slot',()=>{
 const state=create(),sim=new StreetSimulation(state,undefined,{civicWalk:false}),p=sim.player;
 const kit=[...p.carriedSlots],charges=new RoyaleGrenades();
 step(sim,24);
 for(let i=0;i<3;i++){
   assert.equal(charges.remaining,3-i);
   assert.ok(charges.use(sim));
   assert.ok(!charges.use(sim));
   step(sim,41);charges.step(sim);
   assert.ok(state.effects.some(e=>e.kind==='blast'));
 }
 assert.equal(charges.remaining,0);
 assert.ok(!charges.use(sim));
 assert.deepEqual(p.carriedSlots,kit);
 assert.equal(p.weapon,kit[0]);
 assert.equal(new RoyaleGrenades().remaining,3);
});

test('full 30-seat roster equips and moves on the real city for every drop choice',async()=>{
 const {RoyaleMatch3D}=await import('./royaleMatch3D.mjs');
 for(let drop=0;drop<4;drop++){
   const state=create(),sim=new StreetSimulation(state,undefined,{civicWalk:false});
   const match=new RoyaleMatch3D(sim,state.cars[drop]);
   assert.equal(match.snapshot().remaining,30);
   const starts=match.bots.map(({x,z})=>({x,z}));
   for(let i=0;i<84;i++)match.step(.10);
   assert.ok(match.bots.filter(b=>b.weapon).length>=27);
   assert.ok(match.bots.filter((b,i)=>Math.hypot(b.x-starts[i].x,b.z-starts[i].z)>1).length>=18);
   assert.ok(match.bots.every(b=>Number.isFinite(b.x+b.z+b.y+b.health)));
 }
});
