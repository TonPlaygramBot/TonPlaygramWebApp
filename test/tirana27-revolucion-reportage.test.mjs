import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, joinTour, saveKey, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { districts, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { assignReport, closeLens, framing, reportReadings, reportSubject, stepReport, toggleLens } from '../webapp/src/games/tiranastreets-november/revolucion/reportage.mjs';
import { albumKey, finishExposure, readAlbum } from '../webapp/src/games/tiranastreets-november/revolucion/reportAlbum.mjs';

const live=(district=0)=>begin(0,false,{...preset('free'),district});
const drive=s=>step(s,{x:0,y:0},1/60);
function aim(s,offset=0) {
  const f=framing(s);
  assert.ok(f);
  s.session.camera.yaw+=f.heading+offset;
  s.session.camera.pitch+=f.tilt;
}
function capturePair(s,rate=60,offset=0) {
  assert.equal(toggleLens(s),true);
  for(let i=0;i<rate*6 && !s.tour.report.published;i++) {
    aim(s,offset);
    stepReport(s,1/rate);
  }
  assert.equal(s.tour.report.published,true);
}
test('the two distinct subjects in all seven districts are reachable from the ring without joining or moving the player',()=>{
  for (const id of districts.keys()) {
    const s=live(id);
    const {camera}=s.session;
    camera.pitch=-.52;
    camera.zoom=1.6;
    const pos={...s.player};
    assert.equal(assignReport(s,id,walkOut),true);
    assert.deepEqual(s.player,pos);
    assert.equal(toggleLens(s),true);
    const kinds=new Set();
    for(let i=0;i<300 && !s.tour.report.published;i++) {
      kinds.add(reportSubject(s.tour).kind);
      aim(s);
      drive(s);
    }
    assert.equal(kinds.size,2);
    assert.equal(s.events.filter(e=>e==='shutter').length,2);
    assert.equal(reportReadings(s).score,200);
    assert.equal(reportReadings(s).count,1);
    assert.equal(s.boost,8);
    assert.deepEqual(s.tour.completed,[]);
    assert.equal(s.tour.walking,true);
    stepReport(s,1);
    assert.equal(camera.kind,'follow');
    assert.equal(camera.pitch,-.52);
    assert.equal(camera.zoom,1.6);
  }
});
test('the recorder follows translated and rotated streets and keeps the album on return to a gathering',()=>{
  const s=live(0),r=s.tour.report;
  assert.ok(assignReport(s,1,walkOut));
  assert.equal(toggleLens(s),false);
  Object.assign(s.player,toLocal(s.tour.district,districts[1]));
  drive(s);
  capturePair(s);
  stepReport(s,1);
  assert.equal(joinTour(s),true);
  assert.equal(s.tour.district,1);
  assert.equal(r.district,-1);
  assert.equal(s.tour.report.album[1].score,200);
  assert.equal(s.tour.report.lens,false);
  assert.equal(s.session.camera.kind,'follow');
});
test('camera framing loses progress on movement, yaw or tilted shots and closes on departure, contact and boarding',()=>{
  const s=live(),r=s.tour.report;
  assert.ok(assignReport(s,0,walkOut));
  assert.ok(toggleLens(s));aim(s);
  stepReport(s,.5);
  const before=r.progress;
  assert.ok(before>0);
  stepReport(s,0);assert.equal(r.progress,before);
  s.session.camera.yaw+=.6;
  stepReport(s,.1);assert.ok(r.progress<before);
  aim(s);
  s.session.camera.pitch+=.61;
  assert.ok(framing(s).hint);
  aim(s);
  s.player.vx=4;
  assert.ok(framing(s).hint);
  s.player.vx=0;
  s.contact.risk=.5;stepReport(s,.02);
  assert.equal(r.lens,false);
  s.contact.risk=0;
  assert.ok(toggleLens(s));
  s.tour.ride.active=0;
  stepReport(s,.02);
  assert.equal(r.lens,false);
  s.tour.ride.active=-1;
  assert.ok(toggleLens(s));
  assert.ok(walkOut(s,3));
  assert.equal(r.lens,false);
  assert.equal(r.district,-1);
  assert.equal(r.progress,0);
  assert.equal(s.events.includes('shutter'),false);
});
test('coverage quality is stable at different rates and a repeat cannot farm rewards or replace a better pair',()=>{
  const scores=[];
  for(const rate of [30,60,120]) {
    const s=live(4);
    assignReport(s,4,walkOut);
    capturePair(s,rate,.07);
    const high=reportReadings(s).score;
    assert.ok(high>110 && high<200);
    scores.push(high);
    s.boost=0;s.stamina=11;
    assignReport(s,4,walkOut);
    capturePair(s,rate,.14);
    assert.equal(s.tour.report.album[4].score,high);
    assert.equal(s.tour.report.best,false);
    assert.equal(s.boost,0);
    assert.equal(s.stamina,11);
  }
  assert.equal(new Set(scores).size,1);
});
test('a closed or unsupported storage cannot break a run, and the journal never writes story saves',()=>{
  const s=live(5),r=s.tour.report;
  assert.notEqual(saveKey,albumKey);
  assignReport(s,5,walkOut);
  capturePair(s);
  let saved='',writes=0;
  const target={
    setItem(k,v){assert.equal(k,albumKey);saved=v;writes++;},
    getItem(k){assert.equal(k,albumKey);return saved;}
  };
  finishExposure(r,null,target);
  finishExposure(r,null,target);
  assert.equal(writes,1);
  const next=readAlbum(target);
  assert.equal(next[5].score,200);
  assert.equal(next.filter(Boolean).length,1);
  const corrupt=JSON.parse(saved);
  corrupt[5].prints[0].image='https://untrusted.example/image';
  corrupt[1]={score:9000};
  saved=JSON.stringify(corrupt);
  assert.equal(readAlbum(target)[5].prints[0].image,'');
  assert.equal(readAlbum(target)[1],null);
  const deny={getItem(){throw Error();},setItem(){throw Error();}};
  assert.equal(readAlbum(deny).filter(Boolean).length,0);
  r.pending=r.shots[1];r.stored=false;
  finishExposure(r,null,deny);
  assert.equal(r.storeFailed,true);
  assert.equal(r.album[5].score,200);
});
test('no field assignment is allocated to legacy story, art or sandbox state',()=>{
  for(const s of [begin(0),begin(0,true),begin(0,false,preset('sandbox'))]) {
    assert.equal(reportReadings(s),null);
    assert.equal(assignReport(s,0,walkOut),false);
    assert.equal(toggleLens(s),false);
    closeLens(s);
  }
});
