import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, emptyInput, FREE_ROAM, stepState} from '../shared/engine.mjs';
import {STARTER_WEAPON} from '../shared/weapons.mjs';
import {StreetWorld} from './spatialCore.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {CareerKitSimulation} from './city/careerKitSimulation.mjs';
import {captureCheckpoint, restoreCheckpoint} from './checkpointCore.mjs';
import {isOfficer} from './PolicePursuit.mjs';

const dt=1/60;
const officer=(kind='police')=>({id:kind,kind,x:0,z:9,health:100,heading:0,speed:0,motion:'walk',
  forceCharacter:'patrol_officer',weapon:STARTER_WEAPON,nextShot:0,anim:'idle'});
function scene(streetKitOnly=true){
  const p={id:'local',x:0,z:0,health:100,armor:0,cash:0,kills:0,wanted:0,lastCrime:0,lastDamage:-100,
    weapon:STARTER_WEAPON,carriedSlots:[STARTER_WEAPON],inventory:{[STARTER_WEAPON]:{ammo:17,reserve:30}},
    input:emptyInput(),inputAt:-100,heading:0,speed:0,index:0,reloadAt:.1,nextShot:0};
  const state={mode:'solo',missionId:FREE_ROAM.id,phase:'active',elapsed:0,difficulty:'normal',players:{local:p},
    npcs:[officer()],units:[],cars:[],traffic:[],effects:[],effectSeq:0,policeVersion:1,dispatchQueue:{},
    shops:[{x:0,z:0,id:'arsenal'}],pickups:[{x:0,z:-1,y:0,id:'city-weapon-1',weapon:STARTER_WEAPON,ammo:24}]};
  return new StreetSimulation(state,new StreetWorld([],false),{streetKitOnly,civicWalk:false});
}

test('Career disarms the existing roster and restored checkpoints without deleting gear or pickups',()=>{
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'solo');
  const inventory=structuredClone(state.players.local.inventory);
  const roster=state.npcs.filter(isOfficer);
  assert.ok(roster.length>5 && roster.some(n=>n.weapon));
  const sim=new StreetSimulation(state,new StreetWorld([],false),{streetKitOnly:true});
  assert.ok(roster.every(n=>n.weapon===null));
  assert.ok(state.npcs.filter(isOfficer).length===roster.length);
  assert.ok(state.shops.length>0,'shop interiors must still render at the collision walls');
  assert.equal(sim.player.weapon,'');
  assert.deepEqual(sim.player.inventory,inventory);
  assert.ok(sim.loot.length>0);
  const old=captureCheckpoint(scene(false));
  const restored=scene();
  assert.ok(restoreCheckpoint(restored,old,(p,raw)=>Object.assign(p,raw)));
  const p=restored.player;
  assert.deepEqual([p.weapon,p.holsteredWeapon,p.reloadAt,restored.body.combat],['',STARTER_WEAPON,0,'unarmed']);
  assert.deepEqual(p.inventory,old.player.inventory);
  assert.deepEqual(p.carriedSlots,[STARTER_WEAPON]);
  assert.equal(restored.resolve().some(a=>['holster','reload','aim','fire'].includes(a.id)||['arsenal','loot'].includes(a.kind)),false);
  assert.equal(restored.execute('holster'),false);
  assert.ok(restored.resolve().some(a=>a.id==='punch'));
  // Stale held-fire, reload and aircraft inputs may not spend ammunition.
  p.weapon=STARTER_WEAPON;
  restored.fire();
  p.reloadAt=.001;
  restored.step(dt);
  assert.equal(p.weapon,'');
  assert.deepEqual(p.inventory,old.player.inventory);
  assert.ok(restored.flight.aircraft.every(a=>a.civilian));
  assert.equal(restored.combat.launch(restored.state.jet,0,0),false);
  assert.equal(restored.state.effects.some(e=>e.kind==='shot'||e.kind==='launch'),false);
});

