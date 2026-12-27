import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {beginCustody,stepCustody,custodyStop} from '../webapp/src/games/tiranastreets-november/revolucion/custody.mjs';
import {custodyBayFor} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {liveContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
const idle={x:0,y:0};

function encounter() {
  const s=begin(0,false,{...preset('free'),district:1,career:true,count:30});
  const d=s.duel,u=s.session,crowd=u.crowd,van=d.van.custody;
  const [a,b]=d.actors.filter(a=>a.unit==='fnsh');
  const [p,q]=d.actors.filter(a=>a.side>0&&!a.helper);
  for(const actor of d.actors) actor.visible=actor===a || actor===p;
  Object.assign(a,{x:0,z:-10,yaw:Math.PI});
  Object.assign(p,{x:.7,z:-10});
  d.engaged=true;
  function shot(y=1.2,author=-1,kind='chalk') {
    const action={id:++d.serial,author,kind,targets:[],group:author>=0,round:1};
    d.shots.push({kind,action,x:a.x,y,z:a.z+.9,vx:0,vy:0,vz:-65,gravity:0,age:0,life:1});
  }
  function arrest() {
    Object.assign(s.player,{x:.7,z:-10});
    s.contact.risk=1;
    s.contact.ownerId=a.id;
    u.camera.kind='first';
    d.player.selected='ink';
    s.outcome='arrested';
    beginCustody(s,a,s.player);
  }
  return {s,d,u,crowd,van,a,b,p,q,shot,arrest};
}

test('a hit during a crowd escort frees only that detainee, including an armour-only hit',()=>{
  const {s,d,crowd,a,b,p,q,shot}=encounter();
  Object.assign(p,{held:true,heldTime:4.6,dispersing:true});
  s.contact.detained=1;
  beginCustody(s,a,p);
  b.visible=q.visible=true;
  Object.assign(b,{x:-2,z:-10});
  Object.assign(q,{x:-2.7,z:-10});
  beginCustody(s,b,q);
  shot();
  finishArcade(s,tick);
  assert.equal(d.last.target,a.id);
  assert.equal(a.duel.health,100);
  assert.equal(a.duel.armor,8);
  stepCustody(s,tick);
  assert.equal(crowd.transfers.length,1);
  assert.equal(crowd.transfers[0].id,q.id);
  assert.ok(q.custodyPose && b.boarding);
  assert.ok(!p.held && !p.paired && !p.heldTime && !p.boarding && !p.custodyPose && !p.hidden);
  assert.ok(!a.boarding && !a.custodyPose && !a.duel.gripHit);
  assert.ok(p.starBreak>0 && p.dispersing);
  assert.equal(crowd.takenIn,0);
  assert.equal(s.contact.detained,0);
  beginCustody(s,d.actors.find(o=>o.side<0 && !o.boarding),p);
  assert.equal(crowd.transfers.length,1);
});

test('an airborne marcher shot releases Turi, restores control and prevents immediate re-grab',()=>{
  const {s,u,d,crowd,a,p,shot,arrest}=encounter();
  shot(1.2,p.id);
  arrest();
  finishArcade(s,tick);
  assert.equal(d.shots.length,1);
  s.paused=true;
  step(s,idle,tick);
  assert.equal(d.shots[0].age,0);
  assert.ok(s.player.custodyPose);
  s.paused=false;
  step(s,idle,tick);
  assert.equal(d.effects.at(-1).target,a.id);
  assert.equal(s.outcome,'');
  assert.ok(!s.player.custodyPose && !u.inCustody && !a.boarding && !a.custodyPose);
  assert.equal(u.camera.kind,'first');
  assert.equal(d.player.selected,'ink');
  assert.equal(s.contact.risk,0);
  assert.equal(s.contact.ownerId,-1);
  assert.equal(crowd.takenIn,0);
  assert.equal(crowd.transfers.length,0);
  assert.equal(s.tour.contest.zones[1].owner,'');
  assert.ok(s.contact.respite>0);
  crowd.metrics.pushedId=a.id;
  for(let i=0;i<30;i++) liveContact(s,tick);
  assert.equal(s.contact.risk,0);
  const clock=s.elapsed;
  step(s,idle,tick);
  assert.ok(s.elapsed>clock);
});

test('injured escort relinquishes boarding before entering the normal rescue system',()=>{
  const {s,p,a,shot,crowd}=encounter();
  beginCustody(s,a,p);
  shot(1.64);
  finishArcade(s,tick);
  stepCustody(s,tick);
  assert.ok(a.knockedOut && !a.boarding && !a.custodyPose && !a.duel.gripHit);
  assert.ok(!p.held && !p.hidden && !p.custodyPose);
  assert.equal(crowd.transfers.length,0);
  assert.equal(crowd.takenIn,0);
});

test('a hit at the open door releases outside the collider, never after the door closes',()=>{
  for(const delivered of [false,true]){
    const {s,a,p,crowd,van}=encounter(),bay=custodyBayFor(van.district);
    Object.assign(p,custodyStop(bay));
    beginCustody(s,a,p);
    for(let i=0;i<390 && (delivered ? !p.hidden : !p.custodyPose?.rise);i++) stepCustody(s,tick);
    assert.equal(van.doorOwner,a.id);
    a.duel.health-=5;
    for(let i=0;i<60;i++)stepCustody(s,tick);
    assert.equal(crowd.takenIn,Number(delivered));
    assert.equal(!!p.hidden,delivered);
    assert.equal(van.doorOwner,undefined);
    assert.equal(van.doorOpen,0);
    assert.equal(crowd.transfers.length,0);
    if(!delivered) assert.ok(Math.abs(p.x-bay.x)>bay.halfWidth+.35);
  }
});

test('an unbroken player transfer settles the district once, only once the door closes',()=>{
  const {s,crowd,arrest}=encounter();
  arrest();
  step(s,idle,tick);
  assert.deepEqual(s.tour.contest.police,[]);
  for(let i=0;i<1400 && s.player.custodyPose;i++) step(s,idle,tick);
  assert.equal(crowd.takenIn,1);
  assert.equal(s.outcome,'arrested');
  assert.deepEqual(s.tour.contest.police,[1]);
});

test('a live Flaka zone breaks an exposed grip while a wall shields the escort',()=>{
  for (const cover of [false,true]) {
    const {s,d,u,a,arrest}=encounter();
    arrest();
    if (cover) d.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.5,maxZ:-9.4,material:'wall'});
    d.zones.push({id:7,author:-1,kind:'flare',x:0,y:.015,z:-9,age:0,life:5.5,radius:1.8});
    finishArcade(s,tick);
    step(s,idle,tick);
    assert.equal(!!s.player.custodyPose,cover);
    assert.equal(!!a.duel.flareCue,!cover);
    assert.equal(s.outcome,cover?'arrested':'');
    assert.equal(u.crowd.takenIn,0);
  }
});
