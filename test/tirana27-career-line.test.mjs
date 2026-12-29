import assert from 'node:assert/strict';
import test from 'node:test';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {toLocal,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {beginCustody,stepCustody} from '../webapp/src/games/tiranastreets-november/revolucion/custody.mjs';
import {nearbyWave} from '../webapp/src/games/tiranastreets-november/revolucion/waveCue.mjs';

const dt=1/60, events=openCityEvents(0);
function street() {
  const m=new CareerMarch(events[0],60);
  const s=m.state, u=s.session, {agents,line}=u.crowd;
  const district=m.event.district;
  const zone=s.tour.contest.zones[district];
  const frame={blockers:s,focus:u.director.focus,trucks:s.trucks,hazards:s.hazards};
  const fnsh=agents.filter(a=>a.unit==='fnsh'&&!a.mounted).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x));
  const marchers=agents.filter(a=>a.side>0&&!a.helper);
  const play=point=>{
    const pos=toWorld(district,point);
    if (!m.joined) assert.ok(m.join(pos,0,0));
    m.play(dt,pos,{x:0,y:0,yaw:0,pitch:0},false);
    return toLocal(district,m.contact(pos,pos));
  };
  return {m,s,u,line,agents,zone,frame,fnsh,marchers,play};
}

test('Career closing distance recruits a detail, warns, shoves, pulls down and escorts even with a still motor',()=>{
  const {m,s,fnsh:[a],play}=street();
  const c=s.contact;
  let p={x:a.x,z:a.z+2.3};
  s.nextEffect=Infinity;
  let team=0, peak=0, pushed=false, pulled=false;
  for (let i=0;i<360&&!m.escorted;i++) {
    const next=play(p);
    team=Math.max(team,c.responders.length);
    if (c.baton.count===1 && next.z>p.z+.001) pushed=true;
    if (c.baton.count===2 && next.z<p.z-.001) pulled=true;
    peak=Math.max(peak,m.fall);
    if (m.fall) assert.equal(m.pace,0);
    p=next;
  }
  assert.ok(team>=2);
  assert.ok(s.events.includes('lineWarning') && pushed && pulled);
  assert.ok(peak>1.2);
  assert.ok(m.escorted);
  assert.equal(m.owner,'');
});

test('leaving the warning breaks contact and onlookers cannot trigger an arrest',()=>{
  const {m,s,fnsh:[a],play}=street(), p={x:a.x,z:a.z+1};
  m.observe(.08,toWorld(m.event.district,p),false);
  assert.equal(s.contact.ownerId,-1);
  play(p);
  assert.ok(s.contact.risk);
  play({x:0,z:-2});
  assert.equal(s.contact.risk,0);
  assert.equal(s.contact.responders.length,0);
});

test('on-duty FNSH still protect the line during a quiet beat or crowd dispersal, but never through cover',()=>{
  for (const event of ['calm','disperse']) {
    const {s,u,fnsh:[a],play}=street(), p={x:a.x,z:a.z+1.1};
    u.director.event=event;
    s.duel.walls.push({minX:-6,maxX:6,minY:0,maxY:3,minZ:a.z+.38,maxZ:a.z+.48});
    play(p);
    assert.equal(s.contact.risk,0);
    s.duel.walls.length=0;
    play(p);
    assert.ok(s.contact.risk && s.contact.responders.length>1,event);
  }
});

test('a free pole carrier can interrupt a player or NPC escort, never through a barrier or while providing aid',()=>{
  for (const mode of ['player','marcher','blocked','busy']) {
    const {m,s,agents,fnsh:[a],marchers}=street();
    m.join(m.target(),0,0);
    const b=marchers.find(o=>o.part==='flag');
    const p=mode==='marcher' ? marchers.find(o=>o!==b) : s.player;
    for (const q of agents) q.hidden=q!==a && q!==b && q!==p;
    Object.assign(a,{x:0,z:-10});
    Object.assign(p,{x:-.8,z:-10});
    Object.assign(b,{x:1.35,z:-10,aiding:mode==='busy'?1:0});
    if (mode==='blocked') s.duel.walls.push({minX:.24,maxX:.4,minY:0,maxY:3,minZ:-12,maxZ:-8});
    if (p===s.player) s.outcome='arrested';
    else p.held=true;
    beginCustody(s,a,p);
    let swung=false;
    for (let i=0;i<42;i++) {
      stepCustody(s,dt);
      if (b.pole>.6) swung=true;
    }
    const freed=mode==='player'||mode==='marcher';
    assert.equal(swung,freed,mode);
    assert.equal(!p.custodyPose,freed,mode);
    assert.equal(b.pole,0);
    assert.equal(m.owner,'');
    if (mode==='player') assert.ok(s.contact.respite);
  }
});

