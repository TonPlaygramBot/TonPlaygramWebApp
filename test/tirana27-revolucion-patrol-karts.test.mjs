import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { stepSupportKart, keepBySupportKarts, supportMuzzle } from '../webapp/src/games/tiranastreets-november/revolucion/supportKart.mjs';
import { stepLight, sampleLight, kartMistPitch, arrivalDuration } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import { leaveGathering } from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';

// A clear lane in a real Free Protest district. Retain one row officer,
// Turi and the live pose, health, recovery, light and collision objects.
function game(x=4.29) {
  const s=begin(0,false,preset('free'));
  const actors=s.duel.actors;
  for (const a of actors) a.hidden=true;
  for (const p of s.session.field.press.crew) p.hidden=true;
  const officer=actors.find(a=>a.unit==='fnsh');
  Object.assign(officer,{x:0,z:-12,hidden:false});
  Object.assign(s.player,{x,z:-6});
  stepSupportKart(s,tick);
  return s;
}
function run(s,ticks) {
  for (let i=0;i<ticks;i++) {
    stepLight(s,{},tick);
    stepSupportKart(s,tick);
  }
}
function attack(s,pose=s.duel.player) {
  pose.action={id:1,kind:'chalk',phase:'active',spent:true};
  run(s,1);
  pose.action=null;
}
const wall={minX:-7,maxX:7,minY:0,maxY:4,minZ:-11.02,maxZ:-11,material:'wall'};

test('a real throw in the opening crowd reaches each passenger from the appropriate side',()=>{
  for (const x of [-4.5,4.29]) {
    const s=begin(0,false,preset('free'));
    Object.assign(s.player,{x,z:-6});
    s.nextEffect=Infinity;
    for (const command of [{type:'select',kind:'chalk'},{type:'down'},{type:'up'}]) commandArcade(s,command);
    let warned=false, released=false;
    for (let i=0;i<180;i++) {
      step(s,{x:0,y:0},tick);
      const k=s.session.field.supportKarts[x<0 ? 0 : 1];
      if (k.phase==='aim' && k.targetId===-1 && k.aim>.5) warned=true;
      if (k.phase==='flight' && k.targetId===-1) {
        assert.ok(warned);
        assert.equal(k.speed,0);
        released=true;
      }
    }
    assert.ok(released);
    if (x<0) {
      assert.equal(s.duel.light.phase,'cloud');
      assert.equal(s.duel.light.source,'kart');
    } else {
      assert.equal(s.duel.player.health,92);
      assert.equal(s.tour.care.source,'rubber');
    }
  }
});

test('a second confirmed attack cannot restart the same passenger during cooldown',()=>{
  const s=game(), [gas,rubber]=s.session.field.supportKarts;
  gas.cooldown=12;
  attack(s);
  run(s,39);
  s.player.x+=1;
  run(s,55);
  assert.equal(s.duel.player.health,100);
  attack(s);
  assert.equal(rubber.phase,'cooldown');
  run(s,320);
  attack(s);
  assert.equal(rubber.phase,'aim');
});

test('only the attacking marcher receives the body pose and strain, with no player score or damage',()=>{
  const s=game(-2);
  const a=s.duel.actors.find(a=>a.faction==='marcher' && !a.helper);
  Object.assign(a,{x:4.29,z:-6,hidden:false});
  attack(s,a.duel);
  assert.equal(s.session.field.supportKarts[1].targetId,a.id);
  run(s,90);
  assert.equal(a.duel.health,92);
  assert.equal(a.duel.reaction,a.duel.contactSpan);
  assert.ok(a.duel.reaction>0 && a.duel.stun>0);
  assert.equal(a.condition.source,'rubber');
  assert.equal(s.duel.player.health,100);
  assert.equal(s.duel.score,0);
  assert.equal(s.tour.care.remaining,0);
});

test('the two passengers stay behind the line, keep a solid footprint, and suspend during fallback',()=>{
  const s=game(),field=s.session.field;
  const [gas,rubber]=field.supportKarts;
  assert.equal(gas.kind,'gas');
  assert.equal(rubber.kind,'rubber');
  assert.ok(field.kart && gas.z< -14 && rubber.z< -14);
  const p={x:gas.x-.33,z:gas.z,vz:2};
  keepBySupportKarts(p,field);
  assert.ok(Math.abs(p.x-gas.x+.33)>=1.319);
  const officer=s.duel.actors.find(a=>!a.hidden);
  officer.z-=4;
  const z=gas.z;
  run(s,15);
  assert.ok(gas.z<z && gas.z>z-1 && rubber.z===gas.z);
  run(s,160);
  assert.ok(gas.z<officer.z-2);
  attack(s);
  assert.equal(rubber.phase,'aim');
  s.session.crowd.line.time=6;
  run(s,60);
  assert.ok(!rubber.round.active && !rubber.aim && !gas.aim);
  assert.equal(s.duel.player.health,100);
  assert.equal(s.duel.light.phase,'idle');
});

