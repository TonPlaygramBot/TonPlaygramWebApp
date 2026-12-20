import test from 'node:test';
import assert from 'node:assert/strict';
import { createAmbientLife, updateLife } from '../webapp/src/games/tiranastreets-november/revolucion/ambientLife.mjs';
import { nearMarch } from '../webapp/src/games/tiranastreets-november/revolucion/ambientRoutes.mjs';

function pavement() {
  const life=createAmbientLife(2027);
  const w=life.walkers.find(w=>!w.side && w.path.paired && !w.path.stop && w.phase<w.travel-8);
  // Isolate one real, diagonal path from other walkers sharing render slots.
  life.walkers=[w];
  life.vehicles=[];
  const p=w.path;
  const point=(seconds,side=0)=>{
    const along=(w.phase+seconds)*w.pace;
    return {x:p.x+p.dx*along-p.dz*side,z:p.z+p.dz*along+p.dx*side};
  };
  return {life,w,point};
}

test('a solo walker passes a stationary visitor without vanishing or jumping across the pavement',()=>{
  function pass(hz) {
    const {life,w,point}=pavement();
    const viewer=point(4), samples=[];
    let previous;
    for (let i=0;i<=8*hz;i++) {
      updateLife(life,{},viewer,i ? 1/hz : 0,i/hz);
      assert.ok(life.visibleWalkers.includes(w));
      assert.ok(Math.hypot(w.x-viewer.x,w.z-viewer.z)>=.72);
      if (previous) assert.ok(Math.hypot(w.x-previous.x,w.z-previous.z)<2/hz);
      previous={x:w.x,z:w.z};
      if (i%(hz/10)===0) samples.push([w.x.toFixed(6),w.z.toFixed(6)]);
    }
    const end=point(8);
    assert.ok(Math.hypot(w.x-end.x,w.z-end.z)<1e-6);
    return samples;
  }
  assert.deepEqual(pass(30),pass(60));
});

test('small steering corrections and a pause retain the passing side, then the next approach can use the other side',()=>{
  const {life,w,point}=pavement();
  for (const direction of [-1,1]) {
    const start=life.clock+life.remainder;
    for (let i=0;i<=60;i++) {
      const time=start+i/60;
      const visitor=point(time+(30-i)*.1/w.pace,direction*(i<20?.08:-.04));
      updateLife(life,{},visitor,i ? 1/60 : 0,time);
      assert.ok(life.visibleWalkers.includes(w));
      const base=point(time);
      const offset=(w.z-base.z)*w.path.dx-(w.x-base.x)*w.path.dz;
      assert.ok(offset*direction<0 && Math.abs(offset)<=.9);
      assert.equal(nearMarch(w),false);
      if (i===30) {
        const before=[w.x,w.z];
        updateLife(life,{},visitor,0,time+90);
        assert.deepEqual([w.x,w.z],before);
      }
    }
    updateLife(life,{},point(start+6),0,start+1);
  }
});

test('visiting another district during a pass releases the old side choice',()=>{
  const {life,w,point}=pavement();
  updateLife(life,{},point(0,.3),0,0);
  assert.ok(life.visibleWalkers.includes(w));
  updateLife(life,{},point(120),0,0);
  assert.equal(life.visibleWalkers.length,0);
  updateLife(life,{},point(0,-.3),0,0);
  assert.ok(life.visibleWalkers.includes(w));
});