test('a confirmed player or NPC attack attracts the reachable jet before a closer bystander',()=>{
  const {s,fnsh:[a],marchers:[b]}=street();
  const [left,right]=s.trucks;
  left.visible=false;
  Object.assign(s.player,{x:right.x-3,z:right.z});
  Object.assign(b,{x:right.x-7,z:right.z});
  const hit={age:.1,kind:'chalk',author:b.id,target:a.id,result:'blocked'};
  s.duel.effects.push(hit);
  assert.equal(nearbyWave(s).x,b.x);
  hit.author=-1;
  assert.equal(nearbyWave(s).x,s.player.x);
});

test('the host receives a single splash impulse, visible fall and range-dependent injury',()=>{
  for (const range of [4,9]) {
    const {m,s,agents,play}=street();
    const [left,right]=s.trucks;
    left.visible=false;
    for (const a of agents) a.hidden=true;
    const p={x:right.x-range,z:right.z};
    play(p);
    s.hazards[0].age=-.001;
    const q=play(p);
    assert.ok(q.x<p.x && m.fall>1.2 && !m.pace);
    assert.equal(s.duel.player.health,range===4?62:73);
    play(q);
    assert.equal(s.events.filter(e=>e==='splash').length,1);
  }
});

test('district control moves actual people in both directions and reserves medics',()=>{
  for (const side of ['police','marchers']) {
    const {m,u,zone,line,agents,frame}=street();
    m.join(m.target(),0,0);
    const flow=m.createFlow();
    flow.events=events;
    zone.owner=side;
    zone.lead=side==='police' ? -1 : 1;
    stepLine(u.crowd,frame,dt);
    flow.depart(m);
    assert.ok(flow.walkers.some(w=>!w.police));
    assert.ok(agents.every(a=>!a.helper || !a.inTransit));
    if (side==='police') {
      assert.ok(line.regroup>0 && agents.some(a=>a.retreating));
      assert.ok(flow.walkers.every(w=>w.dispersing && !w.police &&
        toLocal(m.event.district,w.points.at(-1)).z>10));
    } else {
      assert.ok(line.recallPatrols && agents.some(a=>a.fallingBack));
      assert.ok(flow.walkers.some(w=>w.police));
    }
  }
});

test('a sustained partial lead makes the leading formation step into vacated space before the outcome',()=>{
  for (const lead of [.5,-.5]) {
    const {s,m,fnsh,marchers,zone,play}=street();
    zone.lead=lead;
    s.nextEffect=Infinity;
    const actors=lead>0 ? marchers : fnsh;
    const initial=actors.map(a=>a.z);
    for (let i=0;i<65;i++) play({x:8,z:1});
    assert.equal(m.owner,'');
    assert.ok(actors.some((a,i)=>(initial[i]-a.z)*Math.sign(lead)>1),String(lead));
  }
});

test('crowd protection requires three present marchers within the real street radius',()=>{
  const {m,agents,marchers}=street();
  const p=toWorld(m.event.district,{x:1,z:-20});
  for (const a of agents) a.hidden=true;
  for (const a of marchers.slice(0,3)) Object.assign(a,{hidden:false,x:1,z:-20});
  assert.ok(m.inCrowd(p));
  marchers[2].z+=6.6;
  assert.equal(m.inCrowd(p),false);
  Object.assign(marchers[2],{z:-20,inTransit:true});
  assert.equal(m.inCrowd(p),false);
});
