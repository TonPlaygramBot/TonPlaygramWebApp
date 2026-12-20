import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade, cancelArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { groupContact, reprise } from '../webapp/src/games/tiranastreets-november/revolucion/crowdChorus.mjs';
import { walkOut, joinDistrict } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
const idle={x:0,y:0};
const play=(count=30)=>begin(0,false,{...preset('free'),count});
function run(s,ticks) {
  const log=[];
  for(let i=0;i<ticks;i++) {
    step(s,idle,tick);
    log.push(...s.duel.sounds.splice(0));
  }
  return log;
}
function use(s,kind) {
  for (const cmd of [{type:'select',kind},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
}
for (const kind of ['chalk','nova','flare','ink','bloom']) {
  test('local '+kind+' responders share an invitation, each spends once and keeps a separate hand and ID',()=>{
    const s=play(), d=s.duel;
    const old=d.actors.map(a=>a.duel.ammo[kind]);
    use(s,kind);
    const log=run(s,kind==='nova'?254:178);
    const members=d.chorus.members;
    assert.ok(members.length>1 && members.length<=5);
    const hits=log.filter(e=>e.group);
    assert.equal(new Set(hits.map(e=>e.id)).size,hits.length);
    assert.equal(new Set(hits.map(e=>e.author)).size,members.length);
    for (const a of d.actors) {
      if (members.includes(a.id)) {
        assert.equal(a.faction,'marcher');
        assert.ok(old[a.id]>0);
        assert.equal(hits.filter(e=>e.author===a.id).length,kind==='nova'?6:1);
      }
      assert.equal(a.duel.ammo[kind],old[a.id]-Number(members.includes(a.id)));
    }
    assert.equal(d.chorus.blocks,hits.filter(e=>e.result==='blocked').length);
    assert.equal(d.chorus.contacts,hits.filter(e=>e.result==='hit').length);
    assert.equal(d.last.author,-1);
    assert.equal(s.events.filter(e=>e==='novaPulse').length,kind==='nova'?24:0);
    assert.ok(d.score<=1);
    assert.ok(d.shots.length<=32);
    assert.equal(walkOut(s),true);
    assert.equal(joinDistrict(s,begin),true);
    for (const id of members) assert.equal(s.duel.actors[id].duel.ammo[kind],old[id]-1);
    assert.equal(s.duel.chorus.id,0);
    assert.equal(s.duel.shots.length,0);
  });
}

test('cancel, unrelated street art, empty inventory and occluded marchers cannot invite the group',()=>{
  const s=play();
  use(s,'nova');
  run(s,5);
  cancelArcade(s);
  run(s,34);
  assert.equal(s.duel.chorus.id,0);
  assert.equal(s.duel.player.ammo.nova,9);
  for (const a of s.duel.actors) a.duel.ammo.nova=0;
  use(s,'nova');
  run(s,22);
  assert.equal(s.duel.chorus.id,0);
  const w=play();
  w.duel.walls.push({minX:-9,maxX:9,minZ:-1.1,maxZ:-1,minY:0,maxY:4,material:'glass'});
  use(w,'chalk');
  run(w,65);
  assert.equal(w.duel.chorus.id,0);
  const a=play();
  step(a,{...idle,art:'fireworks'},tick);
  run(a,35);
  assert.equal(a.duel.chorus.id,0);
});

test('a held or tired member cannot join and an interruption before release retains stock',()=>{
  const s=play();
  use(s,'chalk');
  run(s,24);
  const id=s.duel.chorus.members[0],a=s.duel.actors[id];
  assert.ok(a.duel.action.group);
  const stock=a.duel.ammo.chalk;
  a.duel.stun=.6;
  run(s,28);
  assert.equal(a.duel.ammo.chalk,stock);
  assert.equal(a.duel.action,null);
  const exhausted=play();
  for (const actor of exhausted.duel.actors) if(actor.faction==='marcher') actor.stamina=2;
  use(exhausted,'chalk');
  run(exhausted,24);
  assert.equal(exhausted.duel.chorus.id,0);
});

test('a cancelled Nova round ends the response and preserves unspent stock and live pulses',()=>{
  for(const ticks of [16,39]){
    const s=play(),d=s.duel;
    const stock=d.actors.map(a=>a.duel.ammo.nova);
    use(s,'nova');
    run(s,ticks);
    const members=d.chorus.members.map(id=>d.actors[id]);
    assert.ok(members.length>1);
    const fired=ticks===39;
    for(const a of members) assert.equal(a.duel.action.spent,fired);
    const shot=d.shots.find(b=>b.action.author===-1);
    assert.ok(shot);
    const age=shot.age;
    cancelArcade(s);
    run(s,1);
    assert.ok(shot.age>age);
    assert.ok(members.every(a=>!a.duel.action && a.duel.rest>0));
    assert.equal(d.chorus.last,'');
    for(const a of members)assert.equal(a.duel.ammo.nova,stock[a.id]-Number(fired));
    run(s,62);
    assert.ok(d.actors.every(a=>!a.lightStep?.lane && a.duel.action?.kind!=='nova'));
  }
});

test('rescue and recovery roles take priority during a Nova invitation',()=>{
  const s=play(), d=s.duel;
  use(s,'nova');
  run(s,16);
  const [a,b]=d.chorus.members.map(id=>d.actors[id]);
  const stock=a.duel.ammo.nova, other=b.duel.ammo.nova;
  a.receiving=true;
  b.supportFor=a.id;
  run(s,1);
  assert.equal(a.duel.action,null);
  assert.equal(b.duel.action,null);
  assert.equal(a.duel.ammo.nova,stock);
  assert.equal(b.duel.ammo.nova,other);
});

test('the group has one visible response per participant, no health damage and no points from repeats',()=>{
  const s=play(),d=s.duel,a=d.actors[0],v=a.duel;
  d.chorus.id=10;
  const act={kind:'chalk',round:10}, contact={material:'body',dx:0,dz:-1};
  const {health,armor,morale}=v;
  groupContact(s,act,contact,a);
  groupContact(s,act,contact,a);
  assert.equal(v.health,health);
  assert.equal(v.armor,armor);
  assert.equal(v.morale,morale-4);
  assert.equal(d.score,0);
  assert.ok(v.yieldTime>0 && d.chorus.ground>0);
  const b=d.actors[1];
  groupContact(s,act,{...contact,material:'shield'},b);
  assert.ok(b.duel.panelHit>0);
  assert.equal(b.duel.yieldTime,0);
  const ground=d.chorus.ground;
  run(s,45);
  assert.equal(d.chorus.ground,ground);
  run(s,226);
  assert.equal(d.chorus.ground,0);
});

test('a clash can replay a call with a local marcher as leader once, without chaining',()=>{
  const s=play();
  s.duel.engaged=true;
  s.session.director.event='clash';
  s.session.director.age=0;
  Object.assign(s.duel.chorus,{last:'nova',repeat:0});
  const log=run(s,173);
  assert.ok(log.some(e=>e.group));
  assert.equal(s.duel.chorus.last,'');
  assert.ok(s.duel.chorus.members.length>1);
  assert.equal(s.duel.player.ammo.nova,9);
  assert.equal(s.duel.score,0);
  const visits=[];
  reprise(s,a=>visits.push(a));
  assert.equal(visits.length,0);
});

test('a single fixed clock synchronises simultaneous pulses across 30, 60 and 120 Hz and honours pause',()=>{
  function playAt(fps) {
    const s=play(60), clock=fixedClock(), frames=[];
    use(s,'nova');
    for(let i=0;i<fps*3;i++) clock(1/fps,dt=>{
      step(s,idle,dt);
      const ids=s.duel.shots.filter(b=>b.action.group && b.age===0).map(b=>b.action.id);
      if (ids.length) frames.push([s.elapsed,...ids]);
    });
    assert.ok(frames.some(f=>f.length>=3));
    return [frames,s.duel.chorus,s.duel.player.ammo];
  }
  assert.deepEqual(playAt(30),playAt(60));
  assert.deepEqual(playAt(120),playAt(60));
});
