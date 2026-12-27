import test from 'node:test';
import assert from 'node:assert/strict';
import {CareerDistricts} from '../webapp/src/games/tiranastreets-november/street-career/city/CareerDistricts.ts';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {cityEvents,openCityEvents,eventSites,applyCityTraffic,marchDistance,streamedMarch,validResult} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {normalizeCity,resolveEvent} from '../webapp/src/games/tiranastreets-november/street-career/city/careerCity.mjs';
import {toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const minute=60000, now=7*12*minute+minute;
const at=(event,x=0,z=-30)=>toWorld(event.district,{x,z});
const active=events=>events.filter(e=>e.phase==='riot');

test('seven independent street calendars cover all sites without duplicate pins, even at phase boundaries',()=>{
  const seen=new Set();
  for(let i=0;i<84*2;i++){
    const t=now+i*minute/2;
    const events=openCityEvents(t);
    assert.equal(new Set(events.map(e=>e.id)).size,events.length);
    assert.equal(active(events).length,eventSites.length);
    for(const e of active(events)){
      assert.ok(e.until>t && e.until<=t+12*minute);
      assert.ok(validResult({...e,owner:'police'}));
      assert.equal(streamedMarch(events,at(e)).serial,e.serial);
      assert.equal(openCityEvents(e.until-1).find(site=>site.serial===e.serial)?.phase,'riot');
      assert.equal(openCityEvents(e.until).find(site=>site.serial===e.serial),undefined);
      seen.add(e.district);
    }
  }
  assert.equal(seen.size,7);
});

test('a result on one street cannot settle a separate protest or invalidate the original Career save',()=>{
  const [a,b]=active(openCityEvents(now));
  const previous=active(cityEvents(now))[0];
  const saved=normalizeCity({version:1,xp:14,last:{...previous,owner:'police'}});
  assert.equal(saved.last.serial,previous.serial);
  assert.equal(openCityEvents(now,saved).find(e=>e.district===previous.district).phase,'recovery');
  for(const [first,second] of [[a,b],[b,a]]){
    let city=normalizeCity({version:1,xp:77});
    assert.ok(resolveEvent(city,{...first,owner:'marchers'}));
    city=normalizeCity(JSON.parse(JSON.stringify(city)));
    assert.equal(active(openCityEvents(now,city)).length,6);
    assert.ok(active(openCityEvents(now,city)).some(e=>e.serial===second.serial));
    assert.ok(resolveEvent(city,{...second,owner:'police'}));
    const resumed=normalizeCity(JSON.parse(JSON.stringify(city)));
    assert.equal(active(openCityEvents(now,resumed)).length,5);
    assert.equal(resolveEvent(resumed,{...first,owner:'police'}),false);
    assert.equal(resumed.news.length,2);
    assert.equal(resumed.xp,77);
  }
});

test('normal streets keep moving while vehicles and walkers near either end of each crowd react',()=>{
  const events=openCityEvents(now),[a,b]=active(events);
  const points=[at(a,1,-71),at(b,1,-70),{x:-2000,z:-2000}];
  const state={elapsed:12,traffic:points.map(p=>({...p})),
    npcs:points.map(p=>({...p,kind:'civilian',motion:'walk',health:100}))};
  applyCityTraffic(state,events);
  assert.deepEqual(state.traffic.map(c=>c.cityPace),[2,2,undefined]);
  assert.deepEqual(state.npcs.map(n=>!!n.fleeMemory),[true,true,false]);
  for (const [i,street] of [a,b].entries()) {
    const threat=state.npcs[i].fleeMemory;
    const side=at(street,0,i-71);
    assert.ok(Math.hypot(threat.x-side.x,threat.z-side.z)<1e-6);
  }
  applyCityTraffic(state,[]);
  assert.ok(state.traffic.every(c=>c.cityPace===undefined));
});

test('walk in, opt out, walk away and return to the same cast and equipment, across all seven streets',async t=>{
  t.mock.method(Date,'now',()=>now);
  class View { ready=Promise.resolve(true); update(){} dispose(){} }
  class Audio { enable(){} dispose(){} }
  const city=new CareerDistricts({yaw:0,pitch:0,quality:'battery'},async()=>({CareerMarch,CareerMarchView:View,MarchAudio:Audio}));
  t.after(()=>city.dispose());
  const events=openCityEvents(now), streets=active(events);
  const p={health:81};
  const sim={player:p,body:{grounded:true},access:{},intent:{x:1,y:0,fire:false}};
  const casts=new Set();
  for(const e of [...streets,streets[0]]){
    const move=x=>{
      city.before(at(e,x+.05));
      Object.assign(p,at(e,x));
      return city.walkIn(sim,0);
    };
    city.sync(events,at(e,7));
    await new Promise(r=>setImmediate(r));
    assert.equal(city.active.event.serial,e.serial);
    assert.equal(move(9),undefined);
    p.carId='car';
    assert.equal(move(5),undefined);
    p.carId='';
    sim.intent.fire=true;
    assert.equal(move(5),undefined);
    sim.intent.fire=false;
    city.before(p);
    assert.equal(city.walkIn(sim,0),undefined);
    city.before(at(e,5.1));
    assert.equal(city.walkIn(sim,2),undefined);
    assert.equal(move(7),e.serial);
    assert.ok(city.join(e.serial,p,false,0));
    casts.add(city.active);
    if(casts.size===1) assert.ok(city.active.select('nova'));
    if(e===streets[0]) assert.equal(city.active.kit,'nova');
    city.leave(true);
    assert.equal(move(5),undefined);
    assert.equal(move(16),undefined);
    assert.equal(move(7),undefined);
    move(19);
    assert.equal(move(6),e.serial);
    assert.ok(city.join(e.serial,p,false,0));
    move(18);
    assert.ok(marchDistance(e,p)>17);
    city.step(sim,1/60,0);
    assert.equal(city.joined,false);
    assert.equal(p.health,81);
  }
  assert.equal(casts.size,7);
});

test('Career hands off the same actors and trucks without blank frames or extra assets', async t=>{
  t.mock.method(Date,'now',()=>now);
  const events=openCityEvents(now);
  const hall=events.find(e=>e.district===5), hotel=events.find(e=>e.district===2);
  const between={x:30,z:211};
  let release, loads=0, disposals=0, frames;
  const ready=new Promise(resolve=>{ release=resolve; });
  class View {
    ready=ready;
    update(state,dt,joined,neighbours){
      assert.ok(state,'renderer must never receive an empty frame on the boulevard');
      frames=neighbours.slice();
    }
    dispose(){disposals++;}
  }
  class Audio {enable(){} dispose(){}}
  const city=new CareerDistricts({quality:'battery'},async()=>{
    loads++;
    return {CareerMarch,CareerMarchView:View,MarchAudio:Audio};
  });
  t.after(()=>city.dispose());
  city.sync(events,at(hotel));
  await new Promise(r=>setImmediate(r));
  city.sync(events,between);
  release(true);
  await new Promise(r=>setImmediate(r));
  const original=city.active;
  assert.equal(original.event.serial,hall.serial);
  city.draw(1/60);
  assert.deepEqual(frames.map(r=>r.index),[hotel.district]);
  const [neighbour]=frames;
  const actor=neighbour.crowd.agents[0];
  const c=Math.cos(neighbour.yaw),s=Math.sin(neighbour.yaw);
  const q=toWorld(hall.district,{
    x:neighbour.x+actor.x*c+actor.z*s, z:neighbour.z-actor.x*s+actor.z*c,
    y:neighbour.y
  });
  const world=toWorld(hotel.district,actor);
  assert.ok(Math.hypot(world.x-q.x,world.z-q.z)<1e-6);
  const sim={player:{...between,health:91},body:{resting:true},access:{}};
  for(let i=0;i<12;i++) city.step(sim,1/60,0);
  const next={x:39,z:240};
  city.sync(events,next);
  assert.equal(city.active.event.serial,hotel.serial);
  assert.equal(city.active.state.session.crowd,neighbour.crowd);
  assert.equal(city.active.state.trucks,neighbour.trucks);
  assert.ok(Math.abs(city.active.state.elapsed-.2)<1e-6);
  assert.equal(city.active.joined,false);
  assert.equal(city.active.state.session.rounds,0);
  assert.equal(sim.player.health,91);
  city.draw(.01);
  assert.equal(frames[0].crowd,original.state.session.crowd);
  city.sync(events,between);
  assert.equal(city.active,original);
  assert.equal(loads,1);
  assert.equal(disposals,0);
  // A neighbour can expire even when the foreground serial is unchanged.
  city.sync([hall],between);
  city.draw(.02);
  assert.deepEqual(frames,[]);
  city.sync(events,{x:3000,z:3000});
  assert.equal(disposals,1);
  assert.equal(city.active,undefined);
});

test('one foreground, bounded distant streets and independent recovery near the square', async t=>{
  const events=openCityEvents(now);
  const square=events.find(e=>e.district===0);
  const position=at(square,0,-60);
  for(const quality of ['battery','balanced']) {
    let seen;
    class View {
      ready=Promise.resolve(true);
      update(state,dt,joined,others){seen=others.map(r=>r.index);}
      dispose(){}
    }
    class Audio {enable(){} dispose(){}}
    const city=new CareerDistricts({quality},async()=>({CareerMarch,CareerMarchView:View,MarchAudio:Audio}));
    t.after(()=>city.dispose());
    city.sync(events,position);
    await new Promise(r=>setImmediate(r));
    city.draw(.016);
    assert.equal(seen.length,quality==='battery'?1:2);
    assert.equal(new Set([...seen,square.district]).size,seen.length+1);
    const other=events.find(e=>e.district===seen[0]);
    const updated=events.map(e=>e===other?{...e,phase:'recovery'}:e);
    city.sync(updated,position);
    assert.equal(city.active.event.phase,'riot');
    city.sync(updated,at(other));
    assert.equal(city.active.event.phase,'recovery');
    assert.equal(city.status(at(other),true).canJoin,false);
    city.dispose();
  }
});
