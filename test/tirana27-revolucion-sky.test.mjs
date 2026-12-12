import assert from 'node:assert/strict';
import test from 'node:test';
import { artDuration, burstTimes, festivalColors, festivalFrame } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';
import { createFestivalGlow } from '../webapp/src/games/tiranastreets-november/revolucion/festivalGlow.ts';
import { createFestivalSign } from '../webapp/src/games/tiranastreets-november/revolucion/festivalSign.ts';
import { createFireworks } from '../webapp/src/games/tiranastreets-november/revolucion/fireworks.ts';

test('skyline expands through all nine frozen look angles in one buffer, resets and releases resources', ()=>{
  const sky = createFireworks();
  const poses = burstTimes.map((_,i)=>({yaw:Math.PI*(i-4)/4,pitch:.24*(i-4)}));
  assert.equal(poses.length,9);
  const [{geometry,material}] = sky.group.children;
  const {sky:directions,reduced,grain} = material.uniforms;
  sky.update(.52,false,poses);
  assert.equal(sky.group.visible,false);
  let count = 0;
  for (const [i,beat] of burstTimes.entries()) {
    sky.update(beat,false,poses);
    assert.equal(sky.group.visible,true);
    assert.ok(geometry.instanceCount>count);
    count = geometry.instanceCount;
    assert.equal(geometry.attributes.origin.getW(count-1),i);
    const {yaw,pitch} = poses[i];
    assert.deepEqual(directions.value[i].toArray(),[yaw,pitch,beat]);
    sky.update(beat,true,poses);
    assert.equal(geometry.instanceCount,count);
    assert.equal(reduced.value,true);
  }
  assert.equal(count,geometry.attributes.origin.count);
  assert.ok(count<8000);
  for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  sky.update(artDuration('fireworks'),false,poses);
  assert.equal(sky.group.visible,false);
  assert.equal(geometry.instanceCount,0);
  const pending = new Set([geometry,material,grain.value]);
  for(const resource of pending) resource.addEventListener('dispose',()=>assert.ok(pending.delete(resource)));
  sky.dispose();
  assert.equal(pending.size,0);
});

test('haze matches the current sky colour and suppresses moving motes in reduced motion', ()=>{
  const haze=createFestivalGlow();
  const [{geometry,material}] = haze.group.children;
  const {age,wash,pulse} = material.uniforms;
  const full = geometry.instanceCount;
  for (const [i,beat] of burstTimes.entries()) {
    haze.update(beat,false);
    assert.equal(wash.value.getHex(),festivalColors[i]);
    assert.equal(pulse.value,1);
    assert.equal(geometry.instanceCount,full);
    haze.update(beat,true);
    assert.equal(wash.value.getHex(),festivalColors[0]);
    assert.equal(age.value,1.45);
    assert.ok(pulse.value<.2);
    assert.ok(geometry.instanceCount<full);
    for (let n=0;n<geometry.instanceCount;n++) assert.ok(geometry.attributes.sampleData.getX(n)<3);
  }
  haze.update(-1,false);
  assert.equal(haze.group.visible,false);
  haze.dispose();
});

test('each side of the handheld sign reveals one new star per beat without flashing in reduced motion', ()=>{
  const ctx = {
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},lineTo(){},
    closePath(){},stroke(){},fill(){}
  };
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  let sign;
  try {
    sign=createFestivalSign();
  } finally {
    if (previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  }
  const {geometry}=sign.group.children.find(mesh=>mesh.material.map);
  const colors=geometry.attributes.color;
  assert.equal(colors.count,9*4*4);
  const unlit=colors.array.slice();
  for (const beat of burstTimes) {
    const {lit,glow}=festivalFrame(beat);
    sign.update(lit,glow,true);
    const version=colors.version;
    sign.update(lit,0,true);
    assert.equal(colors.version,version);
    for (let side=0;side<4;side++) for (let n=0;n<9;n++) {
      const k=(side*9+n)*4*3;
      const changed=colors.array.slice(k,k+3).some((v,i)=>v!==unlit[k+i]);
      assert.equal(changed,n<lit);
    }
  }
  sign.update(0,0,false);
  assert.deepEqual(colors.array,unlit);
  for(const {geometry,material} of sign.group.children){
    material.map?.dispose();
    geometry.dispose();
    material.dispose();
  }
});
