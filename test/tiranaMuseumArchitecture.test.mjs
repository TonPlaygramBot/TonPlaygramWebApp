import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from '../webapp/node_modules/esbuild/lib/main.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/centralWorld.mjs';
import {buildNativeModel} from '../webapp/src/games/tirana-landmarks/nativeModels.mjs';
import {resolveNativeLandmarks} from '../webapp/src/games/tirana-landmarks/nativeLocations.mjs';
import {nativeLandmarkObstacles} from '../webapp/src/games/tirana-landmarks/nativeCollision.mjs';

const root=new URL('../webapp/',import.meta.url);
const output=await build({
  entryPoints:[new URL('src/games/tirana-landmarks/NativeLandmarkLayer.ts',root).pathname],
  bundle:true,write:false,format:'esm',platform:'node',
  plugins:[{name:'three',setup(b){
    b.onResolve({filter:/^three$/},()=>({path:new URL('node_modules/three/build/three.module.js',root).href,external:true}));
  }}]
});
const {NativeLandmarkLayer}=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].text).toString('base64'));
const site=resolveNativeLandmarks(WORLD).landmarks.find(l=>l.id==='museum');

test('both museum meshes preserve courier and racing bounds and the original material budget',()=>{
  const [near,far]=['near','far'].map(lod=>buildNativeModel('museum',lod));
  assert.deepEqual(near.bounds,{min:[-47,0,-30.5],max:[47,18.625,35.25]});
  assert.deepEqual(far.bounds,{min:[-47,0,-30.5],max:[47,18.625,33.5]});
  assert.ok(near.triangles<6500&&far.triangles<=288);
  assert.equal(near.meshes.length,5);assert.equal(far.meshes.length,5);
  const colors=new Set();
  for(const part of near.meshes){
    for(const [index,tint] of Object.entries(part.tints??{})){
      const i=Number(index)*9;
      assert.ok(i>=0&&i+8<part.positions.length);
      for(let j=i;j<i+9;j+=3){
        const [x,y,z]=part.positions.slice(j,j+3);
        assert.ok(Math.abs(x)<=21&&y>=8.85&&y<=16.56&&z>31.975&&z<32.65);
      }
      colors.add(tint);
    }
  }
  assert.ok(colors.size>20);
});

test('the glazed lobby is recessed behind the six collision piers, with a clear courtyard',()=>{
  const layer=new NativeLandmarkLayer([site]);
  try{
    layer.group.updateMatrixWorld(true);
    const [near]=layer.lods[0].levels.map(({object})=>object);
    const at=(x,y,z,direction)=>new T.Raycaster(new T.Vector3(site.x+x,site.groundY+y,site.z+z),direction)
      .intersectObject(near,true);
    const down=new T.Vector3(0,-1,0),front=new T.Vector3(0,0,-1);
    assert.equal(at(0,26,0,down).length,0);
    const piers=nativeLandmarkObstacles(WORLD).filter(c=>c.landmarkId==='museum'&&c.w<1);
    assert.equal(piers.length,6);
    for(const pier of piers){
      const [hit]=at(pier.x-site.x,2.5,38,front);
      assert.ok(Math.abs(hit.point.z-(pier.z+pier.d/2))<.04);
    }
    for(const x of [-18,-9,0,9,18]){
      const [hit]=at(x+.51,2.5,38,front);
      assert.equal(hit.object.name,'museum:near:glass');
      assert.ok(Math.abs(hit.point.z-(site.z+30.1875))<.002);
    }
    const y=z=>at(0,4,z,down)[0].point.y;
    assert.ok(y(32.45)>y(33.5)&&y(33.5)>y(34.9));
    for(const side of [-1,1]){
      const [hit]=at(side*55,8.7,0,new T.Vector3(-side,0,0));
      assert.equal(hit.object.name,'museum:near:glass');
    }
  }finally{layer.dispose();}
});

test('battery mode preserves the original sun, stone and inscription on a single projection and releases both textures',()=>{
  const layer=new NativeLandmarkLayer([site]),lod=layer.lods[0],camera=new T.PerspectiveCamera();
  const resources=new Set();
  let freed=0;
  layer.group.traverse(o=>{
    if(!o.isMesh)return;
    resources.add(o.material);resources.add(o.geometry);resources.add(o.material.map);
    const {position,color,uv}=o.geometry.attributes;
    assert.equal(color.count,position.count);assert.equal(uv.count,position.count);
    assert.ok(color.normalized&&uv.array.every(Number.isFinite));
  });
  for(const r of resources)r.addEventListener('dispose',()=>freed++);
  try{
    assert.equal([...resources].filter(r=>r.isTexture).length,2);
    camera.position.set(site.x,3,site.z+92);camera.updateMatrixWorld(true);layer.group.updateMatrixWorld(true);
    lod.update(camera);assert.equal(lod.getCurrentLevel(),0);
    layer.setBatteryMode(true);lod.update(camera);assert.equal(lod.getCurrentLevel(),1);
    const {data,width,height}=lod.levels[1].object.children[0].material.map.image;
    assert.ok(data.length<512*1024);
    function rgb(x,y){
      const i=(Math.floor(y*height/20)*width+Math.floor((x+47)*width/94))*4;
      return data[i]*65536+data[i+1]*256+data[i+2];
    }
    assert.equal(rgb(0,13.5),0xe25b30);
    const lintel=new Set(Array.from({length:170},(_,i)=>rgb(i/8-10,7.25)));
    assert.ok(lintel.has(0x343c3b)&&lintel.has(0xeee5d2));
    layer.setBatteryMode(false);lod.update(camera);assert.equal(lod.getCurrentLevel(),0);
  }finally{layer.dispose();layer.dispose();}
  assert.equal(freed,resources.size);
});
