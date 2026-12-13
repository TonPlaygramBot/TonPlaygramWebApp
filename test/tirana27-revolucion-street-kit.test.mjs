import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step, joinTour } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { toLocal, walkCity, streetLanes } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { streetBag, markLifetime, stepStreetKit } from '../webapp/src/games/tiranastreets-november/revolucion/streetKit.mjs';
import { trafficReadings } from '../webapp/src/games/tiranastreets-november/revolucion/cityTraffic.mjs';

function city() {
  const s=begin(0,false,{...preset('free'),district:1});
  assert.equal(streetBag(s),null);
  assert.ok(walkOut(s,2));
  return s;
}
const update=(s,input={})=>step(s,{x:0,y:0,...input},1/60);

test('Free Protest uses a separate street pair on mapped secondary roads, then clears the crew at Join',()=>{
  const s=city(), t=s.tour.traffic;
  assert.deepEqual(t.crew.map(a=>a.unit),['operacionalja','operacionalja']);
  const centre=toLocal(1,{x:156.08,z:420.63});
  assert.ok(streetLanes(1,centre).some(l=>l.width>8));
  const legacy=walkCity(1,centre,centre);
  assert.ok(Math.hypot(centre.x-legacy.x,centre.z-legacy.z)>30);
  Object.assign(s.player,centre);
  t.nextLancia=false;
  let met=false;
  for(let i=0;i<460;i++) {
    update(s);
    if(!t.crew.every(a=>a.visible)) continue;
    assert.equal(t.car.road.mapped,true);
    assert.match(trafficReadings(s).title,/Operacionalja/);
    for(const a of t.crew) assert.ok(Number.isFinite(a.x+a.y+a.z));
    met=true;
    break;
  }
  assert.ok(met);
  Object.assign(s.player,{x:0,z:0});
  assert.ok(joinTour(s));
  assert.equal(t.car,null);
  assert.ok(t.crew.every(a=>!a.visible));
});

test('all six kit items have street marks, share live counts and leave encounter state intact',()=>{
  const s=city(), bag=s.tour.streetKit;
  const stock={...s.duel.player.ammo};
  for(const kind of Object.keys(kits)) {
    update(s,{streetItem:kind,mark:true});
    assert.equal(streetBag(s).current,kind);
    assert.equal(bag.marks.at(-1).kind,kind);
    assert.equal(s.tour.kit,kind);
    assert.equal(s.duel.player.selected,null);
    assert.deepEqual(streetBag(s).ammo,stock);
    assert.equal(s.duel.shots.length,0);
    assert.equal(s.duel.score,0);
    s.player.z-=7;
    s.elapsed+=2;
  }
  assert.deepEqual(bag.sequence,[]);
  assert.ok(s.boost>7.8);
  assert.ok(streetBag(s).reward===false);
  s.elapsed+=markLifetime;
  update(s);
  assert.equal(bag.marks.length,0);
  assert.equal(city().tour.streetKit.marks.length,0);
});

test('time and location gates, interruption, optional cheer and re-entry',()=>{
  const s=city(), bag=s.tour.streetKit;
  const mark={mark:true,streetItem:'laser'};
  stepStreetKit(s,mark,0);
  assert.equal(bag.marks.length,0);
  for(const kind of ['cheer','constructor','invalid']) update(s,{streetItem:kind});
  assert.equal(bag.current,'chalk');
  update(s,mark);
  assert.equal(bag.current,'laser');
  assert.equal(streetBag(s).remaining,6);
  s.elapsed+=2;
  update(s,mark);
  assert.equal(bag.marks.length,1);
  s.player.z-=7;
  s.cheer.taken=true;
  update(s,{...mark,streetItem:'cheer'});
  s.player.z-=7;
  update(s,mark);
  assert.equal(bag.marks.length,2);
  s.elapsed+=2;
  s.contact.risk=.5;
  assert.equal(streetBag(s),null);
  stepStreetKit(s,mark,1/60);
  s.contact.risk=0;
  s.tour.ride.active=0;
  stepStreetKit(s,mark,1/60);
  assert.equal(bag.marks.length,2);
  s.tour.ride.active=-1;
  Object.assign(s.player,{x:0,z:0});
  assert.ok(joinTour(s));
  assert.equal(bag.marks.length,0);
  assert.equal(streetBag(s),null);
  assert.equal(s.duel.player.selected,null);
});

test('an explicit choice on a free walk is ready after a seamless entry without changing stock',()=>{
  const s=city(), t=s.tour;
  update(s,{streetItem:'bloom',mark:true});
  const ammo={...s.duel.player.ammo};
  t.leftLane=true;
  t.destination=-1;
  Object.assign(s.player,{x:0,z:0});
  update(s);
  assert.equal(t.walking,false);
  assert.equal(s.duel.player.selected,'bloom');
  assert.deepEqual(s.duel.player.ammo,ammo);
  assert.equal(t.streetKit.marks.length,0);
  assert.deepEqual(t.streetKit.sequence,['bloom']);
  assert.ok(walkOut(s));
  assert.equal(streetBag(s).current,'bloom');
  update(s,{streetItem:'laser'});
  assert.equal(t.kit,null);
});
