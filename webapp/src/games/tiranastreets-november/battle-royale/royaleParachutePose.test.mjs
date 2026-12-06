import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {isRoyaleCanopy,royaleParachuteGrip,royaleParachuteCameraRadius} from './royaleParachutePose.mjs';

test('parachute presentation is confined to active local Battle Royale glide',()=>{
 assert.equal(isRoyaleCanopy('royale-local-3d',true),true);
 for(const mode of ['solo','online','racing',undefined])assert.equal(isRoyaleCanopy(mode,true),false);
 assert.equal(isRoyaleCanopy('royale-local-3d',false),false);
});
test('neutral handles are mirrored; left/right steering only pulls the corresponding handle',()=>{
 const l=royaleParachuteGrip('left'),r=royaleParachuteGrip('right');
 assert.equal(l.x,-r.x);assert.equal(l.z,r.z);assert.equal(l.y,r.y);
 assert.ok(royaleParachuteGrip('left',-1,0).y<l.y);
 assert.deepEqual(royaleParachuteGrip('right',-1,0),r);
 assert.ok(royaleParachuteGrip('right',1,0).y<r.y);
 assert.deepEqual(royaleParachuteGrip('left',1,0),l);
 for(const side of ['left','right']){
  assert.ok(royaleParachuteGrip(side,0,1).y<royaleParachuteGrip(side).y);
  assert.deepEqual(royaleParachuteGrip(side,NaN,Infinity),royaleParachuteGrip(side));
 }
});
test('portrait camera adapts to FOV without changing normal walking camera settings',()=>{
 assert.ok(royaleParachuteCameraRadius(.46,60)>royaleParachuteCameraRadius(.46,74));
 assert.ok(royaleParachuteCameraRadius(.46,74)>royaleParachuteCameraRadius(1.77,74));
});
test('checked-in canopy fits compact, self-contained original Blender glTF budget',()=>{
 const bytes=readFileSync(new URL('../../../../public/assets/tirana-streets/battle-royale/royale-canopy.glb',import.meta.url));
 assert.equal(bytes.readUInt32LE(0),0x46546c67);
 assert.equal(bytes.readUInt32LE(4),2);
 assert.equal(bytes.readUInt32LE(8),bytes.length);
 assert.ok(bytes.length<64*1024);
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 assert.match(gltf.asset.generator,/Blender/);
 assert.equal(gltf.meshes.length,1);
 const primitives=gltf.meshes[0].primitives;
 assert.equal(primitives.length,5);
 assert.ok(primitives.reduce((n,primitive)=>n+gltf.accessors[primitive.indices].count/3,0)<1900);
 assert.ok(gltf.buffers.every(b=>!b.uri));
 assert.equal(gltf.images?.length??0,0);
});
