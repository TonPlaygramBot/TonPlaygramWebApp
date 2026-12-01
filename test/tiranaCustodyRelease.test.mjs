import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustodyRelease,CUSTODY_LIMIT,custodyClipAt,CUSTODY_DAY_CLIP,CUSTODY_NIGHT_CLIP} from '../webapp/src/games/tiranastreets-november/street-career/custodyRelease.mjs';

function fixture(){
  const events=[],timers=new Map();let next=0;
  const gate=createCustodyRelease((cb,ms)=>{
    assert.equal(ms,CUSTODY_LIMIT);timers.set(++next,cb);return next;
  },id=>timers.delete(id),resume=>events.push(resume?'resume':'saved-only'));
  return {gate,timers,events,begin:()=>gate.begin(()=>events.push('release'))};
}
test('only one release even when callbacks race',()=>{
  const {gate,timers,events,begin}=fixture();
  assert.equal(begin(),true);
  const id=gate.id,timeout=timers.get(1);
  assert.equal(begin(),false);
  assert.deepEqual(events,[]);
  assert.equal(gate.finish(id),true);
  assert.equal(gate.finish(id),false);
  timeout();
  assert.deepEqual(events,['release','resume']);assert.equal(timers.size,0);
});
test('watchdog releases stalled playback and stale callbacks do not affect next arrest',()=>{
  const {gate,timers,events,begin}=fixture();
  begin();const old=gate.id;timers.get(1)();begin();
  assert.notEqual(old,gate.id);
  assert.equal(gate.finish(old),false);
  assert.deepEqual(events,['release','resume']);
});
test('pagehide and disposal commit release without resuming',()=>{
  const {gate,timers,events,begin}=fixture();
  begin();assert.equal(gate.finish(gate.id,false),true);
  assert.equal(gate.id,null);assert.equal(timers.size,0);
  assert.deepEqual(events,['release','saved-only']);
});

test('clock check catches elapsed timeout even when the browser suspended timers',()=>{
  let now=0,releases=0;
  const gate=createCustodyRelease(()=>1,()=>{},()=>{},()=>now);
  gate.begin(()=>releases++);
  now=CUSTODY_LIMIT-1;gate.checkDeadline();assert.equal(releases,0);
  now=CUSTODY_LIMIT;gate.checkDeadline();assert.equal(releases,1);
});

test('cinematic source matches the rendered atmosphere, including dusk and dawn midpoint',()=>{
  assert.equal(custodyClipAt(0),CUSTODY_DAY_CLIP);
  assert.equal(custodyClipAt(.49),CUSTODY_DAY_CLIP);
  assert.equal(custodyClipAt(.5),CUSTODY_NIGHT_CLIP);
  assert.equal(custodyClipAt(1),CUSTODY_NIGHT_CLIP);
});
