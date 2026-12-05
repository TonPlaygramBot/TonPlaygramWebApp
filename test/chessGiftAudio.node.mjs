import assert from 'node:assert/strict';
import test from 'node:test';
import {createChessGiftAudio} from '../webapp/src/games/chess/chessGiftAudio.mjs';

function harness() {
  const sounds = [], callbacks = new Map();
  let serial=0;
  const controller=createChessGiftAudio({
    createAudio(url) {
      const listeners = new Map();
      const media={url, plays:0, pauses:0, currentTime:0, listeners,
        play(){this.plays++;return Promise.resolve();},pause(){this.pauses++;},
        addEventListener(id, fn){listeners.set(id,fn);},
        removeEventListener(id){listeners.delete(id);}};
      sounds.push(media);
      return media;
    },
    schedule(callback, delay){ const id=++serial; callbacks.set(id,{callback,delay}); return id; },
    cancel(id){ callbacks.delete(id); },
  });
  const run=(delay)=>{for(const [id,timer] of callbacks)if(timer.delay===delay){callbacks.delete(id);timer.callback();return true;}return false;};
  return {controller,callbacks,sounds,run};
}

test('mute or exit stops active cues and cancels delayed playback',()=>{
  const {controller,sounds,callbacks,run}=harness();
  controller.play('fireworks','active',.5);
  controller.play('bullseye','pending',.5);
  assert.equal(sounds[0].plays,1);
  assert.equal(sounds[1].plays,0);
  controller.stopAll();
  assert.deepEqual(sounds.map(a=>a.pauses),[1,1]);
  assert.equal(callbacks.size,0);
  assert.equal(run(2500),false);
  assert.equal(sounds[1].plays,0);
});

test('volume follows settings, including a delayed cue, and normal cue timing is retained',()=>{
  const {controller,sounds,callbacks,run}=harness();
  controller.play('coffee_boost','active',.5);
  controller.play('bullseye','pending',.5);
  assert.equal(sounds[0].currentTime,4);
  controller.setVolume(.25);
  assert.equal(sounds[0].volume,.25);
  assert.equal(run(2500),true);
  assert.equal(sounds[1].volume,.25);
  assert.equal(sounds[1].plays,1);
  sounds[1].listeners.get('ended')();
  assert.equal(run(4000),true);
  assert.equal(callbacks.size,0);
  assert.deepEqual(sounds.map(a=>a.pauses),[1,1]);
});