test('a visible committed attack is required, with range, cover, retreat and observer exclusions',()=>{
  for (const change of [
    s=>s.player.z=-38, s=>s.player.z=-13, s=>{s.player.x=-.51;s.player.z=2.98;},
    s=>s.session.camera.kind='spectator', s=>s.session.camera.kind='overview',
    s=>s.session.director.event='disperse', s=>s.session.crowd.line.time=3,
    s=>s.duel.walls.push(wall), s=>s.contact.risk=1, s=>s.session.dash=.2
  ]) {
    const s=game();
    change(s);
    attack(s);
    assert.ok(s.session.field.supportKarts.every(k=>k.phase==='idle'),String(change));
  }
  const s=game();
  s.session.action=true;
  s.duel.player.selected='ink';
  s.duel.player.action={kind:'ink',phase:'wind',spent:false};
  run(s,100);
  assert.ok(s.session.field.supportKarts.every(k=>k.phase==='idle'));
});

test('the rubber warning precedes a swept hit with exactly one armour-first debit and a recovery pose',()=>{
  for (const armor of [0,3,15]) {
    const s=game(), k=s.session.field.supportKarts[1];
    s.armor=armor;
    attack(s);
    assert.match(s.notice,/Plumb gome/);
    run(s,36);
    assert.ok(k.aim>.9 && !k.round.active);
    run(s,2);
    const from=supportMuzzle(k,{});
    assert.ok(k.round.active && k.recoil>0);
    assert.deepEqual([k.round.x,k.round.y,k.round.z],[from.x,from.y,from.z]);
    assert.equal(s.duel.player.health,100);
    run(s,35);
    const health=100-Math.max(0,8-armor);
    assert.equal(s.armor,Math.max(0,armor-8));
    assert.equal(s.duel.player.health,health);
    assert.ok(s.duel.player.reaction>0 && s.feedback.contact>0);
    assert.equal(s.tour.care.kind,health<100 ? 'strain' : '');
    assert.equal(s.events.filter(e=>e==='hit').length,1);
    assert.ok(!k.round.active && k.cooldown>4);
    run(s,90);
    assert.equal(s.duel.player.health,health);
    assert.equal(s.events.filter(e=>e==='hit').length,1);
  }
});

test('sidestepping, guard, a new obstacle and intervening people can defeat the shot',()=>{
  for (const change of [
    s=>s.player.x+=1, s=>s.session.guard=true, s=>s.duel.walls.push(wall),
    s=>Object.assign(s.duel.actors.find(a=>!a.hidden),{x:4.29,z:-10}),
    s=>Object.assign(s.session.field.press.crew[0],{x:4.29,z:-10,hidden:false})
  ]) {
    const s=game(), k=s.session.field.supportKarts[1];
    attack(s);
    run(s,38);
    assert.ok(k.round.active);
    const locked=k.targetX;
    change(s);
    run(s,40);
    assert.equal(k.targetX,locked);
    assert.equal(k.round.active,false);
    assert.equal(s.duel.player.health,100);
    assert.equal(s.tour.care.remaining,0);
    assert.equal(s.feedback.blocked,s.session.guard);
  }
});

test('the launcher shares the live mist arc, catch, return and original event source',()=>{
  const s=game(-5.31), [k]=s.session.field.supportKarts;
  attack(s);
  assert.match(s.notice,/Gaz/);
  run(s,46);
  const l=s.duel.light;
  assert.equal(l.phase,'arrive');
  assert.equal(l.source,'kart');
  const from=supportMuzzle(k,{});
  assert.deepEqual([l.x,l.y,l.z],[from.x,from.y,from.z]);
  const to={};
  sampleLight(l,arrivalDuration*.0001,to);
  const tangent=Math.atan2(to.y-from.y,Math.hypot(to.x-from.x,to.z-from.z));
  assert.ok(Math.abs(tangent-kartMistPitch(Math.hypot(l.toX-from.x,l.toZ-from.z)))<.001);
  // Move out of the physical flight path, remaining in the mist.
  s.player.x+=.8;
  run(s,101);
  assert.equal(s.duel.player.health,100);
  assert.equal(l.phase,'cloud');
  assert.ok(s.stamina<100);
  s.starMist.glove.taken=true;
  stepLight(s,{use:true},tick);
  assert.equal(l.phase,'held');
  stepLight(s,{use:true},tick);
  assert.equal(l.phase,'return');
  run(s,52);
  assert.equal(l.phase,'idle');
  assert.equal(l.source,'drone');
});

