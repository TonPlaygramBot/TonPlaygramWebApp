import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../webapp/package.json',import.meta.url)),T=require('three'),{transformSync}=require('esbuild');
const root=new URL('../webapp/src/games/tirana-environment/',import.meta.url);
const lighting=readFileSync(new URL('UrbanLighting.ts',root),'utf8'),scan=readFileSync(new URL('streetLampPaintScan.ts',root),'utf8');
const getKit=(source)=>new Function('T',transformSync(source.slice(source.indexOf('function lampMetalwork'),source.indexOf('import {AerialStreetLights}')).replace(/import \{finishStreetLampPaint\}[^\n]+/,'')+'\nreturn lampMetalwork;', {loader:'ts'}).code)(T);
const kit=getKit(lighting),finish=new Function('T',transformSync(scan.replace(/import[^\n]+\n/,'').replace('export function','function')+'\nreturn finishStreetLampPaint;', {loader:'ts'}).code)(T);
function digest(b){return createHash('sha256').update(new Uint8Array(b.buffer,b.byteOffset,b.byteLength)).digest('hex');}
test('exact photometric packed source, one sampler, stable bright zinc',()=>{
 const m=new T.MeshStandardMaterial({vertexColors:true,metalness:.5,roughness:.47}),tex=finish(m);
 assert.equal(tex.image.width,64);assert.equal(tex.image.height,32);assert.equal(tex.image.data.length,8192);assert.equal(digest(tex.image.data),'916debea5f4f2db7c7e5663c61bb086a587894d8d2d5b71ed03570312cdf94ee');
 assert.equal(tex.wrapS,T.MirroredRepeatWrapping);assert.equal(tex.wrapT,T.MirroredRepeatWrapping);assert.equal(tex.colorSpace,T.NoColorSpace);assert.equal(tex.generateMipmaps,true);
 assert.equal(m.map,tex);assert.equal(m.roughness,.47);assert.equal(m.metalness,.5);assert.equal(m.customProgramCacheKey(),'tirana-streetlamp-graphite-paint-v1');
 const shader={...T.ShaderLib.standard};m.onBeforeCompile(shader,{});
 assert.ok(shader.fragmentShader.includes('float lampCoat=1.-step(.16,vColor.r)'));assert.ok(shader.fragmentShader.includes('lampCoat*lampPaint.r*.36'));assert.ok(shader.fragmentShader.includes('lampCoat*lampPaint.g*.22'));assert.ok(shader.fragmentShader.includes('mix(metalnessFactor,.14,lampCoat)'));
 tex.dispose();m.dispose();
});
test('existing close kits preserve counts, finite UVs, graphite and zinc separations',()=>{
 for(const [base,vertices,triangles] of [[true,600,360],[false,598,464]]){
  const g=kit(base);assert.equal(g.attributes.position.count,vertices);assert.equal(g.index.count/3,triangles);assert.equal(g.attributes.uv.count,vertices);
  assert.ok(g.attributes.uv.array.every(Number.isFinite));
  const ranges=[[],[]];for(let i=0;i<vertices;i++){const r=g.attributes.color.getX(i);ranges[r<.16?0:1].push(r);}
  assert.ok(ranges.every(r=>r.length>0));assert.ok(Math.max(...ranges[0])<.16);assert.ok(Math.min(...ranges[1])>=.16);
  // Original 5d8558f kit positions/normals/colors/indices, bit-for-bit.
  const old=base?['8bbffe31a48b305b3bcfe7c432d9a6ca1c5d4b4148da73c0efcedf5a6387f68c','8ced15b2d2bbf8b8e2b78aefba8320c4db3c9f995e1b418f632430f8ac3001a4','5f33fecb7e4da33e98fe1ee1a27f6852370e9533d966ce2a9fe1ed9f8e5e9c56','cd85599c1f2e9d296d1d3031e0e70029f68875847c80beb3280628f75efe3e19']:['b600de542e9713719ac641d752822e75cc244a42e67284ea1199154f467ab0e5','b908d28ad05dd6e75b26b825f5ae409efd150c70f30a1ea364187b7184d21d1c','cd8748e19de6381dc98d18f4cf51503faf9efdf2bbc479d9b92f9fe888f63a56','f1605caf3053730dc880b8e86187c9e603eb53fcc57479fea9fd23a2bc5b2bbe'];
  assert.deepEqual(['position','normal','color'].map(k=>digest(g.attributes[k].array)).concat(digest(g.index.array)),old);
  g.dispose();
 }
});
test('existing production budgets, bulb optics, one owner and disposal stay intact',()=>{
 for(const s of ['new T.InstancedMesh(lampMetalwork(true),this.trimMetal,32)','new T.InstancedMesh(lampMetalwork(false),this.trimMetal,32)','const detail=battery?48:90,limit=battery?12:32','finishStreetLampLens(this.bulb)','this.trimScan.dispose();this.trimMetal.dispose()'])assert.ok(lighting.includes(s));
 assert.equal(lighting.match(/finishStreetLampPaint\(this\.trimMetal\)/g)?.length,1);
});
