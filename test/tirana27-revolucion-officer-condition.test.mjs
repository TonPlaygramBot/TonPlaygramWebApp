import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {commandArcade,finishArcade,prepareArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {pressureOfficer,recoverOfficer,flareRetreat,novaBraceTime} from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import {groupContact} from '../webapp/src/games/tiranastreets-november/revolucion/crowdChorus.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {statusLabel} from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle={x:0,y:0};
function gathering(){
  const s=begin(0,false,preset('free'));
  const a=s.duel.actors.find(a=>a.unit==='fnsh');
  a.resolve=90;
  s.duel.engaged=true;
  return {s,a,v:a.duel};
}

for(const kind of ['chalk','ink','nova','flare','pad','bloom']){
  test('Free Protest · '+kind+' wears down resolve only on accepted contact',()=>{
    const {s,a,v}=gathering();
    const action={kind,author:-1};
    assert.equal(pressureOfficer(s,a,action,true),false);
    assert.equal(a.resolve,kind==='nova'?78:90);
    assert.equal(pressureOfficer(s,a,action,false),kind==='flare');
    assert.ok(a.resolve<90 && a.resolve>29);
    if(kind!=='flare'){
      a.resolve=30;
      assert.equal(pressureOfficer(s,a,action,false),true);
    }
    assert.equal(v.guard,0);
    assert.equal(a.shield,0);
    assert.equal(statusLabel(s,{target:a.id}),'Tërheqje');
    const duration=kind==='flare'?flareRetreat:3.2;
    assert.equal(v.withdraw,duration);
    assert.equal(v.flareCue,kind==='flare'?duration:0);
    const held=a.resolve;
    assert.equal(pressureOfficer(s,a,action,false),false);
    assert.equal(a.resolve,held);
    recoverOfficer(a,duration);
    assert.equal(v.withdraw,0);
    assert.equal(v.flareCue,0);
    assert.ok(a.resolve>=66);
    assert.equal(pressureOfficer(s,a,action,false),false);
    assert.equal(a.resolve,66);
  });
}

test('one cost per shared turn and one per personal volley, independent of actor count',()=>{
  const {s,a}=gathering();
  for(let i=0;i<12;i++) pressureOfficer(s,a,{author:-1,kind:'nova',volley:{id:8}},false);
  assert.equal(a.resolve,63);
  for(let i=0;i<18;i++) pressureOfficer(s,a,{author:i%3,group:true,round:8,kind:'nova'},false);
  assert.equal(a.resolve,63-24*.45);
  const before=a.resolve;
  pressureOfficer(s,a,{author:0,group:true,round:7,kind:'nova'},false);
  assert.equal(a.resolve,before);
  pressureOfficer(s,a,{author:1,group:true,round:9,kind:'nova'},false);
  assert.ok(a.resolve<before);
});

test('a blocked Nova uses half the base resolve cost once for the player and once for the whole chorus',()=>{
  const {s,a,v}=gathering();
  const personal={author:-1,kind:'nova',volley:{id:8}};
  const shared={author:1,kind:'nova',group:true,round:8};
  const shield={material:'shield',dx:0,dz:-1};
  const {health,armor,morale}=v;
  v.guard=a.shield=1;
  assert.equal(pressureOfficer(s,a,personal,true),false);
  assert.equal(v.novaBrace,novaBraceTime);
  assert.equal(v.stamina,93);
  assert.equal(statusLabel(s,{...shield,target:a.id}),'Mburojë · Qëndresa 78%');
  groupContact(s,shared,shield,a);
  assert.equal(pressureOfficer(s,a,shared,true),false);
  const remaining=78-24*.45*.5;
  assert.equal(a.resolve,remaining);
  assert.equal(v.stamina,89);
  v.novaBrace=.1;
  v.panelHit=0;
  for(const round of [8,7]) {
    groupContact(s,{...shared,round},shield,a);
    pressureOfficer(s,a,{...shared,round},true);
    pressureOfficer(s,a,personal,false);
  }
  assert.equal(v.novaBrace,.1);
  assert.equal(v.panelHit,0);
  assert.equal(a.resolve,remaining);
  assert.equal(v.stamina,89);
  assert.deepEqual([v.health,v.armor,v.morale],[health,armor,morale]);
  assert.ok(walkOut(s));
  assert.equal(v.novaBrace,0);
  assert.equal(a.resolve,remaining);
});

test('exhaustion on a Nova block triggers a single retreat with protected recovery',()=>{
  const {s,a,v}=gathering();
  a.resolve=55;
  v.guard=a.shield=1;
  const block=id=>pressureOfficer(s,a,{author:-1,kind:'nova',volley:{id}},true);
  assert.equal(block(1),true);
  assert.equal(a.resolve,43);
  assert.equal(v.withdraw,3.2);
  assert.equal(v.novaBrace,0);
  assert.equal(v.guard,0);
  assert.equal(a.shield,0);
  recoverOfficer(a,1);
  assert.equal(block(2),false);
  assert.equal(v.withdraw,2.2);
  recoverOfficer(a,v.withdraw);
  assert.equal(block(3),false);
  assert.equal(a.resolve,66);
  assert.equal(v.withdraw,0);
  recoverOfficer(a,v.rejoin);
  assert.equal(block(3),false);
  assert.equal(a.resolve,66);
  assert.equal(block(4),false);
  assert.equal(a.resolve,54);
});

test('a withdrawal uses normal movement and finishes once on the simulation clock',()=>{
  const {s,a,v}=gathering();
  a.resolve=34;
  v.guard=a.shield=1;
  assert.equal(pressureOfficer(s,a,{author:-1,kind:'chalk'},false),true);
  const start=a.z;
  for(let i=0;i<100;i++){
    step(s,idle,tick);
    assert.equal(v.guard,0);
    assert.equal(v.action,null);
    assert.ok(a.z>=-70);
  }
  assert.ok(a.z<start-.3);
  assert.ok(v.withdraw>0 && v.withdraw<2);
  for(let i=0;i<99;i++)step(s,idle,tick);
  assert.equal(v.withdraw,0);
  assert.ok(v.rejoin>0 && a.resolve>55);
  assert.equal(gathering().v.withdraw,0);
});

for (const guarded of [true,false]){
  test(guarded?'a raised panel intercepts a pebble':'a pebble can prompt a tired actor to retreat and return without paint',()=>{
    const {s,a,v}=gathering();
    for (const b of s.duel.actors) b.visible=b===a;
    s.trucks.length=0;
    Object.assign(a,{x:0,z:-6,yaw:Math.PI,stamina:100,resolve:30});
    Object.assign(s.session.camera,{yaw:0,pitch:0});
    if(!guarded)v.panelRest=3;
    for(const event of [{type:'select',kind:'ink'},{type:'down'},{type:'up'}])commandArcade(s,event);
    for(let i=0;i<100 && !s.duel.last;i++){
      s.elapsed+=tick;
      prepareArcade(s,idle,tick);
      finishArcade(s,tick);
    }
    assert.equal(s.duel.last?.target,a.id);
    assert.equal(s.duel.last?.result,guarded?'blocked':'hit');
    assert.equal(v.painted,false);
    assert.equal(s.duel.last.paint,undefined);
    assert.equal(!!v.withdraw,!guarded);
    recoverOfficer(a,4);
    assert.equal(v.painted,false);
    assert.equal(v.withdraw,0);
  });
}

test('legacy actors, absent targets and bystanders keep their original scale',()=>{
  const {s,a}=gathering();
  const action={author:-1,kind:'nova'};
  assert.equal(pressureOfficer({session:null},a,action,false),false);
  assert.equal(pressureOfficer(s,null,action,false),false);
  const marcher=s.duel.actors.find(b=>b.faction==='marcher');
  const saved=structuredClone(marcher);
  assert.equal(pressureOfficer(s,marcher,action,false),false);
  assert.deepEqual(marcher,saved);
  assert.equal(a.resolve,90);
});

test('a live gathering replays shield contacts, withdrawal and mist at 30/60/120 Hz',()=>{
  function replay(hz) {
    const s=begin(0,false,{...preset('free'),count:30});
    const simulate=fixedClock();
    let i=0;
    const phases=new Set(), withdrawals=[],blocks=[];
    for(let frame=0;frame<40*hz;frame++)simulate(1/hz,dt=>{
      // Six full displays spaced past the longer Nova recovery.
      if(i%300===0 && i<1800){
        if(!i)commandArcade(s,{type:'select',kind:'nova'});
        commandArcade(s,{type:'down'});commandArcade(s,{type:'up'});
      }
      i++;
      step(s,idle,dt);
      phases.add(s.duel.light.phase);
      for(const event of s.duel.sounds)if(event.result==='blocked')blocks.push([i,event.id]);
      for(const actor of s.duel.actors)if(actor.duel.withdraw>0)withdrawals.push([i,actor.id]);
      s.events.length=s.duel.sounds.length=0;
    });
    return {withdrawals,blocks,phases:[...phases],detained:s.contact.detained};
  }
  const baseline=replay(60);
  assert.ok(baseline.withdrawals.length>0 && baseline.blocks.length>0);
  assert.ok(baseline.phases.includes('signal') && baseline.phases.includes('cloud'));
  for(const hz of [30,120])assert.deepEqual(replay(hz),baseline);
});

test('an autonomous detention follows the same close encounter at 30/60/120 Hz',()=>{
  function replay(hz) {
    // A volley now clears a path through the march. Start with a real
    // overlapping pair away from that path to exercise the contact clock.
    const s=begin(0,false,{...preset('free'),count:30,tension:78});
    const officer=s.duel.actors.find(a=>a.unit==='fnsh');
    const marcher=s.duel.actors.find(a=>a.faction==='marcher' && !a.helper);
    Object.assign(officer,{x:2,z:-23,yaw:Math.PI});
    Object.assign(marcher,{x:2,z:-22.22,yaw:0});
    const simulate=fixedClock(), phases=[];
    for(let frame=0;frame<hz*4;frame++)simulate(1/hz,dt=>{
      step(s,idle,dt);
      const c=s.contact;
      if(c.attendingId<0) return;
      assert.equal(c.attendingId,officer.id);
      assert.equal(c.marcherId,marcher.id);
      if(phases.at(-1)?.[0]!==c.marcherPhase) phases.push([c.marcherPhase,s.elapsed]);
    });
    assert.deepEqual(phases.map(([name])=>name),['warn','reach','hold']);
    assert.equal(s.contact.detained,1);
    assert.ok(marcher.held && !officer.paired && !marcher.paired);
    return phases;
  }
  const fixed=replay(60);
  for(const hz of [30,120])assert.deepEqual(replay(hz),fixed);
});
