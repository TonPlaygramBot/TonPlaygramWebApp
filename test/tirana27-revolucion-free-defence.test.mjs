import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {commandArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {thinkArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import {arrestTime, liveContact, walkingContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle = {x:0, y:0};
function game(options = {}) {
  const s = begin(0, false, {...preset('free'), ...options});
  s.nextEffect = Infinity;
  return s;
}
function meet() {
  const s = game();
  const a = s.session.crowd.agents[0];
  Object.assign(s.player, {x:a.x, z:a.z+.85});
  return s;
}
function frame(s, input={}) {
  step(s, {...idle,...input},tick);
}
function push() {
  const s=meet();
  frame(s,{action:true});
  assert.equal(s.contact.ownerId,0);
  assert.equal(s.contact.contested,false);
  s.session.crowd.metrics.pushedId = -1;
  return s;
}
function divider(a,p) {
  const z=(a.z+p.z)/2;
  return {minX:-9,maxX:9,minZ:z,maxZ:z,minY:0,maxY:2,material:'wall'};
}

test('a forward guard softens pressure and the reach, then tires and still has a finite deadline',()=>{
  const s=push(), c=s.contact, behind=structuredClone(s), empty=structuredClone(s);
  for(const t of [s,behind,empty]) { t.stagger=0; t.session.guard=true; }
  behind.session.camera.yaw=Math.PI;
  empty.stamina=5;
  for(let i=0;i<87;i++){
    for(const t of [s,behind,empty]) liveContact(t,tick);
  }
  assert.equal(c.braced,true);
  assert.ok(c.risk<behind.contact.risk);
  assert.equal(c.distress,0);
  for(const t of [behind,empty]){
    assert.equal(t.contact.braced,false);
    assert.ok(t.contact.distress>0);
  }
  s.stamina=4;
  liveContact(s,tick);
  assert.equal(c.braced,false);
  for(let i=0;i<170;i++)liveContact(s,tick);
  assert.equal(s.outcome,'arrested');
  assert.equal(s.events.filter(e=>e==='lose').length,1);
});

test('directional pressure checks respect player view and thin obstacles before pushing',()=>{
  const s=meet(), a=s.session.crowd.agents[0];
  const rear=structuredClone(s), blocked=structuredClone(s);
  rear.session.camera.yaw=Math.PI;
  blocked.duel.walls.push(divider(a,s.player));
  frame(s,{guard:true});
  frame(rear,{guard:true});
  frame(blocked,{action:true});
  assert.ok(s.session.crowd.metrics.pressure<rear.session.crowd.metrics.pressure);
  assert.equal(blocked.session.crowd.metrics.pushed,false);
  assert.equal(blocked.contact.ownerId,-1);
  assert.equal(blocked.contact.risk,0);
});

test('a confirmed second push escalates the original owner once, with a bounded resist window',()=>{
  for(const rate of [30,60,120]){
    const s=push(), c=s.contact, u=s.session;
    u.push=true;
    u.crowd.metrics.pushedId=c.ownerId;
    liveContact(s,1/rate);
    assert.equal(c.contested,true);
    u.crowd.metrics.pushedId=-1;
    u.push=false;
    const waiting=structuredClone(s);
    s.resistHeld=true;
    for(let i=0;i<Math.round(1.2*rate);i++)liveContact(s,1/rate);
    assert.ok(c.risk>0 && c.resistance<1);
    liveContact(s,1/rate);
    assert.equal(c.ownerId,-1);
    assert.equal(c.respite,1);
    assert.equal(c.contested,false);
    for(let i=0;i<Math.round((arrestTime-.2)*rate);i++)liveContact(waiting,1/rate);
    assert.equal(waiting.outcome,'arrested');
  }
});

function exchange() {
  const s=meet(), a=s.session.crowd.agents[0];
  for(const c of [{type:'select',kind:'pad'},{type:'down'},{type:'up'}]) commandArcade(s,c);
  let reply;
  for(let i=0;i<140 && s.contact.replyId<0;i++){
    frame(s);
    if(a.duel.action?.variant==='jab')reply=a.duel.action.id;
  }
  assert.ok(reply);
  assert.equal(s.contact.replyId,a.id);
  assert.equal(s.contact.replySerial,reply);
  assert.equal(s.contact.ownerId,-1);
  return s;
}

test('a resolved exchange waits for the individual recovery and starts one contested attempt',()=>{
  const s=exchange();
  const before=structuredClone(s);
  liveContact(s,0);
  thinkArcade(s,0,assert.fail);
  assert.deepEqual(s,before);
  for(let i=0;i<75 && !s.contact.risk;i++)for(const t of [s,before])frame(t);
  assert.deepEqual(s,before);
  assert.equal(s.contact.ownerId,0);
  assert.equal(s.contact.contested,true);
  assert.equal(s.session.crowd.agents[0].duel.action,null);
  assert.equal(s.contact.phase,'warn');
  assert.equal(s.contact.replyId,-1);
});

test('a reply interrupted by a wall, a fall, level change or lost sight cannot restart from an old hit',()=>{
  const initial=exchange();
  for(const reason of ['wall','fall','level','hide','paint','dodge']){
    const s=structuredClone(initial);
    const a=s.duel.actors[0];
    if(reason==='wall')s.duel.walls.push(divider(a,s.player));
    if(reason==='fall')s.duel.player.fall=.25;
    if(reason==='level')a.level=1;
    if(reason==='hide')s.player.hidden=true;
    if(reason==='paint')a.duel.painted=true;
    if(reason==='dodge')s.session.dash=.12;
    liveContact(s,tick);
    assert.equal(s.contact.replyId,-1,reason);
    s.duel.player.fall=s.session.dash=a.level=0;
    s.player.hidden=a.duel.painted=false;
    a.duel.action=null;
    s.duel.walls.length=0;
    liveContact(s,tick);
    assert.equal(s.contact.risk,0,reason);
  }
});

test('paint releases the owner and cancels remembered pursuit without affecting the rest of the cast',()=>{
  const s=push(), a=s.duel.actors[0];
  for(let i=0;i<65;i++)liveContact(s,tick);
  assert.ok(a.duel.reach>0);
  a.duel.painted=true;
  liveContact(s,tick);
  assert.equal(s.contact.ownerId,-1);
  assert.equal(a.duel.reach,0);
  const other=s.duel.actors[1];
  for(const npc of s.duel.actors.slice(2))npc.visible=false;
  s.duel.engaged=true;
  s.contact.respite=0;
  s.stagger=0;
  Object.assign(other, {x:s.player.x,z:s.player.z-1.3,yaw:Math.PI});
  const started=[];
  for(let i=0;i<220;i++)thinkArcade(s,tick,actor=>{started.push(actor.id);return true;});
  assert.equal(a.duel.brain.mode,'regroup');
  assert.equal(a.duel.brain.target,null);
  assert.equal(a.duel.brain.moving,false);
  assert.ok(!started.includes(a.id));
  assert.ok(started.length>0);
  assert.equal(walkOut(s),true);
  const patrol=s.tour.traffic.crew[0];
  Object.assign(patrol,{x:s.player.x,z:s.player.z-.8,visible:true});
  patrol.duel.painted=true;
  walkingContact(s,patrol,tick);
  assert.equal(s.contact.risk,0);
});

function crowdScene() {
  const s=game({seed:2,tension:82});
  s.duel.engaged=true;
  for(let i=0;i<480 && !s.contact.marcherRisk;i++)frame(s);
  assert.ok(s.contact.marcherRisk>0);
  return s;
}
test('a sustained crowd clash has one reserved pair, one outcome and a finite route back to the group',()=>{
  const s=crowdScene(), c=s.contact;
  assert.equal(s.duel.actors.filter(a=>a.paired).length,2);
  const owner=c.attendingId, id=c.marcherId;
  for(let i=0;i<1200 && !c.detained;i++){
    if(c.attendingId===owner)assert.equal(s.duel.actors[id].faction,'marcher');
    frame(s);
  }
  assert.equal(c.detained,1);
  assert.equal(c.attendingId,-1);
  assert.equal(c.marcherId,-1);
  const leaving=s.duel.actors.find(a=>a.held);
  assert.ok(leaving?.dispersing);
  assert.equal(s.events.filter(e=>e==='marcherHeld').length,1);
  for(let i=0;i<290;i++)frame(s);
  assert.equal(leaving.held,false);
  assert.equal(c.detained,1);
});
test('marcher animation and ownership clear on separation, paint or district departure',()=>{
  const source=crowdScene();
  for(const reason of ['distance','paint','exit']){
    const s=structuredClone(source),c=s.contact;
    const a=s.duel.actors[c.attendingId],p=s.duel.actors[c.marcherId];
    if(reason==='distance')p.z+=5;
    if(reason==='paint')a.duel.painted=true;
    if(reason==='exit')assert.equal(walkOut(s),true);
    liveContact(s,tick);
    assert.equal(c.marcherRisk,0,reason);
    assert.equal(c.attendingId,-1);
    assert.equal(c.marcherId,-1);
    assert.equal(a.paired,false);
    assert.equal(p.paired,false);
    assert.equal(a.duel.reach,0);
  }
});
