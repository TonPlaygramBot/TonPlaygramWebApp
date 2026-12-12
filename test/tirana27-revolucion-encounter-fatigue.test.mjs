import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {liveContact,marcherTime} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {thinkArcade,stepWard} from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import {stepFoot} from '../webapp/src/games/tiranastreets-november/revolucion/patrolFoot.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function square() {
  const s = begin(0,false,preset('free'));
  const a = s.duel.actors.find(person => person.unit === 'fnsh');
  const p = s.duel.actors.find(person => person.faction === 'marcher');
  for(const other of s.duel.actors) other.visible = a === other;
  Object.assign(a,{x:0,z:-4,stamina:100,yaw:Math.PI});
  Object.assign(s.player,{x:0,z:0});
  s.duel.engaged = true;
  s.trucks.length = 0;
  s.nextEffect = Infinity;
  return {s,a,p,c:s.contact};
}

function cue(s,a,author) {
  s.duel.effects.push({id:12,result:'hit',kind:'chalk',target:a.id,author,
    age:0,x:a.x,y:1,z:a.z,dx:0,dz:-1});
}

function observe(s, count=1) {
  for(let i=0;i<count;i++) {
    thinkArcade(s,tick,assert.fail);
    stepWard(s,tick);
    for(const e of s.duel.effects) e.age += tick;
  }
}

test('a late cover follows a local group contact without identifying Turi or raising twice',()=>{
  const {s,a,p} = square();
  const v = a.duel;
  v.stun = .17;
  cue(s,a,p.id);
  observe(s,10);
  assert.equal(v.guard,0);
  v.stun = 0;
  observe(s,20);
  assert.equal(v.guard,1);
  assert.equal(v.brain.mode,'cover');
  assert.equal(v.brain.challenge,0);
  assert.equal(v.brain.target,null);
  observe(s,110);
  assert.equal(v.stamina,96);
  assert.equal(v.guard,0);
  assert.equal(v.brain.ward.phase,'idle');
  assert.equal(v.brain.target,null);
});

test('a personal reply closes a visible gap, then loses the target across a divider',()=>{
  const {s,a} = square();
  cue(s,a,-1);
  observe(s,51);
  assert.equal(a.duel.brain.mode,'approach');
  assert.equal(a.duel.brain.target,-1);
  s.duel.walls.push({minX:-2,maxX:2,minY:0,maxY:3,minZ:-2,maxZ:-2,material:'wall'});
  observe(s,20);
  assert.equal(a.duel.brain.target,null);
  assert.equal(a.duel.brain.moving,false);
  assert.equal(a.duel.guard,0);
});

test('the approach leaves a readable unguarded warning before a single reply',()=>{
  const {s,a} = square();
  cue(s,a,-1);
  observe(s,82);
  assert.equal(a.duel.brain.mode,'approach');
  s.player.z = a.z + 1.3;
  const attempts = [];
  let signalled = 0;
  for(let i=0;i<80;i++) {
    thinkArcade(s,tick,(actor,id)=>{
      assert.equal(actor.id,a.id);
      assert.equal(id,-1);
      assert.ok(signalled*tick >= .3);
      attempts.push(i);
      return true;
    });
    stepWard(s,tick);
    if(a.duel.brain.mode==='warn') {
      assert.equal(a.duel.guard,0);
      signalled++;
    }
  }
  assert.equal(attempts.length,1);
});

test('withdrawal cancels an active brace, player hold and follow-up invitation',()=>{
  const {s,a,c} = square();
  cue(s,a,-1);
  observe(s,21);
  assert.equal(a.duel.guard,1);
  s.player.z = a.z+.9;
  s.session.crowd.metrics.pushedId = a.id;
  liveContact(s,1.4);
  assert.ok(a.duel.reach>0);
  a.duel.withdraw = 1;
  liveContact(s,tick);
  observe(s,90);
  assert.equal(c.ownerId,-1);
  assert.equal(c.risk,0);
  assert.equal(a.duel.guard,0);
  assert.equal(a.duel.reach,0);
  assert.equal(a.duel.brain.challenge,0);
  assert.equal(a.duel.brain.ward.active,false);
  assert.equal(a.duel.brain.mode,'regroup');
});

test('a fatigued owner loses the contest and does not hand it to another officer',()=>{
  const {s,a,c} = square();
  s.player.z = a.z+.9;
  a.stamina = 11;
  s.session.crowd.metrics.pushedId = a.id;
  liveContact(s,tick);
  assert.equal(c.ownerId,a.id);
  s.session.crowd.metrics.pushedId = -1;
  for(let i=0;i<180;i++) liveContact(s,tick);
  assert.equal(c.ownerId,-1);
  assert.equal(c.risk,0);
  assert.equal(a.duel.reach,0);
  assert.equal(a.duel.stamina,a.stamina);
  assert.equal(s.outcome,'');
});

