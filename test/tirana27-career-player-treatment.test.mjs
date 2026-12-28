import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {stepField} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {stepRescues} from '../webapp/src/games/tiranastreets-november/revolucion/fieldRescue.mjs';
import {patrolAuthor, patrolImpact} from '../webapp/src/games/tiranastreets-november/revolucion/patrolImpact.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';

const dt=1/60;
function setup(district=1) {
  const s=begin(0,false,{career:true,mode:'free',count:30,district});
  s.player.z=-14;
  s.nextEffect=100;
  const f=s.session.field;
  function hit(kind,y=1) {
    // A fresh shot after the protection window, traced against the same
    // standing volume used for the quad passenger's projectile.
    s.duel.player.immunity=s.duel.player.stun=0;
    const p=s.player;
    const h=sweep(s,{x:p.x,y,z:p.z-.42},{x:p.x,y,z:p.z},.055,patrolAuthor);
    assert.equal(h?.target,-1);
    patrolImpact(s,h,kind);
    return h;
  }
  return {s,f,hit};
}

test('Career counts seven separate unprotected body hits, then one ambulance ride',()=>{
  const {s,f,hit}=setup();
  s.session.guard=true;
  hit('rubber');
  s.session.guard=false;
  s.armor=8;
  hit('rubber');
  assert.equal(f.patrolHits.rubber,0);
  for(let i=1;i<=6;i++){
    const contact=hit('rubber');
    patrolImpact(s,contact,'rubber');
    assert.equal(f.patrolHits.rubber,i);
    assert.equal(f.player.rescue,'');
  }
  hit('rubber');
  assert.equal(f.player.rescue,'down');
  assert.deepEqual(f.patients,[-1]);
  for(let i=0;i<760&&f.player.rescue;i++) stepRescues(s,dt);
  assert.equal(f.transported,1);
  assert.equal(f.player.rescue,'');
  assert.equal(f.patrolHits.rubber,0);
});

test('Career recognises a head contact from actual swept hit height, even on the first round',()=>{
  const {s,f,hit}=setup();
  hit('rubber',1.65);
  assert.equal(f.player.rescue,'down');
  assert.equal(s.duel.player.fall,1.3);
  assert.equal(f.patrolHits.rubber,1);
});

test('Only physical canisters trigger the automatic walk and treatment behind the crowd',()=>{
  const {s,f,hit}=setup();
  Object.assign(s.duel.light,{phase:'cloud',x:0,z:-14,y:.22});
  for(let i=0;i<30;i++) stepField(s,dt,{});
  assert.ok(f.player.eyeSting>0);
  assert.equal(f.patrolHits.canister,0);
  Object.assign(s.duel.light,{phase:'idle',age:-100});
  f.player.eyeSting=0;
  hit('canister');
  hit('canister');
  assert.equal(f.player.rescue,'');
  hit('canister');
  assert.equal(f.player.rescue,'retreat');
  const rear=Math.max(...s.session.crowd.agents.filter(a=>a.side===1&&!a.hidden).map(a=>a.z));
  let treated=false;
  for(let i=0;i<830&&f.player.rescue;i++){
    const {x,z}=s.player;
    step(s,{x:0,y:0},dt,true);
    assert.ok(Math.hypot(s.player.x-x,s.player.z-z)<=3.51*dt);
    assert.equal(s.duel.player.fall,0);
    if (f.player.rescue==='treatment' && !treated) {
      treated=true;
      assert.ok(s.player.z>rear);
      assert.ok(Math.abs(f.ambulance.z-s.player.z-4.05)<.1);
      s.paused=true;
      const before=f.ambulance.treatment;
      stepRescues(s,1);
      assert.equal(f.ambulance.treatment,before);
      s.paused=false;
    }
  }
  assert.equal(treated,true);
  assert.equal(f.assisted,1);
  assert.equal(f.transported,0);
  assert.equal(f.ambulance.phase,'idle');
  assert.equal(f.player.rescue,'');
  assert.equal(f.patrolHits.canister,0);
  assert.equal(s.duel.player.health,100);
});

test('A blocked Career motor cannot lock controls indefinitely or award a phantom ambulance trip',()=>{
  const {s,f,hit}=setup();
  for(let i=0;i<3;i++) hit('canister');
  for(let i=0;i<120&&f.player.rescue;i++) {
    stepRescues(s,dt);
    s.player.z=-14;
    s.player.x=0;
  }
  assert.equal(f.ambulance.phase,'idle');
  assert.equal(f.player.rescue,'');
  assert.equal(f.transported,0);
  assert.equal(f.assisted,0);
});
