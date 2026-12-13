import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {commandArcade, finishArcade, prepareArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {stepWard, thinkArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {sampleStreetPose,streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

// Fix the two actors at the centre of a clear street. The controller,
// animation clock, token flight, contact and rest all use the live code.
function scene() {
  const s = begin(0,false,preset('free'));
  const d = s.duel;
  const officer = d.actors.find(a=>a.unit==='fnsh');
  const marcher = d.actors.find(a=>a.faction==='marcher');
  for (const a of d.actors) a.visible = a===officer || a===marcher;
  Object.assign(officer,{x:0,z:-6,yaw:Math.PI,shield:0,stamina:100});
  Object.assign(marcher,{x:-4,z:0,yaw:0});
  Object.assign(s.session.camera,{yaw:0,pitch:0});
  d.engaged = true;
  s.trucks.length = 0;
  return {s,officer,marcher};
}

function cue(author=-1) {
  return {x:0,y:1.2,z:-1,vx:0,vy:0,vz:-15,kind:'chalk',
    age:0,life:2.4,resting:false,action:{id:15,author,resolved:false}};
}
function observe(s,n) {
  for (let i=0;i<n;i++) {
    thinkArcade(s,tick,()=>false);
    stepWard(s,tick);
  }
}

test('a local panel rises and settles on a finite clock even through an uninterrupted light show',()=>{
  const {s,officer:a,marcher:m}=scene();
  const d=a.duel;
  s.duel.shots.push({...cue(m.id),kind:'nova'});
  observe(s,1);
  assert.equal(d.brain.ward.phase,'raise');
  assert.equal(d.guard,0);
  assert.equal(d.stamina,96);
  assert.equal(d.brain.target,null);
  observe(s,10);
  assert.ok(d.guard>0 && d.guard<1);
  assert.equal(d.guard,a.shield);
  const copy=structuredClone(s);
  stepWard(s,0);
  assert.deepEqual(s,copy);
  observe(s,10);
  assert.equal(d.guard,1);
  assert.equal(d.brain.ward.phase,'hold');
  let lowered=false;
  for(let i=0;i<38;i++){
    observe(s,1);
    lowered ||= d.brain.ward.phase==='lower' && d.guard<1 && d.guard>0;
  }
  assert.ok(lowered);
  assert.equal(d.brain.ward.phase,'recover');
  assert.equal(d.guard,0);
  assert.equal(a.shield,0);
  assert.equal(d.stamina,96);
  observe(copy,48);
  assert.deepEqual(s,copy);
  s.duel.shots.length=0;
  observe(s,60);
  assert.equal(d.brain.ward.phase,'idle');
  assert.equal(d.guard,0);
});

test('a cue behind a divider, spent, crossing, high, behind, friendly or outside this level cannot summon a panel',()=>{
  for(const reason of ['divider','spent','crossing','high','behind','friendly','different floor','bounced','inactive']){
    const {s,officer:a}=scene();
    const token=cue();
    s.duel.shots.push(token);
    if(reason==='divider')s.duel.walls.push({minX:-3,maxX:3,minZ:-4,maxZ:-4,minY:0,maxY:3,material:'glass'});
    if(reason==='spent')token.action.resolved=true;
    if(reason==='crossing')token.vx=20;
    if(reason==='high')token.y=6;
    if(reason==='behind')a.yaw=0;
    if(reason==='friendly')token.action.author=a.id;
    if(reason==='different floor')a.level=4;
    if(reason==='bounced')token.resting=true;
    if(reason==='inactive')s.tour.walking=true;
    observe(s,25);
    assert.equal(a.duel.guard,0,reason);
    assert.equal(a.duel.stamina,100,reason);
    assert.equal(a.duel.brain.ward.phase,'idle',reason);
  }
});

test('the pose and the actual moving panel agree on forward, rear and level contacts',()=>{
  const {s,officer:a}=scene();
  s.duel.shots.push(cue());
  observe(s,20);
  const from = {x:0,y:1.25,z:-1}, to = {x:0,y:1.25,z:-7};
  assert.equal(sweep(s,from,to).material,'shield');
  assert.equal(sweep(s,to,from).material,'body');
  a.level=3;
  assert.equal(sweep(s,from,to),null);
  assert.equal(sweep(s,{...from,y:4.25},{...to,y:4.25}).material,'shield');
});

test('support officers lift their arms for visible lights without gaining a panel collider',()=>{
  for (const unit of ['shqiponjat','operacionalja']) {
    const {s,officer:a}=scene();
    a.unit=unit;
    const token=cue();
    s.duel.shots.push(token);
    observe(s,20);
    assert.equal(a.duel.brain.ward.phase,'idle');
    token.kind='nova';
    const frame=streetPose();
    for (let i=0;i<24;i++) {
      observe(s,1);
      sampleStreetPose(frame,a,s.duel.actors,s.contact,i*tick,tick,false);
    }
    assert.ok(frame.cover>.8);
    assert.equal(a.duel.brain.ward.phase,'hold');
    assert.equal(a.duel.guard,0);
    assert.equal(a.shield,0);
    assert.equal(sweep(s,{x:0,y:1.25,z:-1},{x:0,y:1.25,z:-7}).material,'body');
    s.duel.shots.length=0;
    observe(s,90);
    assert.equal(a.duel.brain.ward.phase,'idle');
    assert.equal(a.duel.brain.ward.level,0);
    assert.equal(a.duel.stamina,96);
  }
});

test('taking a turn, losing balance, having the panel rest or starting an encounter cancels the raised pose',()=>{
  for(const reason of ['turn','fall','tired','rest','paired','arrest','paint']){
    const {s,officer:a}=scene();
    s.duel.shots.push(cue());
    observe(s,20);
    assert.equal(a.duel.guard,1);
    if(reason==='turn')a.duel.action={kind:'pad',phase:'wind'};
    if(reason==='fall')a.duel.fall=1.3;
    if(reason==='tired')a.duel.stamina=4;
    if(reason==='rest')a.duel.panelRest=1;
    if(reason==='paired')a.paired=true;
    if(reason==='arrest')s.contact.ownerId=a.id;
    if(reason==='paint')a.duel.painted=true;
    observe(s,1);
    assert.equal(a.duel.guard,0,reason);
    assert.equal(a.shield,0,reason);
    assert.equal(a.duel.brain.ward.active,false,reason);
  }
});

test('visible foam wind-up is local and a raised panel cannot grant a tag turn in parallel',()=>{
  const {s,officer:a}=scene();
  Object.assign(s.player,{x:a.x,z:a.z+1.45});
  s.duel.player.action={kind:'pad',phase:'wind'};
  observe(s,10);
  assert.equal(a.duel.brain.mode,'cover');
  s.duel.player.action=null;
  for(let i=0;i<21;i++){
    thinkArcade(s,tick,assert.fail);
    stepWard(s,tick);
  }
  assert.equal(a.duel.guard,1);
});

for(const kind of ['chalk','nova','flare']){
  test(kind+' meets a visibly raised panel in the actual Free Protest action loop',()=>{
    const {s,officer:a}=scene();
    const d=s.duel;
    const stock=d.player.ammo[kind];
    for(const cmd of [{type:'select',kind},{type:'down'},{type:'up'}])commandArcade(s,cmd);
    for(let i=0; i<96 && !d.last; i++){
      s.elapsed += tick;
      prepareArcade(s,{x:0,y:0},tick);
      finishArcade(s,tick);
    }
    assert.equal(d.last?.target,a.id);
    assert.equal(d.last?.result,'blocked');
    assert.equal(d.last.material,'shield');
    assert.ok(a.shield>.2 && a.duel.guard===a.shield);
    assert.ok(a.duel.reaction>0 && a.stamina<100);
    assert.equal(a.duel.health,100);
    assert.equal(d.player.ammo[kind],stock-1);
    assert.equal(d.sounds.filter(e=>e.id===d.last.id).length,1);
  });
}

test('a continuous display has both visible blocks and open recovery beats, without double contacts',()=>{
  const {s,officer:a}=scene(),d=s.duel;
  a.resolve=90;
  let braces=0, reactions=0;
  const marks=[];
  for(const cmd of [{type:'select',kind:'nova'},{type:'down'},{type:'up'}])commandArcade(s,cmd);
  for(let i=0;i<285;i++){
    const {novaBrace,panelHit}=a.duel;
    s.elapsed+=tick;
    prepareArcade(s,{x:0,y:0},tick);
    finishArcade(s,tick);
    if(a.duel.novaBrace>novaBrace) braces++;
    if(a.duel.panelHit>panelHit) reactions++;
    for(const effect of d.sounds){
      if(effect.author!==-1 || effect.kind!=='nova')continue;
      marks.push({effect,level:a.shield,phase:a.duel.brain.ward.phase});
    }
    d.sounds.length=0;
  }
  assert.equal(marks.length,20);
  assert.equal(new Set(marks.map(m=>m.effect.id)).size,marks.length);
  assert.ok(marks.some(m=>m.effect.result==='blocked' && m.level>.2));
  assert.ok(marks.some(m=>m.effect.result==='hit' && !m.level && m.phase==='recover'));
  assert.equal(braces,1);
  assert.equal(reactions,1);
  assert.equal(a.duel.novaBrace,0);
  assert.equal(a.resolve,78);
  assert.equal(d.score,0);
  assert.equal(a.duel.health,100);
  assert.equal(a.duel.armor,20);
});
