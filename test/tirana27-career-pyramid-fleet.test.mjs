import test from 'node:test';
import assert from 'node:assert/strict';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {PYRAMID_VAN_BAYS,setupPyramidFleet,stepPyramidFleet} from '../webapp/src/games/tiranastreets-november/revolucion/pyramidFleet.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {stepSupportKart} from '../webapp/src/games/tiranastreets-november/revolucion/supportKart.mjs';
import {custodyBayFor,vanBayFor} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import {cameraBlocked,sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {toLocal,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {collide} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {MAPPED_TREES} from '../webapp/src/games/tirana-city-source/registry.mjs';

const site=openCityEvents(0).find(e=>e.district===1);
const dt=1/60;
test('only the Career opening at Piramida stages four distinct tandem crews',()=>{
  for(const count of [30,60]){
    const m=new CareerMarch(site,count,true), s=m.state;
    const units=s.session.field.supportKarts;
    assert.equal(units.length,4);
    assert.deepEqual(units.map(k=>k.kind),['gas','rubber','gas','rubber']);
    assert.deepEqual(units.flatMap(k=>k.riders),s.session.crowd.agents.filter(a=>a.mounted).map(a=>a.id));
    assert.equal(new Set(units.flatMap(k=>k.riders)).size,8);
    for(const k of units) for(const other of units) if(k!==other) assert.ok(Math.abs(k.x-other.x)>2.64);
    units[2].disabled=true;
    const disabled=units[2].z;
    setupPyramidFleet(s);
    stepSupportKart(s,dt);
    assert.equal(s.session.field.supportKarts,units);
    assert.ok(units[2].disabled);
    assert.equal(units[2].z,disabled);
  }
  const ordinary=new CareerMarch(site,60).state;
  setupPyramidFleet(ordinary);
  stepSupportKart(ordinary,dt);
  assert.equal(ordinary.session.field.supportKarts.length,2);
  assert.equal(ordinary.session.field.reserveVans,undefined);
});

test('the leading water trucks follow the opening order and a damaged cab never respawns',()=>{
  const m=new CareerMarch(site,60,true),s=m.state,u=s.session;
  const frame={blockers:s,focus:u.director.focus,trucks:s.trucks,hazards:s.hazards};
  assert.deepEqual(s.trucks.map(t=>t.model).sort(),['black','black','white','white']);
  const [left,right]=s.trucks, rightZ=right.z;
  u.pyramidOpening.phase='disperse';
  for(let i=0;i<170;i++) {
    u.pyramidOpening.age+=dt;
    stepPyramidFleet(s,dt);
    stepLine(u.crowd,frame,dt);
  }
  assert.ok(right.z-rightZ>2 && right.z<=-11);
  const leftZ=left.z;
  left.energy=0;
  for(let i=0;i<65;i++) {
    u.pyramidOpening.age+=dt;
    stepPyramidFleet(s,dt);
    stepLine(u.crowd,frame,dt);
  }
  assert.equal(left.z,leftZ);
  assert.equal(left.energy,0);
  assert.ok(u.crowd.line.time>0);
  assert.equal(right.stagingGoal,undefined);
});

test('six reserve vans clear both live service lanes and block the camera and walking path',()=>{
  const m=new CareerMarch(site,60,true),s=m.state;
  assert.equal(PYRAMID_VAN_BAYS.filter(b=>b.unit==='fnsh').length,4);
  assert.equal(PYRAMID_VAN_BAYS.filter(b=>b.unit==='shqiponja').length,2);
  const trees=MAPPED_TREES.map(t=>toLocal(1,t));
  for(const bay of PYRAMID_VAN_BAYS){
    for(const service of [vanBayFor(1),custodyBayFor(1)])
      assert.ok(Math.abs(service.x-bay.x)>service.halfWidth+bay.halfWidth+.55);
    for(const x of [-bay.halfWidth,0,bay.halfWidth]) for(const z of [-bay.halfDepth,0,bay.halfDepth])
      assert.equal(collide(toWorld(1,{x:bay.x+x,z:bay.z+z}),.15),false);
    for (const t of trees) assert.ok(Math.hypot(Math.max(0,Math.abs(t.x-bay.x)-bay.halfWidth),
      Math.max(0,Math.abs(t.z-bay.z)-bay.halfDepth))>.3);
    const from={x:bay.x-Math.sign(bay.x)*2.8,y:1,z:bay.z};
    assert.equal(sweep(s,from,{x:bay.x,y:1,z:bay.z})?.material,'metal');
    assert.ok(cameraBlocked(s,from,bay,.15));
    const contact=toLocal(1,m.contact(toWorld(1,from),toWorld(1,bay)));
    assert.ok(Math.abs(contact.x-bay.x)>=bay.halfWidth);
  }
});
