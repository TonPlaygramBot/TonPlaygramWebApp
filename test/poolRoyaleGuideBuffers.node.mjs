import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { WebGLAttributes } from '../webapp/node_modules/three/src/renderers/webgl/WebGLAttributes.js';
import { createPoolGuideSegmentGeometry, updatePoolGuideSegment } from '../webapp/src/pages/Games/poolRoyaleGuideBuffers.js';

const vector = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);

test('Pool guide endpoints, bounds and line distances equal the locked Three baseline exactly', () => {
  for (const distances of [false,true]) {
    const baseline = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial());
    const guide = createPoolGuideSegmentGeometry(distances);
    for (let i=0;i<2048;i++) {
      const a = vector(Math.sin(i*.17)*14, .125, Math.cos(i*.53)*9);
      const b = i%11===0 ? a.clone() : vector(Math.cos(i*.123)*21, .125, Math.sin(i*.67)*11);
      baseline.geometry.setFromPoints([a,b]);
      baseline.geometry.computeBoundingSphere();
      if (distances) baseline.computeLineDistances();
      updatePoolGuideSegment(guide,a,b);
      assert.deepEqual(guide.attributes.position.array, baseline.geometry.attributes.position.array);
      assert.deepEqual(guide.boundingSphere, baseline.geometry.boundingSphere);
      if (distances) assert.deepEqual(guide.attributes.lineDistance.array, baseline.geometry.attributes.lineDistance.array);
      else assert.equal(guide.getAttribute('lineDistance'), undefined);
    }
    guide.dispose();
    baseline.geometry.dispose();
    baseline.material.dispose();
  }
});

test('stationary and sub-Float32-epsilon guides do not dirty an uploaded attribute', () => {
  const guide = createPoolGuideSegmentGeometry(true);
  const start = vector(1, .125, 2), end = vector(3, .125, 5);
  const position = guide.attributes.position, distance = guide.attributes.lineDistance;
  updatePoolGuideSegment(guide,start,end);
  const version = position.version, lineVersion = distance.version, bounds = guide.boundingSphere;
  for(let i=0;i<1000;i++) updatePoolGuideSegment(guide,vector(1+1e-10,.125,2),end);
  assert.equal(position.version,version);
  assert.equal(distance.version,lineVersion);
  assert.equal(guide.boundingSphere,bounds);
  updatePoolGuideSegment(guide,start,vector(3.1,.125,5));
  assert.equal(position.version,version+1);
  assert.equal(distance.version,lineVersion+1);
  assert.equal(guide.attributes.position,position);
  assert.equal(guide.attributes.lineDistance,distance);
});

test('locked Three WebGLAttributes allocates only nine guide buffers for 1,200 changing frames', () => {
  // Exercise the actual Three renderer attribute implementation; the GL calls
  // are recorded by a small test double rather than claiming a handset profile.
  function recorder(){
    const count={create:0,data:0,sub:0,remove:0,bytes:0};
    const gl={FLOAT:5126,ARRAY_BUFFER:34962,
      createBuffer(){count.create++;return {};},bindBuffer(){},
      bufferData(_,array){count.data++;count.bytes+=array.byteLength;},
      bufferSubData(){count.sub++;},deleteBuffer(){count.remove++;}
    };
    const attributes=WebGLAttributes(gl);
    return {count,upload:g=>Object.values(g.attributes).forEach(a=>attributes.update(a,gl.ARRAY_BUFFER)),
      remove:g=>Object.values(g.attributes).forEach(a=>attributes.remove(a))};
  }
  const frames=1200;
  for(const optimized of [false,true]){
    const gl=recorder();
    const lines=Array.from({length:7},(_,i)=>new THREE.Line(
      optimized?createPoolGuideSegmentGeometry(i===2||i===5):new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial()));
    for(let i=0;i<frames;i++) for(let j=0;j<lines.length;j++){
      const line=lines[j],a=vector(i*.0007,.125,j*.01),b=vector(3+i*.0002,.125,5-j*.002);
      if(optimized)updatePoolGuideSegment(line.geometry,a,b);
      else{line.geometry.setFromPoints([a,b]);line.geometry.computeBoundingSphere();if(j===2||j===5)line.computeLineDistances();}
      gl.upload(line.geometry);
    }
    assert.equal(gl.count.create,optimized?9:frames*9);
    assert.equal(gl.count.data,optimized?9:frames*9);
    assert.ok(optimized?gl.count.sub>0:gl.count.sub===0);
    const created=gl.count.create, writes=gl.count.sub;
    // Freeze the endpoints after the last move; no new buffers or uploads.
    if(optimized)for(let j=0;j<lines.length;j++){
      updatePoolGuideSegment(lines[j].geometry,vector((frames-1)*.0007,.125,j*.01),vector(3+(frames-1)*.0002,.125,5-j*.002));
      gl.upload(lines[j].geometry);
      assert.equal(gl.count.create,created);assert.equal(gl.count.sub,writes);
    }
    lines.forEach(line=>{gl.remove(line.geometry);line.geometry.dispose();line.material.dispose();});
    assert.equal(gl.count.remove,9);
  }
});

test('both the live and remote Pool branches use persistent segments, while replay stays variable-length', () => {
  const src = readFileSync(new URL('../webapp/src/pages/Games/PoolRoyale.jsx',import.meta.url),'utf8');
  for(const geom of ['aimGeom','aimPowerGeom','cueAfterGeom','cueAfterPowerGeom','tickGeom','targetGeom','targetPowerGeom']){
    assert.match(src,new RegExp('const '+geom+' = createPoolGuideSegmentGeometry'));
    assert.doesNotMatch(src,new RegExp(geom+'\\.setFromPoints'));
  }
  assert.equal([...src.matchAll(/updatePoolGuideSegment\(aimGeom,/g)].length,2);
  assert.equal([...src.matchAll(/updatePoolGuideSegment\(targetGeom,/g)].length,6);
  assert.doesNotMatch(src,/cueAfter\.computeLineDistances|target\.computeLineDistances/);
  assert.match(src,/replayTrail\.geometry\.setFromPoints\(points\)/);
});
