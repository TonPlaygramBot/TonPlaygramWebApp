import test from 'node:test';
import assert from 'node:assert/strict';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {careerKits,finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {stepSupportKart,quadCentre} from '../webapp/src/games/tiranastreets-november/revolucion/supportKart.mjs';
import {stepOfficerFire} from '../webapp/src/games/tiranastreets-november/revolucion/officerFire.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
const frame=s=>({blockers:s,focus:s.session.director.focus,trucks:s.trucks,hazards:s.hazards});
function setup(count=30) {
  const m=new CareerMarch(openCityEvents(0)[0],count);
  assert.ok(m.join(m.target(),0,0));
  const s=m.state;
  stepSupportKart(s,1/60);
  const [gas,other]=s.session.field.supportKarts;
  const ids=[...gas.riders,...other.riders];
  assert.equal(new Set(ids).size,4);
  for (const id of ids) assert.ok(s.duel.actors[id].mounted && s.duel.actors[id].hidden);
  // Isolate a side contact on the existing moving mesh away from the crowd.
  Object.assign(gas,{x:3,z:-63});
  return {m,s,gas,other};
}
function hit(s,k,kind,y,z) {
  const start={x:k.x-quadCentre-1.7,y,z:k.z+z};
  const end={...start,x:start.x+3};
  const c=sweep(s,start,end,.11,-1,true);
  assert.equal(c?.quad,0);
  s.duel.engaged=true;
  s.duel.shots.push({...start,vx:60,vy:0,vz:0,gravity:0,kind,age:0,life:1,resting:false,
    action:{kind,author:-1,id:++s.duel.serial,targets:[],time:s.elapsed}});
  for (let i=0;i<3;i++) finishArcade(s,1/60);
  return c;
}
test('pilot and passenger hit boxes hand the same IDs and contact to the field, once',()=>{
  for (const seat of [0,1]) {
    const {s,gas,other}=setup(60);
    const a=s.duel.actors[gas.riders[seat]], armor=a.duel.armor;
    const c=hit(s,gas,'chalk',1.39,seat?-.421:.119);
    assert.equal(c.rider,a.id);
    assert.ok(a.duel.armor<armor);
    assert.ok(gas.disabled && !gas.fire && !other.disabled);
    assert.ok(gas.riders.every(id=>!s.duel.actors[id].mounted));
    assert.equal(sweep(s,{x:2,y:1.35,z:-63},{x:3,y:1.35,z:-63},0,-1),null);
  }
});
test('a burning ATV stops, both seats transfer, a wreck and its original crew survive handoff and timetable changes',()=>{
  const {m,s,gas,other}=setup();
  const ids=s.duel.actors.map(a=>a.id);
  const c=hit(s,gas,'flare',.55,0);
  assert.equal(c.material,'metal');
  assert.ok(gas.fire && gas.disabled);
  for (const id of gas.riders) assert.ok(s.duel.actors[id].duel.flareCue>0);
  for(const t of s.trucks) t.energy=0;
  for(const a of s.duel.actors) if(!gas.riders.includes(a.id)) a.hidden=true;
  for (let i=0;i<100;i++) stepOfficerFire(s.session.crowd,frame(s),.1,()=>false);
  assert.ok(gas.charred && !gas.fire);
  m.leave();
  m.updateEvent(openCityEvents(13*60000)[0]);
  assert.ok(m.join(m.target(),0,0));
  for(let i=0;i<240;i++) stepSupportKart(s,1/60);
  assert.deepEqual(s.duel.actors.map(a=>a.id),ids);
  assert.deepEqual(s.session.field.supportKarts,[gas,other]);
  assert.ok(gas.charred && !gas.speed && !gas.round.active && !gas.aim && gas.z===-63);
});
test('already boarded casualties count once toward the lasting withdrawal',()=>{
  const {s}=setup(60);
  const c=s.session.crowd;
  for(const a of c.agents.slice(0,6)) Object.assign(a,{hidden:true,withdrawn:true,visible:false,boarded:true});
  stepLine(c,frame(s),1/60);
  assert.equal(c.line.officersHurt,6);
  assert.ok(c.line.recallPatrols);
});

test('a detail takes a shield post and stays on duty after the observer leaves',()=>{
  const {m,s}=setup(60),c=s.session.crowd,party=m.createFlow();
  const guard=c.agents.find(a=>a.unit==='fnsh' && !a.mounted);
  c.line.recallPatrols=true;
  for (const a of c.agents) a.hidden=a!==guard;
  guard.fallingBack=true;
  party.events=openCityEvents(0);
  party.depart(m);
  assert.equal(party.walkers.length,1);
  const w=party.walkers[0],sim={player:{x:3000,z:5000}};
  Object.assign(w,w.points.at(-1),{slot:w.points.length-1});
  party.step(sim,.1,undefined,[]);
  assert.ok(w.arrived && w.pose.shield===1 && !w.pose.fallingBack);
  assert.ok(guard.inTransit && guard.hidden);
  w.age=605;
  party.step(sim,.1,undefined,[]);
  assert.deepEqual(party.walkers,[w]);
});

test('Career dispersal witnesses the attacker and holds back while escorting, aiding or withdrawing',async()=>{
  const {stepRun}=await import('../webapp/src/games/tiranastreets-november/revolucion/fnshRun.mjs');
  const {s}=setup(60),c=s.session.crowd;
  const [a,b,medic]=c.agents.filter(p=>p.unit==='fnsh'&&!p.mounted);
  const [near,other,author]=c.agents.filter(p=>p.side>0&&!p.helper);
  for(const p of c.agents)p.hidden=true;
  for(const [p,x,z] of [[a,-2,-22],[b,2,-22],[medic,0,-21],[near,-2,-14],[other,2,-18],[author,-2,-11]]){
    Object.assign(p,{hidden:false,x,z,visible:true,fleetSlot:-1});
  }
  medic.rescue='waiting';
  s.duel.effects.push({author:author.id,target:a.id,age:0,kind:'chalk',result:'blocked'});
  const f={...frame(s),time:1,event:'gather'};
  stepRun(c,f,1/60,()=>true);
  assert.ok(c.run.reactive && a.rush && b.rush);
  assert.equal(a.rush.x,author.x);
  assert.ok(a.rush.z>author.z && near.rush.z>near.z);
  assert.equal(medic.rush,undefined);
  c.line.time=7;
  stepRun(c,f,1/60,()=>true);
  assert.notEqual(a.rush?.role,'run');
});

for (const kind of ['staff','bat']) test(kind+' · a mounted visor hit follows the right seat on dismount',()=>{
  for (const seat of [0,1]) {
    const {s,gas,other}=setup(60);
    const a=s.duel.actors[gas.riders[seat]],partner=s.duel.actors[gas.riders[1-seat]];
    const d=s.duel,p=d.player,roster=d.actors.length;
    Object.assign(s.player,{x:gas.x-quadCentre-(seat?1.32:1.16),z:gas.z+(seat?-.421:.119)});
    Object.assign(s.session.camera,{yaw:Math.PI/2,pitch:seat ? .51 : .5});
    d.engaged=true;
    p.ammo[kind]=1;
    p.selected=kind;
    p.action={...careerKits[kind],kind,id:++d.serial,author:-1,targets:[],time:s.elapsed,
      age:.25,phase:'wind',spent:false,resolved:false,charge:0,hand:null};
    for (let i=0;i<18;i++) finishArcade(s,1/60);
    assert.equal(d.last.rider,a.id);
    assert.equal(a.helmetBroken,true);
    assert.ok(!partner.helmetBroken && !partner.mounted && !a.mounted);
    assert.equal(a.duel.contactZone,'helmet');
    assert.ok(gas.disabled && !gas.fire && !other.disabled);
    assert.equal(d.actors.length,roster);
  }
});
