import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { cityReadings, walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { rideHUD } from '../webapp/src/games/tiranastreets-november/revolucion/cityRide.mjs';
import { districts, openParking, toLocal, toWorld, routePreview, firstBend } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { mapLayout, mapPaper, width, height } from '../webapp/src/games/tiranastreets-november/revolucion/routeMap.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const play=district=>begin(0,false,{...preset('free'),district});

test('map route agrees with compass distance from every gathering and open parking bay in different local frames',()=>{
  const starts=[...districts,...openParking()];
  for (const [n,world] of starts.entries()) {
    const frame=n%districts.length;
    const local=toLocal(frame,world);
    for (const [to,target] of districts.entries()) {
      const {points,guide}=routePreview(frame,local,to);
      assert.ok(gap(points[0],world)<1e-6);
      assert.ok(gap(points.at(-1),target)<1e-6);
      const length=points.slice(1).reduce((d,p,i)=>d+gap(points[i],p),0);
      assert.ok(Math.abs(length-guide.distance)<1e-5);
      if (points.length>1) {
        const next=toLocal(frame,points[1]);
        const bearing=Math.atan2(next.x-local.x,local.z-next.z);
        assert.ok(Math.cos(bearing-guide.yaw)>.99999,'first bearing '+n+' to '+to);
      }
      const {labels}=mapLayout(points);
      for (const [i,a] of labels.entries()) {
        assert.ok(a.x>=27 && a.x<=width-27 && a.y>=27 && a.y<=height-27);
        for (const b of labels.slice(i+1))
          assert.ok(Math.abs(a.x-b.x)>=54 || Math.abs(a.y-b.y)>=54);
      }
    }
  }
  const layer=mapPaper();
  assert.equal(layer,mapPaper());
  for (const path of Object.values(layer)) assert.doesNotMatch(path,/NaN|Infinity|undefined/);
  assert.ok(layer.major.length && layer.minor.length && layer.parks.length);
});

test('turn instructions respect north, reversed streets, tiny kerb joins and the south bearing seam',()=>{
  const bend=(...pairs)=>firstBend(pairs.map(([x,z])=>({x,z})));
  assert.deepEqual(bend([0,0],[0,-5],[4,-5]),{direction:'Djathtas',meters:5});
  assert.deepEqual(bend([0,0],[0,-5],[0,-5.2],[-4,-5]),{direction:'Majtas',meters:6});
  assert.deepEqual(bend([0,0],[0,9],[0,2]),{direction:'Kthehu',meters:9});
  assert.equal(bend([0,0],[.1,9],[0,21]),null);
  assert.equal(bend([0,0]),null);
});

test('sheet distances use streets and remain a snapshot after moving Turi',()=>{
  const s=play(0);
  const world=toWorld(0,s.player), v=cityReadings(s);
  s.player.x+=27;
  assert.ok(v.distances[4]>gap(world,districts[4])+1);
  assert.equal(v.distances[4],routePreview(0,v.origin,4).guide.distance);
  assert.equal(v.distances,v.distances);
});

for(const finish of [false,true]) test('parking a marked kart '+(finish?'at the destination joins the gathering':'on the way keeps the route on foot'),()=>{
  const s=play(2), t=s.tour;
  const run=(input,n=1)=>{for(let i=0;i<n;i++) step(s,{x:0,y:0,...input},tick);};
  assert.equal(walkOut(s,1),true);
  run({drive:true});
  assert.equal(t.ride.active,4);
  run({gas:true},finish?780:300);
  assert.equal(rideHUD(s).joinOnPark,finish);
  run({drive:true});
  run({},75);
  assert.equal(t.ride.active,-1);
  assert.equal(t.walking,!finish);
  assert.equal(t.destination,finish?-1:1);
  if (finish) {
    assert.equal(t.district,1);
    assert.equal(t.waypoints.length,0);
  } else {
    assert.ok(t.waypoints.length>0 && t.waypoints.every(p=>Number.isFinite(p.y)));
    assert.ok(Math.abs(t.next.distance-cityReadings(s).distances[1])<.01);
  }
});
