import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moveSeq, applyEffect } from '../webapp/src/utils/moveHelpers.js';
import { playLudoTokenStepSfx } from '../webapp/src/utils/ludoSfx.js';
import { snakeTreadLink } from '../webapp/src/utils/snakeTreadLink.mjs';

test('sloped links clear both tile footprints even at diagonal approaches', () => {
  const cases = [
    [{x:0,y:.1,z:0},{x:.17,y:.11,z:0}],
    [{x:0,y:.1,z:0},{x:0,y:.18,z:.17}],
    [{x:0,y:.1,z:0},{x:.17,y:.22,z:.17}],
    [{x:.2,y:.18,z:.2},{x:.03,y:.08,z:.03}],
  ];
  for (const [a,b] of cases) {
    const width=.016875, thickness=.002294, size=.11912;
    const link=snakeTreadLink(a,b,size,size,width,thickness);
    assert.ok(link);
    for (const [end,tile] of [[link.start,a],[link.end,b]]) {
      assert.ok(Math.abs(end.x-tile.x) > size/2+Math.abs(link.side.x)*width/2+thickness/2 ||
        Math.abs(end.z-tile.z) > size/2+Math.abs(link.side.z)*width/2+thickness/2);
    }
    const dy=b.y-a.y;
    assert.ok(Math.abs(dy)<1e-10 || Math.sign(link.end.y-link.start.y)===Math.sign(dy));
  }
});

test('projected overlap at the final tier steps does not draw a link over either tile', () => {
  assert.equal(snakeTreadLink({x:-.1720588,y:.237794,z:0},{x:-.0929118,y:.274632,z:0},
    1.04*1.125/10.2,1.03*1.125/10.2,.016875,.002294), null);
  assert.equal(snakeTreadLink({x:0,y:0,z:0},{x:0,y:.1,z:0},.1,.1,.02,.002),null);
});

test('production links preserve board positions and route data and both local players reuse existing landing cue once', () => {
  const board=readFileSync(new URL('../webapp/src/components/SnakeBoard3D.jsx',import.meta.url),'utf8');
  assert.ok(board.includes('snakeTreadLink(from, to, preciseTiles[tileId - 1].size, preciseTiles[tileId].size, width, thickness)'));
  assert.ok(board.includes('indexToPosition.set(tileSpec.id, topPosition)'));
  assert.ok(board.includes('if (!link) continue'));
  const page=readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx',import.meta.url),'utf8');
  const contexts=[...page.matchAll(/const ctx = \{[\s\S]*?stepDurationMs: 260,/g)].map(m=>m[0]).filter(s=>s.includes('currentPosition: current'));
  assert.equal(contexts.length,2);
  for(const ctx of contexts){
    assert.ok(ctx.includes('onStepSfx:'));
    assert.ok(ctx.includes('muted: isGameMuted()'));
    assert.ok(!ctx.includes('moveSoundRef,'));
  }
});

test('actual move and slide-completion callbacks play one existing cue on each visible landing, none on completed jumps or mute', () => {
  const page=readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx',import.meta.url),'utf8');
  const region=page.slice(page.indexOf('  const requestSlideAnimation = useCallback('),page.indexOf('  const diceReceiverBoardRef'));
  const state={current:null}, ids={current:0};
  const {requestSlideAnimation,handleSlideComplete}=new Function('useCallback','slideStateRef','slideIdRef','setSlideAnimation',
    region+'\nreturn {requestSlideAnimation,handleSlideComplete};')(fn=>fn,state,ids,()=>{});
  const originalAudio=globalThis.Audio, originalTimeout=globalThis.setTimeout;
  const queue=[], played=[], landed=[], special=[];
  let muted=false,volume=.8,done=0;
  class FakeAudio {
    paused=true; ended=false;
    play(){played.push({src:this.src,volume:this.volume});return Promise.resolve();}
    pause(){this.paused=true;}
  }
  globalThis.Audio=FakeAudio;
  globalThis.setTimeout=fn=>{queue.push(fn);return queue.length;};
  const flush=()=>{let n=0;while(queue.length){assert.ok(++n<100);queue.shift()();}};
  const complete=()=>{assert.ok(state.current);const id=state.current.id;handleSlideComplete(id);handleSlideComplete(id);flush();};
  try {
    const ctx={
      updatePosition:p=>landed.push(p),setHighlight:()=>{},setTrail:()=>{},setOffsetPopup:()=>{},
      onStepSfx:()=>playLudoTokenStepSfx({muted,volume}),
      currentPosition:0,stepDurationMs:260,
      startStepAnimation:requestSlideAnimation,startSlide:requestSlideAnimation,
      snakes:{12:8},ladders:{3:6},FINAL_TILE:50,
      snakeSoundRef:{current:{play(){special.push('snake');return Promise.resolve();}}},
      ladderSoundRef:{current:{play(){special.push('ladder');return Promise.resolve();}}}
    };
    moveSeq([1,2,3],'normal',ctx,()=>done++);
    assert.equal(played.length,0);
    complete();assert.equal(played.length,1);
    volume=.4;complete();assert.equal(played.length,2);
    muted=true;complete();assert.equal(played.length,2);
    assert.deepEqual(landed,[1,2,3]);assert.equal(done,1);
    assert.deepEqual(played.map(p=>p.src),['/assets/ludo/audio/step.wav','/assets/ludo/audio/step.wav']);
    assert.ok(Math.abs(played[0].volume-.44)<1e-9);
    assert.ok(Math.abs(played[1].volume-.22)<1e-9);
    muted=false;applyEffect(3,ctx,(p,k)=>{assert.equal(p,6);assert.equal(k,'ladder');done++;});flush();complete();
    applyEffect(12,ctx,(p,k)=>{assert.equal(p,8);assert.equal(k,'snake');done++;});flush();complete();
    assert.deepEqual(special,['ladder','snake']);assert.equal(played.length,2);assert.equal(done,3);
  } finally {globalThis.Audio=originalAudio;globalThis.setTimeout=originalTimeout;}
});
