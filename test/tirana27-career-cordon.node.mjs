import assert from 'node:assert/strict';
import test from 'node:test';
import {CareerDistricts} from '../webapp/src/games/tiranastreets-november/street-career/city/CareerDistricts.ts';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {createBody,stepMotor} from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';
import {districts,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {liveContact} from "../webapp/src/games/tiranastreets-november/revolucion/contact.mjs";
import {officerRun} from "../webapp/src/games/tiranastreets-november/revolucion/officerResponse.mjs";

const dt=1/60;

// Run the real host motor through the Career adapter. The walkable patch is
// flat. The march still owns its street, trucks, panels, custody and actors.
function host(count=60) {
  const site={...openCityEvents(0)[0],until:Date.now()+60000};
  const yaw=districts[site.district].yaw;
  const city=new CareerDistricts({yaw,pitch:0});
  const march=new CareerMarch(site,count);
  city.active=march;
  city.site=site;
  const s=march.state, {agents,line}=s.session.crowd;
  s.nextEffect=Infinity;
  const officer=agents.filter(a=>a.unit==='fnsh'&&!a.mounted)
    .sort((a,b)=>Math.abs(a.x)-Math.abs(b.x))[0];
  const world={
    move(q,x,z) { q.x+=x; q.z+=z; },
    surface() { return .08; }
  };
  const point=(x,z)=>toWorld(site.district,{x,z});
  const player={health:100};
  const sim={world,body:createBody(),player,access:{},intent:{x:1,y:0,yaw,pitch:0,fire:false}};
  const walk=(x,y)=>{
    const intent=sim.intent={x,y,yaw,pitch:0,fast:false,fire:false};
    city.filter(intent);
    city.before(player);
    stepMotor(s,player,sim.body,intent,dt,world,()=>{},()=>{});
    const entering=city.walkIn(sim,0);
    if (entering!==undefined) assert.ok(city.join(entering,player,false,0));
    city.step(sim,dt,0);
  };
  return {city,march,s,site,sim,player,point,officer,agents,line,walk};
}

test('Career checks a walking pass from every side, with a single physical contact owner',()=>{
  for (const [x,z] of [[0,1],[1,0],[-1,0],[0,-1]]) {
    const {city,march,s,player,point,officer,agents,walk}=host();
    Object.assign(player,point(officer.x+1.88*x,officer.z+1.88*z));
    let detail=0, hits=0, speed=0;
    for (let i=0;i<360 && !march.escorted;i++) {
      walk(x ? 0 : .5,x ? .5 : 0);
      const c=s.contact;
      detail=Math.max(detail,c.responders.length);
      hits=Math.max(hits,c.baton.count);
      for (const slot of c.responders) {
        const a=agents[slot.id];
        speed=Math.max(speed,Math.hypot(a.vx,a.vz));
      }
      if (c.baton.age>=0) {
        assert.equal(c.baton.ownerId,c.ownerId);
        assert.equal(agents[c.ownerId].unit,'fnsh');
      }
    }
    assert.ok(city.joined);
    assert.ok(detail>=2 && detail<=3);
    assert.equal(hits,3,'actual contacts at '+[x,z]);
    assert.ok(march.escorted,'escort at '+[x,z]);
    if (!x) assert.ok(speed>2.5);
  }
});

test('the moving outer post triggers a handoff, respecting cover, cars, and intentional opt-out',()=>{
  const {city,site,march,s,sim,player,point,officer,agents}=host(30);
  for (const a of agents) if (a!==officer) a.hidden=true;
  Object.assign(officer,{x:7.35,z:-22});
  Object.assign(player,point(8.55,-22));
  city.before(point(8.6,-22));
  sim.intent.fire=true;
  player.carId='car';
  assert.equal(city.walkIn(sim,0),undefined);
  player.carId='';
  s.duel.walls.push({minX:8.1,maxX:8.3,minY:0,maxY:3,minZ:-24,maxZ:-20});
  assert.equal(city.walkIn(sim,0),undefined);
  s.duel.walls.pop();
  assert.equal(city.walkIn(sim,0),site.serial);
  assert.ok(city.join(site.serial,player,false,0));
  assert.ok(march.joined);
  city.leave(true);
  assert.equal(city.walkIn(sim,0),undefined);
});

test('a reversal ends the old dispersal, releases the player and returns the same detail to the line',()=>{
  const {s,march,officer,agents,line,player,walk,point}=host();
  const u=s.session, zone=s.tour.contest.zones[march.event.district];
  const frame={blockers:s,focus:u.director.focus,trucks:s.trucks,hazards:s.hazards};
  Object.assign(player,point(officer.x,officer.z+1));
  walk(.15,0);
  assert.ok(s.contact.risk && s.contact.responders.length);
  zone.lead=-.6;
  stepLine(u.crowd,frame,dt);
  assert.ok(agents.some(a=>a.side>0 && a.retreating));
  const count=agents.length;
  for (const a of agents.filter(a=>a.side<0 && !a.mounted && !a.helper && a!==officer).slice(0,6))
    a.duel.health=42;
  stepLine(u.crowd,frame,dt);
  assert.ok(line.recallPatrols);
  assert.equal(line.advance,1);
  assert.equal(line.regroup,0);
  assert.ok(agents.every(a=>a.side<0 || !a.retreating));
  for(let i=0;i<5;i++) walk(0,0);
  assert.equal(agents.length,count);
  assert.equal(s.contact.ownerId,-1);
  assert.equal(s.contact.risk,0);
  assert.equal(s.contact.responders.length,0);
  assert.ok(officer.fallingBack);
});

test('an NPC approaching from behind triggers a run, never a remote capture',()=>{
  const {march,s,officer,agents,line}=host();
  const person=agents.find(a=>a.faction==='marcher' && !a.helper);
  march.join(march.target(),0,0);
  Object.assign(s.player,{x:0,z:-4});
  for (const a of agents) a.visible=a===officer || a===person;
  Object.assign(officer,{x:0,z:-12,yaw:0,nearMarcher:person.id});
  Object.assign(person,{x:0,z:-10.25});
  s.session.director.event='march';
  liveContact(s,dt);
  const run=officerRun(s,officer);
  assert.equal(run?.target,person.id);
  assert.ok(run.z>officer.z && run.z<person.z);
  assert.equal(s.contact.marcherRisk,0);
  assert.equal(s.contact.attendingId,-1);
  // The crowd solver must still provide a matching physical contact.
  person.z=-11.21;
  officer.touching=person.touching=true;
  officer.nearId=person.id;
  s.session.crowd.metrics.contacts=1;
  liveContact(s,dt);
  assert.equal(s.contact.marcherId,person.id);
  assert.ok(s.contact.marcherRisk>0 && !person.held);
  line.recallPatrols=true;
  liveContact(s,dt);
  assert.equal(s.contact.marcherId,-1);
  assert.equal(officerRun(s,officer),undefined);
});