// Build the ordinary contact grid, then test only the encounter clock.
function pair() {
  const scene = square();
  const {s,a,p,c} = scene;
  s.duel.engaged = false;
  a.z = -23;
  Object.assign(p,{x:a.x,z:a.z+.78,visible:true});
  step(s,{x:0,y:0},tick);
  s.duel.engaged = true;
  s.session.crowd.tick = 6;
  s.session.tension = 52;
  a.tension = 67;
  assert.ok(a.touching && p.touching);
  liveContact(s,tick);
  assert.equal(c.attendingId,a.id);
  assert.equal(c.marcherId,p.id);
  assert.equal(c.marcherPhase,'warn');
  return scene;
}

for(const rate of [30,60,120]) {
  test('individual effort and fatigue decide a finite contest at '+rate+' Hz',()=>{
    for(const tired of [true,false]) {
      const {s,a,p,c} = pair();
      Object.assign(a,{stamina:tired?27:95,balance:tired?26:95});
      Object.assign(p,{stamina:100,morale:100,balance:100});
      const before = structuredClone(s);
      liveContact(s,0);
      assert.deepEqual(s,before);
      let peaks = 0, tug = false;
      for(let i=0;i<Math.ceil(marcherTime*rate) && c.attendingId>=0;i++) {
        liveContact(s,1/rate);
        if(!tug && c.marcherTug>.5) peaks++;
        tug = c.marcherTug>.5;
        if(tug) assert.ok(c.marcherEffort>0 && a.duel.reach>0);
      }
      assert.equal(peaks,3);
      assert.equal(c.detained,tired?0:1);
      assert.equal(p.held,!tired);
      assert.equal(p.starBreak>0,tired);
      assert.ok(a.stamina<(tired?27:95) && p.stamina<100);
      assert.ok(c.recovery>0 && !a.paired && !p.paired);
      assert.equal(c.marcherEffort,0);
      assert.equal(c.marcherTug,0);
      assert.equal(c.marcherId,-1);
      assert.equal(a.duel.reach,0);
    }
  });
}

test('withdrawing from a paired contest unbinds both actors without moving a body through a wall',()=>{
  for(const reason of ['withdraw','divider']) {
    const {s,a,p,c} = pair();
    liveContact(s,1.22);
    assert.ok(c.marcherEffort>0 && Math.cos(a.yaw-p.yaw)<-.99);
    const z = (a.z+p.z)/2;
    if(reason==='withdraw') a.duel.withdraw = .7;
    else s.duel.walls.push({minX:-2,maxX:2,minY:0,maxY:3,minZ:z,maxZ:z,material:'wall'});
    const before = [a.vx,a.vz,p.vx,p.vz];
    liveContact(s,tick);
    assert.deepEqual([a.vx,a.vz,p.vx,p.vz],before);
    assert.equal(c.detained,0);
    assert.equal(c.marcherTug,0);
    assert.equal(c.marcherEffort,0);
    assert.ok(!a.paired && !p.paired);
  }
});

test('a retreating walking crew returns without resuming the same encounter',()=>{
  const {s,c}=square();
  assert.ok(walkOut(s));
  const car = {kind:'sedan',x:0,y:0,z:-24,yaw:0,phase:'pursuit',age:0,door:1};
  Object.assign(s.player,{x:0,z:-31});
  for(let i=0;i<180 && !c.risk;i++) stepFoot(s,car,tick);
  assert.ok(c.risk>0);
  const crew = s.tour.traffic.crew;
  for(const a of crew) {
    a.resolve = 20;
    Object.assign(a.duel,{withdraw:.3,stamina:13,morale:10});
  }
  for(let i=0;i<90;i++) stepFoot(s,car,tick);
  assert.equal(c.ownerId,-1);
  assert.ok(crew.every(a=>a.finished && !a.duel.withdraw && !a.duel.reach));
  assert.ok(crew.every(a=>a.duel.rejoin>0 && a.resolve>=66 && a.duel.stamina>=48 && a.duel.morale>=45));
  stepFoot(s,null,tick);
  assert.ok(crew.every(a=>!a.visible && !a.finished && a.duel.stamina===100));
  for(let i=0;i<90;i++) stepFoot(s,null,tick);
  assert.ok(crew.every(a=>!a.duel.rejoin));
});
