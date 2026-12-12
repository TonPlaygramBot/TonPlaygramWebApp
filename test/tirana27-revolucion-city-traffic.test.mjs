import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step, joinTour } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { trafficReadings } from '../webapp/src/games/tiranastreets-november/revolucion/cityTraffic.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const live = (district=0) => begin(0,false,{...preset('free'), district});
const update = (s,input={}) => step(s,{x:0,y:0,...input},tick);
const exit = s => {
  for (let i=0;i<65;i++) update(s,{y:-1});
  assert.ok(s.tour.walking);
};

test('a passing car crosses the junction by the player before fading at all seven exits', () => {
  for (let district=0; district<7; district++) {
    const s=live(district);
    exit(s);
    let frames=0, passed=false;
    for (let i=0;i<740 && !passed;i++) {
      update(s);
      const v=s.tour.traffic.car;
      if (!v || v.kind!=='lancia') continue;
      if (trafficReadings(s)?.canStamp) frames++;
      const along=(v.x-s.player.x)*v.road.dx+(v.z-s.player.z)*v.road.dz;
      if (along>2.5) {
        assert.equal(v.opacity,1);
        passed=true;
      }
    }
    assert.ok(passed,'district '+district);
    assert.ok(frames*tick>2.4);
  }
});

test('a short block leaves room for the full patrol stop at every automatic exit', () => {
  for (let district=0; district<7; district++) {
    const s = live(district);
    exit(s);
    const states = new Set(), t=s.tour.traffic;
    let brake=0, stopped;
    for(let n=0;n<1320;n++){
      update(s,{resistHeld:s.contact.risk>0});
      const v=t.car;
      if (!v) continue;
      states.add(v.phase);
      if (v.phase==='brake') {
        if (brake) assert.ok(v.speed < brake);
        brake = v.speed;
      }
      if (v.phase==='exit') stopped = [v.x,v.z];
      if (v.phase==='pursuit' || v.phase==='return') assert.deepEqual([v.x,v.z],stopped);
      if (v.phase==='depart') break;
    }
    assert.deepEqual([...states],['pass','approach','brake','exit','pursuit','return','depart']);
    assert.equal(s.events.filter(e=>e==='brake').length,1);
    assert.equal(s.outcome,'');
  }
});

test('a new press is required for each colour, including after the cooldown', () => {
  const s = live();
  exit(s);
  for (let i=0;i<300 && !trafficReadings(s)?.canStamp;i++) update(s);
  assert.ok(trafficReadings(s)?.canStamp);
  const t = s.tour.traffic;
  for (let i=0;i<36;i++) update(s,{stamp:true});
  assert.equal(t.car.colour,1);
  update(s);
  update(s,{stamp:true});
  update(s);
  update(s,{stamp:true});
  assert.equal(t.car.colour,2);
  for (let i=0;i<25;i++) update(s);
  update(s,{stamp:true});
  assert.equal(t.car.colour,3);
  assert.equal(t.completed,1);
  assert.equal(s.boost,4);
  assert.equal(s.duel.score,0);
  assert.equal(s.session.item.score,0);
  assert.deepEqual(s.tour.completed,[]);
  assert.equal(trafficReadings(s).canStamp,false);
  const fresh = live();
  assert.equal(fresh.tour.traffic.completed,0);
  assert.equal(fresh.tour.traffic.car,null);
});

test('each civilian model takes a turn, and replay is independent of render frame rate', () => {
  function cycle(fps) {
    const s = live(), clock=fixedClock(), seen=[];
    exit(s);
    let previous;
    for(let frame=0;frame<78*fps;frame++) clock(1/fps,()=>{
      update(s,{resistHeld:s.contact.risk>0});
      const car = s.tour.traffic.car;
      if (car && car!==previous) seen.push([car.kind,s.elapsed,car.x,car.z]);
      previous=car;
    });
    assert.equal(s.outcome,'');
    assert.deepEqual(new Set(seen.map(row=>row[0])),new Set(['van','hatch','sedan','lancia']));
    return seen;
  }
  assert.deepEqual(cycle(30),cycle(60));
});

test('joining a gathering clears current traffic, prevents remote stamps and preserves the tour',()=>{
  const s=live();
  assert.equal(walkOut(s),true);
  for(let i=0;i<300 && !trafficReadings(s)?.canStamp;i++) update(s);
  update(s,{stamp:true});
  const traffic=s.tour.traffic;
  assert.equal(traffic.car.colour,1);
  assert.ok(joinTour(s));
  assert.equal(traffic,s.tour.traffic);
  assert.equal(traffic.car,null);
  assert.equal(trafficReadings(s),null);
  assert.ok(traffic.crew.every(a=>!a.visible));
  update(s,{stamp:true});
  assert.equal(s.session.item.score,0);
  assert.equal(s.tour.walking,false);
});
