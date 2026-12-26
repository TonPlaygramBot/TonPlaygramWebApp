import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createMatch, advance, setInput, neutralInput, side } from '../shared/tabletennis/engine.js';

const {outputFiles} = await build({
  stdin:{
    contents:"export { humanPose } from './animation';",
    resolveDir:new URL('../webapp/src/games/tabletennis/',import.meta.url).pathname
  },
  bundle:true,platform:'node',format:'esm',write:false
});
const {humanPose}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

test('free hand starts the toss at the original held-ball pose and eases into and out of withdrawal for both seats after end swaps',()=>{
  for(const seat of [0,1])for(const endsSwapped of [false,true]){
    const s=createMatch({ai:false});
    s.score.server=seat;s.endsSwapped=endsSwapped;
    const sign=side(seat,s),yaw=sign>0?Math.PI:0;
    for(const n of [0,1]){
      const p=s.players[n];p.x=0;p.z=side(n,s)*1.7;p.targetX=0;p.targetZ=p.z;
    }
    Object.assign(s.ball,{x:0,y:1.04,z:sign*1.58,last:seat});
    let last=humanPose(s,seat,yaw);
    assert.ok(Math.abs(last.leftHand.y-.98)<1e-8);
    assert.ok(Math.abs(last.leftHand.z-sign*1.67)<1e-8);
    setInput(s,seat,{...neutralInput(),swing:1,power:.7,aim:.2});
    let phase=s.phase,transitions=0;
    for(let n=0;n<180;n++){
      advance(s,1/240);
      const snapshot=structuredClone(s);
      const pose=humanPose(s,seat,yaw);
      assert.deepEqual(s,snapshot);
      if(s.phase!==phase){
        assert.ok(pose.leftHand.distanceTo(last.leftHand)<.025,`${phase}->${s.phase} snap`);
        transitions++;
        phase=s.phase;
      }
      if(s.phase==='toss'&&s.time-s.phaseAt<.14)
        assert.ok(pose.leftHand.distanceTo(last.leftHand)<.018,'rapid withdrawal');
      last=pose;
      if(s.phase==='rally'&&s.time-s.players[seat].swingAt>.10)break;
    }
    assert.equal(transitions,2);
    assert.equal(s.phase,'rally');
  }
});
