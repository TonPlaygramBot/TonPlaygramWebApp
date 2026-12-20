import assert from 'node:assert/strict';
import {test} from 'node:test';
import {begin, effects, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {stepField, aidLabel} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {requestRescue, stepRescues} from '../webapp/src/games/tiranastreets-november/revolucion/fieldRescue.mjs';
import {patrolImpact} from '../webapp/src/games/tiranastreets-november/revolucion/patrolImpact.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {leaveGathering} from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';

const dt=1/60;
function setup() {
  const s=begin(0,false,{mode:'free',count:30,district:1});
  const {field:f,crowd}=s.session;
  s.player.z=-8;
  s.nextEffect=100;
  s.duel.light.age=-100;
  Object.assign(crowd.agents[f.helpers[0]],{x:1,z:-8});
  const hit={target:-1,material:'body',x:0,z:-8,y:1,dx:0,dz:1};
  return {s,f,p:f.player,crowd,hit};
}

function advance(s,n) {
  for(let k=0;k<n;k++) {
    stepField(s,dt,effects);
    stepRescues(s,dt);
    s.session.crowd.tick++;
  }
}

test('one impact interrupts action, draws a volunteer, then the ambulance transports Turi without taking a district',()=>{
  const {s,f,p,hit}=setup();
  const camera=s.session.camera;
  camera.kind='first';
  s.duel.player.selected='chalk';
  s.duel.held=true;
  const before=s.duel.player.health;
  patrolImpact(s,hit,'rubber');
  patrolImpact(s,hit,'rubber');
  assert.equal(s.duel.player.health,before-8);
  assert.equal(s.duel.held,false);
  assert.equal(p.rescue,'down');
  assert.equal(walkOut(s),false);
  assert.deepEqual(f.patients,[-1]);
  const states=new Set();
  let helped=false, carried=false;
  for(let i=0;i<740 && p.rescue;i++) {
    step(s,{x:1,y:1,dodge:true,sprint:true,action:true},dt);
    if (p.rescue) {
      assert.equal(s.session.dash,0);
      assert.equal(s.session.action,false);
      assert.equal(s.player.z,-8);
    }
    states.add(p.rescue);
    if (p.help>0) {
      helped=true;
      assert.equal(f.ambulance.phase,'idle');
      assert.match(aidLabel(s),/%/);
    }
    if (f.ambulance.cot.carrying) {
      assert.equal(p.rescue,'loading');
      assert.ok(helped);
      carried=true;
    }
  }
  assert.ok(carried && states.has('aboard'));
  assert.equal(f.transported,1);
  assert.equal(p.rescue,'');
  assert.equal(f.patients.length,0);
  assert.equal(s.session.camera,camera);
  assert.equal(camera.kind,'first');
  assert.equal(s.duel.player.selected,'chalk');
  assert.equal(s.tour.district,1);
  assert.equal(s.outcome,'');
  assert.ok(p.immune>0 && !s.duel.player.fall);
  assert.equal(requestRescue(s,-1,'canister'),false);
});

test('one airborne canister hit uses one queue slot. Pause and changing districts cannot strand a hidden marcher',()=>{
  const {s,f,crowd,hit}=setup();
  const m=crowd.agents.find(a=>a.side>0 && !a.helper);
  Object.assign(m,{x:0,z:-8});
  s.player.x=5;
  patrolImpact(s,{...hit,target:m.id},'canister');
  assert.equal(m.rescue,'down');
  assert.equal(m.duel.health,90);
  assert.equal(requestRescue(s,m.id,'canister'),false);
  advance(s,170);
  assert.equal(f.assisted,1);
  const a=f.ambulance;
  assert.equal(a.patient,m.id);
  assert.equal(a.phase,'arrive');
  assert.equal(sweep(s,{x:a.x-2,z:a.z,y:1},{x:a.x+2,z:a.z,y:1},0,null)?.material,'metal');
  const snapshot=structuredClone(a);
  s.paused=true;
  stepRescues(s,1);
  s.paused=false;
  assert.deepEqual(a,snapshot);
  advance(s,250);
  assert.equal(m.rescue,'aboard');
  assert.equal(m.hidden,true);
  leaveGathering(s);
  assert.equal(m.hidden,false);
  assert.equal(m.rescue,'');
  assert.equal(f.ambulance.phase,'idle');
  assert.equal(f.patients.length,0);
});

test('two injured patients do not share a stretcher or block recovery indefinitely when the team is occupied',()=>{
  const {s,f,crowd}=setup();
  const p=crowd.agents.find(a=>a.side>0 && !a.helper);
  for(const id of f.helpers) crowd.agents[id].held=true;
  Object.assign(p,{x:2,z:-11});
  requestRescue(s,p.id,'rubber');
  requestRescue(s,-1,'canister');
  advance(s,333);
  assert.equal(f.ambulance.patient,-1);
  assert.equal(p.rescue,'waiting');
  assert.equal(f.assisted,0);
  advance(s,920);
  assert.equal(f.transported,2);
  assert.equal(f.ambulance.phase,'idle');
  assert.deepEqual(f.patients,[]);
  assert.ok(!p.rescue && !p.hidden && !f.player.rescue);
});

test('gas alone calls for a single rinse per cloud, including after treatment immunity expires',()=>{
  const {s,f,p}=setup();
  for (const a of s.session.crowd.agents) a.immune=10;
  Object.assign(s.duel.light,{phase:'cloud',x:0,z:-8,y:.22});
  advance(s,47);
  assert.match(aidLabel(s),/Serum fiziologjik/);
  advance(s,365);
  assert.equal(p.immune,0);
  assert.equal(f.assisted,1);
  assert.equal(p.eyeSting,0);
  assert.equal(f.patients.length,0);
  assert.equal(f.transported,0);
  s.duel.light.phase='idle';
  advance(s,1);
  s.duel.light.phase='cloud';
  advance(s,26);
  assert.ok(p.eyeSting>0);
});
