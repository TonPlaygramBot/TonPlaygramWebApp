import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

// Exact production ParkFurniture and BenchKits; synthetic neutral seat IDs
// and flat support only, so the lifecycle test has no mapped placements.
const virtual={
 '../tirana-street-detail/roadDetailCore.mjs':'export const ribbonExclusion=()=>()=>false;',
 '../tirana-street-life/streetModels.mjs':'export const nearbyIndex=rows=>(v,r,c)=>rows.map(p=>({p,d:Math.hypot(p.x-v.x,p.z-v.z)})).filter(o=>o.d<r).sort((a,b)=>a.d-b.d).slice(0,c).map(o=>o.p);',
 './BenchSupport':'export class BenchSupport{base=0;drop=new Float32Array(4);sample(){}}',
 './benchSites.mjs':'export const BENCHES=[[11,0,0,0,165,0,0],[12,3,0,0,165,4,0],[13,6,0,0,165,2,0]];'
};
const {outputFiles}=await build({
 stdin:{contents:`export * as T from 'three';export {ParkFurniture} from './ParkFurniture';export {benchSurface,benchDepth,supportShader,BENCH_SCAN_URL} from './BenchSurface';`,resolveDir:new URL('../webapp/src/games/tirana-neighbourhood/',import.meta.url).pathname},
 bundle:true,write:false,platform:'node',format:'esm',
 plugins:[{name:'neutral-fixture',setup(b){b.onResolve({filter:/.*/},args=>Object.hasOwn(virtual,args.path)?{path:args.path,namespace:'fixture'}:null);b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:virtual[args.path],loader:'js'}));}}]
});
const {T,ParkFurniture,benchSurface,benchDepth,supportShader,BENCH_SCAN_URL}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const scanId='tirana-bench-surface-v3-cc0-scan',baseId='tirana-bench-surface-v2-stone';
const materials=p=>p.group.children.map(m=>[m.name,m.material.customProgramCacheKey()]);
const geometryState=p=>p.group.children.map(m=>({name:m.name,geometry:m.geometry.uuid,count:m.count,matrix:Array.from(m.instanceMatrix.array),drops:Array.from(m.geometry.getAttribute('benchDrop').array)}));
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
let loadOrig=T.TextureLoader.prototype.loadAsync, imageOrig=globalThis.Image;

test('source scan packed PNG exact bytes, four-channel 512px dimensions and correct local URL',()=>{
 const bytes=fs.readFileSync(new URL('../webapp/public'+BENCH_SCAN_URL,import.meta.url));
 assert.equal(bytes.length,802083);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'8ce20f1944fa200dfc54c83279d825fcdd5348ad28ae8fde5788f1f9d584e0fc');
 assert.equal(bytes.readUInt32BE(16),512);assert.equal(bytes.readUInt32BE(20),512);assert.equal(bytes[25],6);
});

test('optional scan changes only the scan material, with original fallback and depth shader intact',()=>{
 const texture=new T.Texture(), original=benchSurface(), scanned=benchSurface(texture),depth=benchDepth();
 const shader=()=>({vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}});
 const a=shader(),b=shader(),d={vertexShader:T.ShaderLib.depth.vertexShader};
 original.onBeforeCompile(a,{});scanned.onBeforeCompile(b,{});depth.onBeforeCompile(d,{});
 assert.equal(original.customProgramCacheKey(),baseId);assert.equal(scanned.customProgramCacheKey(),scanId);
 assert.equal(a.vertexShader,b.vertexShader);assert.equal(d.vertexShader,supportShader(T.ShaderLib.depth.vertexShader));
 assert.equal(a.uniforms.uBenchScan,undefined);assert.equal(b.uniforms.uBenchScan.value,texture);
 assert.doesNotMatch(a.fragmentShader,/uBenchScan/);assert.match(b.fragmentShader,/nearBench>.001/);
 const stone=s=>s.fragmentShader.slice(s.fragmentShader.indexOf('if(vSeat.w>1.5 && vSeat.w<2.5)'),s.fragmentShader.indexOf('}else if(vSeat.w>.5 && vSeat.w<1.5)'));
 assert.equal(stone(a),stone(b));
 original.dispose();scanned.dispose();depth.dispose();texture.dispose();
});

test('real ParkFurniture lazy local scan lifecycle: near only, nonbattery, shape/slots unchanged, stone untouched',async()=>{
 globalThis.Image=class{};
 let calls=0,resolve,disposed=0;
 const texture=new T.Texture();texture.addEventListener('dispose',()=>disposed++);
 T.TextureLoader.prototype.loadAsync=url=>{calls++;assert.equal(url,BENCH_SCAN_URL);return new Promise(r=>resolve=r);};
 const p=new ParkFurniture();
 try{
  p.update({x:50,z:0},false);assert.equal(calls,0);
  p.update({x:0,z:0},true);assert.equal(calls,0);
  p.update({x:0,z:0},false);assert.equal(calls,1);
  const before=geometryState(p),seats=structuredClone(p.seats);
  assert.ok(materials(p).every(([_,id])=>id===baseId));
  resolve(texture);await flush();
  assert.deepEqual(materials(p).sort(),[['Mapped bench · metal',scanId],['Mapped bench · stone',baseId],['Mapped bench · timber',scanId]]);
  assert.deepEqual(geometryState(p),before);assert.deepEqual(p.seats,seats);
  assert.equal(texture.colorSpace,T.NoColorSpace);assert.equal(texture.wrapS,T.RepeatWrapping);
  p.update({x:0,z:0},true);assert.ok(materials(p).every(([_,id])=>id===baseId));
  p.update({x:0,z:0},false);assert.equal(calls,1);assert.equal(materials(p).filter(([_,id])=>id===scanId).length,2);
  p.dispose();assert.equal(disposed,1);assert.equal(p.group.children.length,0);
 }finally{p.dispose();globalThis.Image=imageOrig;T.TextureLoader.prototype.loadAsync=loadOrig;}
});

test('offline rejection stays procedural and a late success after disposal frees its texture',async()=>{
 globalThis.Image=class{};
 let calls=0,resolve,disposed=0;
 T.TextureLoader.prototype.loadAsync=()=>{calls++;return Promise.reject(new Error('fixture offline'));};
 const p=new ParkFurniture();p.update({x:0,z:0},false);await flush();p.update({x:1,z:0},false);assert.equal(calls,1);assert.ok(materials(p).every(([_,id])=>id===baseId));p.dispose();
 const texture=new T.Texture();texture.addEventListener('dispose',()=>disposed++);
 T.TextureLoader.prototype.loadAsync=()=>new Promise(r=>resolve=r);
 const q=new ParkFurniture();q.update({x:0,z:0},false);q.dispose();resolve(texture);await flush();assert.equal(disposed,1);
 globalThis.Image=imageOrig;T.TextureLoader.prototype.loadAsync=loadOrig;
});
