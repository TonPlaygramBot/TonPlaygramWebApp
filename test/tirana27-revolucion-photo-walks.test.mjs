import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {districts,toLocal,routePreview} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {cityReadings,walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {rideHUD} from '../webapp/src/games/tiranastreets-november/revolucion/cityRide.mjs';
import {photoWalks,planWalk} from '../webapp/src/games/tiranastreets-november/revolucion/photoWalks.mjs';
import {framing,reportReadings,startPhotoWalk,stepReport,toggleLens} from '../webapp/src/games/tiranastreets-november/revolucion/reportage.mjs';
import {albumKey,finishExposure} from '../webapp/src/games/tiranastreets-november/revolucion/reportAlbum.mjs';

const play=district=>begin(0,false,{...preset('free'),district});
const start=(s,index=0)=>startPhotoWalk(s,index,cityReadings(s).distances,walkOut);
const image='data:image/jpeg;base64,AAAA';
const stamp={width:360,height:800};
function record(s,offset=0){
 const r=s.tour.report;
 assert.ok(toggleLens(s));
 for(let k=0;k<400 && !r.published;k++){
  const f=framing(s);
  s.session.camera.yaw+=f.heading+offset;
  s.session.camera.pitch+=f.tilt;
  stepReport(s,1/60);
  if(r.pending)finishExposure(r,null,{setItem(key){assert.equal(key,albumKey);}});
 }
 assert.ok(r.published);
}

test('walks can start from either end, use the street route costs and cover all seven venues',()=>{
 assert.equal(photoWalks.length,4);
 for(const [i,route] of photoWalks.entries())for(const end of [0,-1]){
  const s=play(route.stops.at(end)),v=cityReadings(s);
  const plan=planWalk(i,v.distances);
  assert.equal(plan.stops[0],route.stops.at(end));
  let distance=v.distances[plan.stops[0]];
  for(let j=1;j<plan.stops.length;j++)
   distance+=routePreview(plan.stops[j-1],{x:0,z:0},plan.stops[j]).guide.distance;
  assert.equal(plan.meters,Math.ceil(distance));
  assert.equal(plan.stops.length,new Set(plan.stops).size);
 }
 assert.equal(photoWalks.at(-1).stops.length,districts.length);
 assert.equal(planWalk('2',[]),null);
});

test('six or fourteen photos turn into a complete edition and the next compass route without a teleport',()=>{
 for(const index of [0,3]){
  const s=play(1),t=s.tour,report=t.report;
  assert.ok(start(s,index));
  const {stops}=report.walk;
  for(const [i,id] of stops.entries()){
   assert.equal(t.destination,id);
   assert.equal(report.district,id);
   assert.equal(report.index,0);
   // Start the camera test from the next ring in the original local frame.
   Object.assign(s.player,toLocal(t.district,districts[id]));
   step(s,{x:0,y:0},1/60); // Stream in the destination’s actual media crew.
   const here={...s.player};
   record(s);
   assert.equal(report.walk.pages.length,i+1);
   assert.equal(reportReadings(s).walk.score,200*(i+1));
   const time=report.walk.wait;
   stepReport(s,0);
   assert.equal(report.walk.wait,time);
   s.contact.risk=.25;
   stepReport(s,2.2);
   assert.equal(t.destination,id);
   s.contact.risk=0;
   stepReport(s,2.2);
   assert.deepEqual(s.player,here);
   assert.equal(t.walking,true);
   assert.equal(s.session.camera.kind,'follow');
   if(i+1<stops.length){
    assert.ok(t.waypoints.length);
    assert.ok(Math.abs(t.next.distance-routePreview(t.district,here,stops[i+1]).guide.distance)<.001);
   }
  }
  assert.equal(reportReadings(s).walk.done,true);
  assert.equal(report.rewarded.size,stops.length);
  assert.equal(s.events.filter(e=>e==='shutter').length,stops.length*2);
  assert.deepEqual(t.completed,[]);
  assert.ok(walkOut(s,-1));
  assert.equal(report.walk,null);
  assert.equal(reportReadings(s).count,stops.length);
 }
});

test('current run and best prints differ on a repeat, rewards cannot be farmed and blocked travel preserves the walk',()=>{
 const s=play(1),r=s.tour.report;
 assert.ok(start(s));record(s);
 const original=r.album[1];
 s.boost=0;s.stamina=17;
 assert.ok(start(s));record(s,.11);
 assert.ok(r.walk.pages[0].score<original.score);
 assert.equal(r.album[1],original);
 assert.equal(s.boost,0);assert.equal(s.stamina,17);
 const walk=r.walk;
 s.contact.risk=.1;
 assert.equal(start(s,1),false);
 assert.equal(r.walk,walk);
 assert.equal(start(s,-1),false);
 assert.equal(r.walk,walk);
});

test('the retired drive input at a photo stop leaves the assignment and walking camera available',()=>{
 const s=play(1),tick=(drive=false)=>step(s,{x:0,y:0,drive},1/60);
 assert.ok(start(s));
 tick(true);
 assert.equal(rideHUD(s).driving,false);
 assert.equal(rideHUD(s).available,false);
 assert.equal(rideHUD(s).joinOnPark,false);
 tick(true);tick();
 assert.equal(s.tour.walking,true);
 assert.equal(s.tour.destination,1);
 assert.equal(s.tour.joinSerial,0);
 assert.ok(toggleLens(s));
});

test('a detailed frame retries JPEG encoding once at a lower quality inside the storage budget',()=>{
 const original=globalThis.document,qualities=[];
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}}),
  toDataURL(type,q){qualities.push(q);return q>.6?image+'A'.repeat(56000):image;}})};
 try{
  const shot={image:''},r={pending:shot};
  finishExposure(r,stamp);
  assert.equal(shot.image,image);
  assert.equal(r.pending,null);
  assert.deepEqual(qualities,[.76,.52]);
 }finally{
  if(original)globalThis.document=original;else delete globalThis.document;
 }
});
