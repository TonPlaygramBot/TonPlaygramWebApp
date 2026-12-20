import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {commandArcade,finishArcade,prepareArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {assist,conditionStride,createCondition,noteCollision,noteIncident,stepRecovery,tickCondition} from '../webapp/src/games/tiranastreets-november/revolucion/recovery.mjs';
import {stepRegroup} from '../webapp/src/games/tiranastreets-november/revolucion/regroup.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {statusLabel} from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

// Isolate two members of the real roster. Inject a short travelling segment
// so the actual sweep, group/volley latches and armour solver decide the hit.
function scene(faction) {
  const s=begin(0,false,{...preset('free'),count:30});
  const d=s.duel;
  const a=d.actors.find(r=>r.faction===faction && !r.helper);
  const other=d.actors.find(r=>r.faction!==faction && !r.helper);
  const author=faction==='police' ? -1 : other.id;
  for (const actor of d.actors) actor.visible=actor===a || actor===other;
  Object.assign(other,{x:5,z:-12});
  Object.assign(a,{x:0,z:-5,yaw:Math.PI,resolve:100,stamina:100,balance:100});
  Object.assign(a.duel,{panelRest:20,armor:0});
  d.engaged=true;
  s.trucks.length=0;
  const shot=(kind,options={})=>{
    const action={kind,author,id:++d.serial,targets:[],charge:0,...options};
    d.shots.push({x:a.x,y:1,z:a.z+.64,vx:0,vy:0,vz:-30,gravity:0,age:0,life:1,kind,action});
    s.elapsed+=tick;
    finishArcade(s,tick);
    return d.sounds.find(e=>e.id===action.id);
  };
  return {s,d,a,v:a.duel,c:a.condition,other,shot};
}

for (const faction of ['marcher','police']) {
  test(faction+' · one stone debit after armour, a distinct hit worsens pace and treatment clears it',()=>{
    const {s,a,v,c,shot}=scene(faction);
    v.armor=12;
    assert.equal(shot('chalk').points,0);
    assert.equal(c.load,0);
    assert.equal(v.health,100);
    const hit=shot('ink');
    assert.equal(hit.target,a.id);
    assert.equal(hit.points,12);
    assert.equal(v.health,88);
    assert.equal(c.source,'stone');
    assert.equal(c.kind,'strain');
    const stride=conditionStride(c),deadline=c.remaining;
    noteCollision(c);
    assert.ok(conditionStride(c)<stride);
    assert.equal(c.remaining,deadline);
    assist(s,a,false);
    assert.equal(c.load,0);
    assert.equal(c.source,'');
    assert.equal(conditionStride(c),1);
    noteCollision(c);
    assert.equal(c.load,0);
  });

  test(faction+' · one load per Nova volley, a second volley can cost health and starts finite regrouping',()=>{
    const {s,a,v,c,shot}=scene(faction);
    const volley={targets:[],volley:{id:1,scored:false}};
    const hit=shot('nova',volley);
    assert.equal(hit.target,a.id);
    assert.equal(c.source,'nova');
    assert.equal(c.kind,'dazed');
    if (a.faction==='police') assert.match(statusLabel(s,hit),/Trullosje/);
    const before=structuredClone(c);
    if (faction==='police') {
      assert.equal(v.balance,77);
      assert.equal(v.stun,.24);
    }
    for(let i=1;i<24;i++)shot('nova',volley);
    assert.deepEqual(c,before);
    assert.equal(v.health,100);
    tickCondition(c,a,1);
    const later=shot('nova',{volley:{id:45,scored:false}});
    assert.equal(later.points,faction==='police' ? 7 : 4);
    assert.equal(later.points,100-v.health);
    assert.ok(c.load>before.load && c.load<=1);
    assert.equal(c.remaining,before.remaining-1);
    const regroup=()=>stepRegroup({agents:[a],tick:1},{blockers:s},tick,()=>{},()=>true);
    regroup();
    assert.ok(a.relocating);
    for(let i=0;i<440;i++){
      tickCondition(c,a,tick);
      v.stun=Math.max(0,v.stun-tick);
      regroup();
    }
    assert.equal(c.load,0);
    assert.equal(a.relocating,false);
    assert.ok(a.regroupRest>0);
  });

  test(faction+' · overlapping ground effects are one exposure and cover is respected',()=>{
    const {s,a,d,c}=scene(faction);
    const zone={id:1,kind:'flare',author:-1,x:-1,y:.015,z:a.z,age:0,life:5.5,radius:1.8};
    d.zones.push(zone,{...zone,id:2});
    d.walls.push({minX:-.55,maxX:-.45,minZ:-6,maxZ:-4,minY:0,maxY:2,material:'glass'});
    finishArcade(s,tick);
    assert.equal(c.load,0);
    d.walls.length=0;
    finishArcade(s,tick);
    assert.equal(c.kind,'heat');
    assert.equal(c.source,'flare');
    const once=structuredClone(c);
    for(let i=0;i<30;i++) finishArcade(s,tick);
    assert.deepEqual(c,once);
    tickCondition(c,a,once.remaining);
    assert.equal(c.load,0);
    assert.equal(conditionStride(c),1);
  });
}

test('player and field clocks agree at 30, 60 and 120 Hz. No damage from cosmetic contacts or pause',()=>{
  const run=hz=>{
    const {s}=scene('marcher'),c=s.tour.care;
    const hit={result:'hit',material:'body',target:-1,kind:'flare',points:0};
    for(const omit of [{result:'blocked'},{material:'shield'},{kind:'bloom'},{variant:'mist'}])
      noteIncident(s,{...hit,...omit});
    assert.deepEqual(c,createCondition());
    noteIncident(s,hit);
    assert.equal(c.kind,'heat');
    const clock=fixedClock();
    for(let i=0;i<hz;i++)clock(1/hz,dt=>stepRecovery(s,dt));
    s.paused=true;
    const copy=structuredClone(c);
    stepRecovery(s,1);
    noteIncident(s,hit);
    assert.deepEqual(c,copy);
    s.paused=false;
    commandArcade(s,{type:'select',kind:'chalk'});
    commandArcade(s,{type:'down'});
    prepareArcade(s,{x:0,y:0},tick);
    assert.ok(s.duel.player.action.recovery>.14);
    return copy;
  };
  assert.deepEqual(run(30),run(60));
  assert.deepEqual(run(120),run(60));
});

test('the chorus shares a single reduced reaction and cannot farm health, armour or score',()=>{
  const {d,v,c,other,shot}=scene('police');
  v.armor=20;
  const chorus={author:other.id,group:true,round:45};
  shot('nova',chorus);
  const once=structuredClone(c);
  assert.ok(once.load>0 && once.load<.48);
  for(let i=0;i<12;i++) shot('nova',chorus);
  assert.deepEqual(c,once);
  assert.deepEqual([v.health,v.armor,d.score],[100,20,0]);
});

test('overlapping light effects consume armour first and never knock out a weakened actor',()=>{
  const {s,a,c,v,shot}=scene('marcher');
  v.health=3;
  v.armor=3;
  shot('nova');
  const next=shot('flare');
  assert.equal(next.points,2);
  assert.equal(v.armor,0);
  assert.equal(v.health,1);
  assert.equal(c.source,'flare');
  assert.equal(c.load,1);
  const deadline=c.remaining;
  assert.equal(shot('flare').points,0);
  assert.equal(v.health,1);
  assert.equal(c.remaining,deadline);
  assert.equal(s.outcome,'');
  tickCondition(c,a,deadline);
  assert.equal(c.load,0);
});
