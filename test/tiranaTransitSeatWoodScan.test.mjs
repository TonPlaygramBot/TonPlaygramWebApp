import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../webapp/package.json',import.meta.url)),T=require('three'),{transformSync}=require('esbuild');
const src=new URL('../webapp/src/games/tirana-street-life/',import.meta.url);
const raw=file=>readFileSync(new URL(file,src),'utf8');
const code=raw('transitSeatWoodScan.ts').replace(/^import.*\n/,'').replace('export function','function');
const scan=new Function('T',transformSync(code+'\nreturn transitSeatWoodScan;', {loader:'ts'}).code)(T);
const production=raw('TransitFinish.ts').replace(/^import.*\n/gm,'').replace('export const','const').replace('export function','function');
const {finish,transitFinish}=new Function('T','transitSeatWoodScan',transformSync(production+'\nreturn {finish,transitFinish};',{loader:'ts'}).code)(T,scan);
test('official derived packed scan exact bytes, correct sampling and mip settings',()=>{
 const tex=scan();
 assert.equal(tex.image.width,128);assert.equal(tex.image.height,64);assert.equal(tex.image.data.length,32768);
 assert.equal(createHash('sha256').update(tex.image.data).digest('hex'),'88b72474d1978a3f56c09a5a291f6e43ef88d9a0720f4951d1bbc8dbda7dd6a1');
 assert.equal(tex.colorSpace,T.NoColorSpace);assert.equal(tex.wrapS,T.RepeatWrapping);assert.equal(tex.wrapT,T.RepeatWrapping);assert.equal(tex.generateMipmaps,true);
 tex.dispose();
});
test('both actual finish owners keep all original tags/mesh transforms and only slat shader branch changes',()=>{
 assert.deepEqual(finish,{plain:0,deck:1,bed:2,slat:3,bin:4,foot:5,lamp:6});
 for(const shelterLamps of [false,true]){
  const g=new T.BoxGeometry(),base=new T.MeshStandardMaterial({roughness:.65,metalness:.18});const mesh=new T.InstancedMesh(g,base,10);
  const matrix=new T.Matrix4().makeTranslation(2,3,4);mesh.setMatrixAt(0,matrix);
  const before=mesh.instanceMatrix.array.slice(),beforePosition=g.attributes.position.array.slice(),beforeIndex=g.index.array.slice();
  const pair=transitFinish(mesh,base,{shelterLamps});
  assert.equal(pair.tags.count,10);assert.equal(pair.tags.array.BYTES_PER_ELEMENT,1);assert.equal(mesh.material,pair.material);assert.notEqual(base,pair.material);
  assert.deepEqual(mesh.instanceMatrix.array,before);assert.deepEqual(g.attributes.position.array,beforePosition);assert.deepEqual(g.index.array,beforeIndex);
  assert.equal(pair.material.roughness,.65);assert.equal(pair.material.metalness,.18);
  assert.equal(pair.material.userData.environmentLight,shelterLamps?'street':undefined);
  if(shelterLamps){assert.equal(pair.material.userData.nightIntensity,.88);assert.equal(pair.material.emissiveIntensity,0);}
  const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}};
  pair.material.onBeforeCompile(shader,{});
  assert.ok(shader.vertexShader.includes('vFinish=transitFinish;'));assert.ok(shader.fragmentShader.includes('else if(vFinish<3.5)'));assert.ok(shader.fragmentShader.includes('if(detail>0.)wood=texture2D(transitSeatScan'));
  assert.ok(shader.fragmentShader.includes('scannedSeatDetail=detail;'));assert.ok(shader.fragmentShader.includes('metalnessFactor*=1.-scannedSeatDetail'));assert.ok(shader.fragmentShader.includes('float bolt=length'));assert.ok(shader.fragmentShader.includes('deck && top?5.:3.'));
  assert.equal(shader.fragmentShader.includes('totalEmissiveRadiance *= step(5.5,vFinish);'),shelterLamps);
  let released=0;shader.uniforms.transitSeatScan.value.addEventListener('dispose',()=>released++);
  pair.material.dispose();pair.material.dispose();assert.equal(released,1);
  mesh.dispose();g.dispose();base.dispose();
 }
});
