import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { warningTime, arrestTime, liveContact, respiteTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { flareRetreat, pressureOfficer } from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import { commandArcade, finishArcade, prepareArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

const idle = {x:0, y:0};
function gathering() {
  const s = begin(0,false,{...preset('free'),tension:78});
  s.nextEffect = Infinity;
  return s;
}
function atLine() {
  const s = gathering();
  const a = s.duel.actors.find(a=>a.unit==='fnsh');
  Object.assign(s.player,{x:a.x,z:a.z+1.32});
  return {s,a,c:s.contact};
}

test('a tense gathering allows one visible warning and approach without a Push, on the fixed clock',()=>{
  function replay(fps) {
    const {s,a,c} = atLine();
    const clock=fixedClock(), phases=[];
    for(let i=0;i<fps*3;i++) clock(1/fps,dt=>{
      step(s,idle,dt);
      if(phases.at(-1)?.[0]===c.phase) return;
      phases.push([c.phase,s.elapsed]);
      assert.equal(c.ownerId,a.id);
      assert.notEqual(c.attendingId,a.id);
      assert.ok(c.alert);
      if(c.phase==='warn') {
        assert.equal(a.duel.reach,0);
        assert.equal(c.distress,0);
      } else {
        assert.ok(s.elapsed>=warningTime);
        assert.ok(Math.hypot(s.player.x-a.x,s.player.z-a.z)<1.24);
        assert.ok(a.duel.reach>0);
      }
    });
    assert.equal(s.outcome,'arrested');
    assert.equal(s.duel.engaged,false);
    assert.equal(s.events.filter(e=>e==='lineWarning').length,1);
    assert.equal(s.events.filter(e=>e==='lose').length,1);
    assert.deepEqual(phases.map(([phase])=>phase),['warn','reach','hold']);
    assert.ok(Math.abs(s.elapsed-arrestTime)<tick);
    return phases;
  }
  const fixed=replay(60);
  for(const fps of [30,120]) assert.deepEqual(replay(fps),fixed);
});

test('an autonomous warning releases on interruption with no delayed grab or immediate hand-off',()=>{
  const {s} = atLine();
  step(s,idle,tick);
  assert.ok(s.contact.alert);
  const interruptions = {
    dash: s=>{s.session.dash=.1;},
    truce: s=>{s.session.director.event='calm';},
    spectator: s=>{s.session.camera.kind='spectator';},
    map: s=>{s.session.camera.kind='overview';},
    height: s=>{s.player.level=1;},
    withdrawal: (s,a)=>{pressureOfficer(s,a,{kind:'flare',author:-1},false);},
    wall: (s,a)=>{
      const z=(a.z+s.player.z)*.5;
      s.duel.walls.push({minX:-9,maxX:9,minY:0,maxY:2,minZ:z,maxZ:z,material:'wall'});
    },
    elevatedWall: (s,a)=>{
      s.player.level=a.level=4;
      const z=(a.z+s.player.z)*.5;
      s.duel.walls.push({minX:-9,maxX:9,minY:4,maxY:6,minZ:z,maxZ:z,material:'wall'});
    }
  };
  for (const [why,change] of Object.entries(interruptions)) {
    const t=structuredClone(s), c=t.contact, a=t.duel.actors[c.ownerId];
    change(t,a);
    liveContact(t,0);
    assert.equal(c.risk,s.contact.risk);
    liveContact(t,tick);
    assert.equal(c.ownerId,-1,why);
    assert.equal(c.risk,0,why);
    assert.equal(a.duel.reach,0,why);
    assert.equal(c.alert,false,why);
    assert.equal(c.alertRest,respiteTime,why);
    t.session.dash=t.player.level=0;
    t.session.director.event='gather';
    t.session.camera.kind='follow';
    t.duel.walls.length=0;
    liveContact(t,respiteTime*.9);
    assert.equal(c.ownerId,-1,why);
    assert.equal(t.outcome,'',why);
  }
});

test('an unclosed gap at the end of a warning cannot produce a reach or distress',()=>{
  const {s,c} = atLine();
  step(s,idle,tick);
  assert.ok(c.alert);
  // Keep both positions fixed instead of advancing walking animations.
  liveContact(s,warningTime);
  assert.equal(c.ownerId,-1);
  assert.equal(c.distress,0);
  assert.ok(!s.events.includes('disoriented'));
});

test('a high-tension marcher pair resolves while Turi simply observes',()=>{
  const s=gathering(), c=s.contact;
  let owner, partner;
  const phases=new Set();
  for(let i=0;i<300 && !c.detained;i++){
    step(s,idle,tick);
    if(c.attendingId<0) continue;
    owner ??= s.duel.actors[c.attendingId];
    partner ??= s.duel.actors[c.marcherId];
    assert.equal(c.attendingId,owner.id);
    assert.equal(c.marcherId,partner.id);
    assert.equal(owner.unit,'fnsh');
    assert.equal(partner.faction,'marcher');
    assert.ok(owner.paired && partner.paired);
    phases.add(c.marcherPhase);
  }
  assert.deepEqual([...phases],['warn','reach','hold']);
  assert.equal(c.detained,1);
  assert.ok(partner.held && !partner.paired && !owner.paired);
  assert.equal(c.risk,0);
  assert.equal(s.duel.engaged,false);
});

test('the FNSH mist cue follows a visible warning and fades without creating an arrest clock',()=>{
  const {s,a,c}=atLine();
  for(const other of s.duel.actors) other.visible=a===other;
  s.player.z=a.z+1.2;
  s.session.tension=62;
  s.duel.engaged=true;
  let warned=false;
  for(let i=0;i<160 && !s.duel.last;i++){
    s.elapsed+=tick;
    liveContact(s,tick);
    finishArcade(s,tick);
    if(a.duel.brain.mode==='warn') warned=true;
    if(a.duel.action) assert.ok(warned);
  }
  assert.equal(s.duel.last?.variant,'mist');
  assert.equal(s.duel.last.target,-1);
  assert.ok(c.distress>0);
  const peak=c.distress;
  liveContact(s,0);
  assert.equal(c.distress,peak);
  liveContact(s,.2);
  assert.ok(c.distress>0 && c.distress<peak);
  liveContact(s,1);
  assert.equal(c.distress,0);
  assert.equal(c.risk,0);
  assert.equal(c.ownerId,-1);
});

test('an accepted Flaka cue follows its actor until the finite rest ends, without stacking',()=>{
  const s=gathering(), a=s.duel.actors.find(a=>a.unit==='fnsh'), v=a.duel;
  s.trucks.length=0;
  for(const other of s.duel.actors) other.visible=a===other;
  Object.assign(a,{x:0,z:-5,yaw:Math.PI,resolve:100,stamina:100});
  Object.assign(s.session.camera,{yaw:0,pitch:0});
  v.panelRest=3;
  for(const cmd of [{type:'select',kind:'flare'},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
  function advance(){
    s.elapsed+=tick;
    prepareArcade(s,idle,tick);
    finishArcade(s,tick);
  }
  for(let i=0;i<120 && !s.duel.last;i++) advance();
  assert.equal(s.duel.last?.target,a.id);
  assert.equal(s.duel.last?.result,'hit');
  assert.equal(v.flareCue,flareRetreat);
  assert.equal(v.withdraw,flareRetreat);
  assert.equal(v.health,100);
  assert.equal(v.armor,20);
  for(let i=0;i<Math.round(flareRetreat/tick);i++){
    assert.ok(v.withdraw>0);
    assert.equal(v.flareCue,v.withdraw);
    assert.equal(pressureOfficer(s,a,{kind:'flare',author:-1},false),false);
    advance();
  }
  assert.equal(v.withdraw,0);
  assert.equal(v.flareCue,0);
  assert.ok(v.rejoin>0);
  assert.equal(pressureOfficer(s,a,{kind:'flare',author:-1},false),false);
  assert.equal(v.flareCue,0);
});