test('Career officers close in and use arrest spray without a gun or a new air squad',()=>{
  const sim=scene(),s=sim.state,p=sim.player;
  for (const kind of ['police','military','soldier']) {
    const armed=officer(kind);
    sim.fireNPC(armed,p);
    assert.equal(armed.firedAt,undefined);
  }
  p.wanted=450;
  for(let i=0;i<180 && !p.arrest;i++){
    stepState(s,dt,{life:sim.hooks.life,movePlayer(){}});
    sim.afterLife(s,dt);
    assert.equal(s.effects.some(e=>e.kind==='shot'),false);
    assert.equal(sim.reneaResponse.aircraft,null);
  }
  assert.equal(s.npcs.length,1);
  assert.ok(s.npcs[0].z<2.3);
  assert.equal(p.arrest?.phase,'spray');
  assert.ok(s.effects.some(e=>e.kind==='pepper-spray'));
});

test('jobs and free roam share the same six-item bag and the bank job needs no firearm',()=>{
  const sim=scene(),bag=sim.streetKit=new CareerKitSimulation();
  const bank=sim.economy.sites.find(x=>x.kind==='bank');
  assert.equal(sim.economy.startRobbery(bank),false);
  assert.equal(sim.beginMission('first-shift'),true);
  assert.equal(bag.select(STARTER_WEAPON),false);
  assert.ok(bag.select('chalk'));
  const before=bag.ammo.chalk;
  bag.fireEdge('down');
  for(let i=0;i<36;i++){
    sim.state.elapsed+=dt;
    bag.step(sim,dt);
  }
  assert.equal(bag.ammo.chalk,before-1);
  assert.equal(sim.beginMission(FREE_ROAM.id),true);
  assert.equal(sim.player.weapon,'');
  assert.ok(sim.economy.startRobbery(bank));
  assert.equal(bag.ammo.chalk,before-1);
});

test('story and Battle Royale keep their existing equipment',()=>{
  const story=scene(false);
  assert.equal(story.player.weapon,STARTER_WEAPON);
  assert.equal(story.state.npcs[0].weapon,STARTER_WEAPON);
  const s=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
  const weapon=s.players.local.weapon;
  assert.ok(weapon);
  const sim=new StreetSimulation(s,new StreetWorld([],false),{streetKitOnly:true,civicWalk:false});
  assert.equal(sim.streetKitOnly,false);
  assert.equal(sim.player.weapon,weapon);
  assert.ok(sim.resolve().some(a=>a.id==='fire'));
  const before=sim.player.inventory[weapon].ammo;
  sim.fire();
  assert.equal(sim.player.inventory[weapon].ammo,before-1);
});

test('combat missions keep the existing crew and completion counter with interruptible close attacks',()=>{
  const sim=scene(),s=sim.state,p=sim.player;
  s.npcs=[];
  assert.ok(sim.beginMission('boulevard-defense'));
  const crew=s.npcs.filter(n=>n.kind==='gang');
  assert.ok(crew.length>0 && crew.every(n=>!n.weapon));
  const first=crew[0];
  Object.assign(first,{x:0,z:1.4});
  const tick=()=>stepState(s,dt,{life:sim.hooks.life,movePlayer(){}});
  for(let i=0;i<38;i++)tick();
  assert.equal(first.anim,'fight');
  assert.equal(p.health,100);
  p.z=-6;
  for(let i=0;i<20;i++)tick();
  assert.equal(p.health,100);
  p.z=first.z-1.3;
  for(let i=0;i<28;i++)tick();
  assert.equal(p.health,94);
  assert.equal(s.effects.some(e=>e.kind==='shot'),false);
  assert.equal(s.objectiveRemaining,crew.length);
  for(const n of crew)sim.damage(n,n.health,p);
  tick();
  assert.equal(s.objectiveRemaining,0);
  assert.equal(s.pickups.some(item=>item.source==='npc'),false);
});
