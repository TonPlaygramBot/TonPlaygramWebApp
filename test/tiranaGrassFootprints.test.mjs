import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GrassFootprints,GRASS_CONTACTS,GRASS_STRIDE,GRASS_TRACK_HALF_WIDTH,GRASS_RECOVERY} from '../webapp/src/games/tirana-environment/grassFootprints.mjs';
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e, `${a} != ${b}`);
const grounded=(x,z=0,heading=-Math.PI/2)=>({x,z,heading});
const live=trail=>trail.contacts.filter(c=>c.weight>0);

test('standing leaves two separate approximate soles, and stationary frames never stamp a new contact',()=>{
  const t=new GrassFootprints(),slots=t.contacts;
  const first=t.update(0,grounded(0),.08);
  assert.equal(first,slots);
  assert.equal(slots.length,GRASS_CONTACTS);
  assert.equal(live(t).length,2);
  close(first[0].z,GRASS_TRACK_HALF_WIDTH);
  close(first[1].z,-GRASS_TRACK_HALF_WIDTH);
  assert.equal(first[0].weight,1);
  close(first[0].dx,1);
  close(first[0].dz,0);
  for(let i=1;i<=600;i++)t.update(i/60,grounded(0),.08);
  assert.equal(live(t).length,2);
  assert.equal(slots[0].at,0);
  assert.equal(slots[1].at,0);
  assert.ok(live(t).every(c=>c.weight===1));
  assert.equal(t.contacts,slots);
});

test('distance-spaced and alternating placements do not depend on render cadence',()=>{
  const run=frames=>{
    const t=new GrassFootprints();
    for(let i=0;i<=frames;i++)t.update(i/frames,grounded(i/frames*2),.08);
    return t;
  };
  const slow=run(20),fast=run(100);
  for(let i=0;i<GRASS_CONTACTS;i++){
    const a=slow.contacts[i],b=fast.contacts[i];
    for(const key of ['x','z','y','dx','dz','at'])close(a[key],b[key]);
    assert.ok(a.x<=2+1e-7);
    close(Math.hypot(a.dx,a.dz),1);
  }
  for(let i=0;i<GRASS_CONTACTS-1;i++){
    close(fast.contacts[i].x-fast.contacts[i+1].x,GRASS_STRIDE);
    close(fast.contacts[i].z,-fast.contacts[i+1].z);
  }
  assert.equal(fast.contacts.length,GRASS_CONTACTS);
});

test('a planted sole recovers after release even after a long stand, without a new stamp in the air',()=>{
  const t=new GrassFootprints();
  t.update(1,grounded(1,2),.08);
  t.update(11,grounded(1,2),.08);
  t.update(11+GRASS_RECOVERY/2,undefined,.08);
  close(t.contacts[0].weight,.5);
  close(t.contacts[1].weight,.5);
  assert.equal(t.contacts[0].at,1);
  t.update(11+GRASS_RECOVERY+.01,undefined,.08);
  assert.equal(live(t).length,0);
});

test('teleports, new floors, long motion gaps and rewind never bridge a stale trail',()=>{
  const t=new GrassFootprints();
  t.update(0,grounded(0),.08);
  t.update(.1,grounded(1),.08);
  t.update(.2,grounded(20),.08);
  assert.equal(live(t).length,2);
  assert.ok(live(t).every(c=>Math.abs(c.x-20)<.1));
  t.update(.3,grounded(20.1),2);
  assert.equal(live(t).length,2);
  assert.ok(live(t).every(c=>c.y===2));
  t.update(2,grounded(21),2);
  assert.equal(live(t).length,2);
  assert.ok(live(t).every(c=>Math.abs(c.x-21)<.1));
  t.update(.5,undefined,2);
  assert.equal(live(t).length,0);
});

test('no movement interpolation through missing or non-finite support, fixed memory under long travel',()=>{
  const t=new GrassFootprints();
  t.update(0,grounded(0),.08);
  t.update(.1,undefined,.08);
  t.update(.2,grounded(2),.08);
  assert.ok(live(t).every(c=>Math.abs(c.x)<.1||Math.abs(c.x-2)<.1));
  t.update(.3,{x:NaN,z:0},.08);
  t.update(.4,grounded(2),NaN);
  assert.ok(t.contacts.every(c=>Number.isFinite(c.x+c.z+c.y+c.weight)));
  t.update(NaN,grounded(3),.08);
  assert.equal(live(t).length,0);
  const slots=t.contacts;
  for(let i=0;i<5000;i++)t.update(i/60,grounded(i*.05),.08);
  assert.equal(t.contacts,slots);
  assert.equal(slots.length,GRASS_CONTACTS);
  assert.ok(slots.every(c=>c.weight>=0&&c.weight<=1&&Number.isFinite(c.x+c.z+c.y)));
});