test('the gas warning checks the whole landing area for a separate contact before and during aim',()=>{
  for (const reserved of [false,true]) {
    const s=game(-5.31), [gas]=s.session.field.supportKarts;
    const a=s.duel.actors.find(a=>!a.hidden);
    const p=s.duel.actors.find(a=>a.faction==='marcher' && !a.helper);
    if (reserved) {
      attack(s);
      run(s,39);
      assert.equal(gas.phase,'aim');
    }
    Object.assign(a,{x:-3.15,z:-6.5,touching:true});
    Object.assign(p,{x:-4,z:-6,hidden:false,touching:true});
    if (reserved) {
      a.paired=p.paired=true;
      s.contact.attendingId=a.id;
      s.contact.marcherId=p.id;
    } else {
      a.contactId=p.id;
      attack(s);
      assert.equal(gas.phase,'idle');
    }
    run(s,52);
    assert.equal(gas.targetId,null);
    assert.equal(s.duel.light.phase,'idle');
  }
});

test('a new wall stops a capsule in flight and a previous active light is never replaced',()=>{
  const s=game(-5.31), l=s.duel.light;
  attack(s);
  run(s,52);
  s.duel.walls.push(wall);
  run(s,70);
  assert.equal(l.phase,'idle');
  assert.equal(s.stamina,100);
  const t=game(-5.31);
  Object.assign(t.duel.light,{phase:'cloud',x:1,z:-25});
  attack(t);
  run(t,55);
  assert.equal(t.duel.light.phase,'cloud');
  assert.equal(t.duel.light.x,1);
  assert.equal(t.session.field.supportKarts[0].phase,'idle');
});

test('retreat cancels an airborne response before a hit or a new cloud',()=>{
  for (const x of [-5.31,4.29]) {
    const s=game(x);
    attack(s);
    run(s,50);
    assert.ok(s.session.field.supportKarts.some(k=>k.phase==='flight'));
    s.session.crowd.line.time=5;
    run(s,110);
    assert.equal(s.duel.light.phase,'idle');
    assert.equal(s.duel.player.health,100);
    assert.ok(s.session.field.supportKarts.every(k=>!k.round.active));
  }
});

test('a visible marcher can draw a separate warning, with stable timing and no persistent shot on exit',()=>{
  let expected;
  for (const hz of [30,60,120]) {
    const s=game(), clock=fixedClock();
    const a=s.duel.actors.find(a=>a.faction==='marcher' && !a.helper);
    Object.assign(a,{x:-5.31,z:-6,hidden:false});
    a.duel.action=s.duel.player.action={id:8,kind:'chalk',phase:'active',spent:true};
    for(let i=0;i<hz;i++) clock(1/hz,()=>run(s,1));
    const pair=s.session.field.supportKarts;
    assert.equal(pair[0].targetId,a.id);
    assert.equal(pair[1].targetId,-1);
    assert.equal(s.duel.light.source,'kart');
    if (expected) assert.deepEqual(pair,expected);
    expected=structuredClone(pair);
    for(const dt of [0,-1,NaN,Infinity]) stepSupportKart(s,dt);
    s.paused=true;
    stepSupportKart(s,tick);
    assert.deepEqual(pair,expected);
    leaveGathering(s);
    assert.ok(pair.every(k=>k.phase==='idle' && !k.round.active && !k.aim));
  }
});

test('physical rounds collapse the struck character once and reserve only that patient for aid',()=>{
  for (const player of [true,false]) for (const kind of ['rubber','canister']) {
    const x=kind==='rubber' ? 4.29 : -5.31;
    const s=game(player ? x : 0), f=s.session.field;
    const target=player ? f.player : s.duel.actors.find(a=>a.faction==='marcher' && !a.helper);
    if (!player) Object.assign(target,{x,z:-6,hidden:false});
    const pose=player ? s.duel.player : target.duel;
    attack(s,pose);
    run(s,163);
    const id=player ? -1 : target.id;
    assert.equal(target.incident,kind);
    assert.equal(target.rescue,'down');
    assert.ok(pose.fall>0 && target.injury>0);
    assert.deepEqual(f.patients,[id]);
    const health=kind==='rubber' ? 92 : 90;
    assert.equal(pose.health,health);
    if (kind==='canister') {
      const l=s.duel.light;
      assert.equal(l.phase,'cloud');
      assert.ok(l.drop && l.drop.z<l.toZ && l.drop.y>l.y);
      assert.equal(l.z,l.drop.z);
      assert.equal(l.x,l.drop.x);
    }
    run(s,90);
    assert.deepEqual(f.patients,[id]);
    assert.equal(pose.health,health);
    if (!player) assert.equal(s.duel.player.health,100);
    leaveGathering(s);
    assert.equal(f.patients.length,0);
    assert.ok(!target.rescue);
  }
});

