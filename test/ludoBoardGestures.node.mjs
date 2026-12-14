import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBoardPointer} from '../webapp/src/utils/boardPointer.mjs';

function fixture(accept = true) {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {defaultView:win});
  const captures = new Set();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument:doc,
    setPointerCapture:id=>captures.add(id),
    releasePointerCapture:id=>captures.delete(id),
    hasPointerCapture:id=>captures.has(id)
  });
  const log = [];
  const unbind = bindBoardPointer(canvas, {
    claimOnPress:true,
    start(event) { log.push(['start',event.pointerId]); return accept; },
    move(event) { log.push(['move',event.pointerId]); },
    end() { log.push(['end']); }
  });
  function send(type, pointerId=1, isPrimary=true) {
    const target = type==='visibilitychange' ? doc :
      ['pointerdown','pointermove','lostpointercapture'].includes(type) ? canvas : win;
    target.dispatchEvent(Object.assign(new Event(type), {pointerId,isPrimary,button:0}));
  }
  return {doc, canvas, captures, log, send, unbind};
}

test('secondary contacts cannot trigger a board action or unlock the primary camera drag',()=>{
  const {send,captures,log,unbind} = fixture();
  send('pointerdown',2,false);
  send('pointerdown');
  send('pointerdown',3);
  send('pointermove',3);
  send('pointerup',3);
  assert.ok(captures.has(1));
  send('pointermove');
  send('pointerup');
  send('lostpointercapture');
  send('pointermove');
  assert.deepEqual(log,[['start',1],['move',1],['end']]);
  assert.equal(captures.size,0);
  unbind();
});

for(const reason of ['pointercancel','lostpointercapture','blur','pagehide','visibilitychange','dispose']) {
  test(`Ludo releases the gesture once on ${reason}`,()=>{
    const {send,captures,log,doc,unbind} = fixture();
    send('pointerdown');
    doc.hidden = true;
    if(reason==='dispose') unbind();
    else send(reason);
    assert.equal(captures.size,0);
    send('pointerup');
    unbind();
    send('pointerdown');
    assert.deepEqual(log,[['start',1],['end']]);
  });
}

test('an unhandled gesture stays available to the default camera',()=>{
  const {send,captures,log,unbind} = fixture(false);
  send('pointerdown');
  send('pointermove');
  send('pointerup');
  assert.equal(captures.size,0);
  assert.deepEqual(log,[['start',1]]);
  unbind();
});
