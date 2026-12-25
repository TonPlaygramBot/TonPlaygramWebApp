import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import {build} from 'esbuild';
import {decodeTreeBarkScan} from '../webapp/src/games/tirana-street-life/treeBarkScan.mjs';

const source=new URL('../webapp/src/games/tirana-street-life/MatureTreeLayer.ts',import.meta.url);
const content=fs.readFileSync(source,'utf8');
const hashline=content.split('\n').find(line=>line.startsWith('const hash='));
const body=content.slice(content.indexOf('function treeWood('));
// Extract the actual production material/geometry code for a neutral test;
// no tree registry, location data, or simulation imports are evaluated.
const {outputFiles}=await build({
 stdin:{contents:`import * as T from 'three';import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';import {foldLeafCards} from './leafCardShape';import {decodeTreeBarkScan} from './treeBarkScan.mjs';${hashline}\n${body}\nexport {barkGrain,barkSurfaceNormal,treeGeometry,T};`,
 resolveDir:new URL('.',source).pathname,loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'
});
const {barkGrain,barkSurfaceNormal,treeGeometry,T}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

test('packed measured CC0 source data has exact size/hash, feathered sides and normalized signed channels',()=>{
 const a=decodeTreeBarkScan();assert.equal(a.length,64*128*3);
 assert.equal(createHash('sha256').update(a).digest('hex'),'a73a7042733f2d3bdcad74bdf8a33670f86f129be9f01c6bda21c8d9aa60aa61');
 for(let y=0;y<128;y++)for(let x=0;x<64;x++){
   const i=3*(y*64+x);
   if(x===0||x===63||y===0||y===127)assert.deepEqual(Array.from(a.slice(i,i+3)),[128,128,128]);
 }
 assert.ok(Math.max(...a)>210);assert.ok(Math.min(...a)<50);
});

test('actual shared bark and near normal keep exact 64 × 128 RGBA allocations, repeat/mips and positive unit normals',()=>{
 const bark=barkGrain(),normal=barkSurfaceNormal(bark);
 try{
   for(const tex of [bark,normal]){
    assert.equal(tex.image.width,64);assert.equal(tex.image.height,128);assert.equal(tex.image.data.byteLength,32768);
    assert.equal(tex.wrapS,T.RepeatWrapping);assert.equal(tex.wrapT,T.RepeatWrapping);
    assert.equal(tex.generateMipmaps,true);assert.equal(tex.minFilter,T.LinearMipmapLinearFilter);assert.equal(tex.magFilter,T.LinearFilter);
    for(let i=3;i<tex.image.data.length;i+=4)assert.equal(tex.image.data[i],255);
   }
   for(let i=0;i<normal.image.data.length;i+=4){
    const [x,y,z]=[0,1,2].map(j=>normal.image.data[i+j]/127.5-1);
    assert.ok(z>0);assert.ok(Math.abs(Math.hypot(x,y,z)-1)<.008);
   }
   assert.equal(normal.colorSpace,T.NoColorSpace);
 }finally{bark.dispose();normal.dispose();}
});

test('existing upright and column mesh budgets, source grain integration and foliage ownership stay unchanged',()=>{
 for(const [shape,expected] of [['upright',[532,612]],['column',[448,504]]]){
   const g=treeGeometry(shape,true,true);
   assert.deepEqual([g.wood.index.count/3,g.leaves.index.count/3],expected);
   assert.ok(g.wood.getAttribute('uv').count>0);
   g.wood.dispose();g.leaves.dispose();
 }
 assert.match(content,/this\.plane=new ImportedTreeLayer\(/);
 assert.match(content,/woodDetail\.normalMap=this\.barkNormal/);
 assert.match(content,/new T\.InstancedMesh\(geometry\.wood,detail\?woodDetail:wood,capacity\)/);
 assert.match(content,/this\.barkNormal\?\.dispose\(\);this\.bark\.dispose\(\)/);
 assert.doesNotMatch(content,/loadAsync\([^\n]*bark_platanus/);
});