test('a player crossing an airborne round takes the first contact instead of its original target',()=>{
  for (const x of [-5.31,4.29]) {
    const s=game(0);
    const a=s.duel.actors.find(p=>p.faction==='marcher' && !p.helper);
    Object.assign(a,{x,z:-6,hidden:false});
    attack(s,a.duel);
    run(s,48);
    Object.assign(s.player,{x,z:-7.4});
    run(s,130);
    assert.ok(s.duel.player.health<100);
    assert.deepEqual(s.session.field.patients,[-1]);
    assert.equal(a.duel.health,100);
  }
});

test('a capsule respects armor, a guarded body, active care, catch and pause',()=>{
  for (const state of ['armor','guard','immune','rescue','catch']) {
    const s=game(-5.31), f=s.session.field, l=s.duel.light;
    attack(s);
    run(s,48);
    assert.equal(l.phase,'arrive');
    const snapshot=structuredClone(l);
    s.paused=true;
    run(s,120);
    assert.deepEqual(l,snapshot);
    s.paused=false;
    if (state==='armor') s.armor=11;
    if (state==='guard') s.session.guard=true;
    if (state==='immune') f.player.immune=2;
    if (state==='rescue') f.player.rescue='waiting';
    if (state==='catch') {
      s.starMist.glove.taken=true;
      run(s,81);
      stepLight(s,{use:true},tick);
      assert.equal(l.phase,'held');
    }
    run(s,120);
    if (state==='armor') assert.equal(s.armor,1);
    if (state==='guard') assert.ok(s.feedback.blocked);
    assert.equal(s.duel.player.health,100);
    assert.deepEqual(f.patients,[]);
  }
});

test('a moving ambulance slides walkers along its side but never displaces the loaded patient',()=>{
  const s=game(), f=s.session.field;
  for (const direction of [-1,1]) {
    const a=Object.assign(f.ambulance,{direction,z:-4,x:0,age:1,phase:'arrive',patient:-1});
    const walker={x:1,z:a.z,vx:-2,vz:1};
    keepBySupportKarts(walker,f);
    assert.ok(walker.x>=1.34 && !walker.vx && walker.vz===1);
    f.player.rescue='loading';
    Object.assign(s.player,{x:0,z:a.z});
    keepBySupportKarts(s.player,f);
    assert.equal(s.player.x,0);
    f.player.rescue='';
    a.phase='idle';
    keepBySupportKarts(s.player,f);
    assert.equal(s.player.x,0);
  }
});

test('Career ATV crews respond independently to two committed attacks, leaving a peaceful player alone',()=>{
  const s=begin(0,false,{...preset('free'),career:true,count:30});
  const people=s.duel.actors;
  for (const person of [...people,...s.session.field.press.crew]) person.hidden=true;
  Object.assign(people.find(a=>a.unit==='fnsh'),{x:0,z:-12,hidden:false});
  const [left,right]=people.filter(a=>a.faction==='marcher'&&!a.helper);
  Object.assign(s.player,{x:0,z:-4});
  Object.assign(left,{hidden:false,x:-4.5,z:-6});
  Object.assign(right,{hidden:false,x:4.29,z:-6});
  left.duel.action={kind:'chalk',phase:'active',spent:false};
  right.duel.action={kind:'pad',phase:'active',variant:'feint',spent:true};
  run(s,10);
  const [gas,rubber]=s.session.field.supportKarts;
  assert.equal(gas.phase,'idle');
  assert.equal(rubber.phase,'idle');
  left.duel.action.spent=true;
  right.duel.action.variant='jab';
  run(s,1);
  assert.equal(gas.targetId,left.id);
  assert.equal(rubber.targetId,right.id);
  left.duel.action=right.duel.action=null;
  run(s,47);
  assert.equal(s.duel.light.source,'kart');
  assert.equal(s.duel.light.phase,'arrive');
  assert.equal(rubber.round.active,true);
  assert.ok(s.duel.light.fromY>1.7 && supportMuzzle(rubber,{}).y>1.7);
  run(s,120);
  assert.equal(left.incident,'canister');
  assert.equal(right.incident,'rubber');
  assert.equal(s.duel.player.health,100);
  assert.equal(s.duel.score,0);
});
