import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const result=await build({stdin:{contents:"export {buildCompetitionTable} from './competitionTable'; export {instanceCompetitionEquipment} from './equipmentInstances'; export * as T from 'three';",resolveDir:fileURLToPath(new URL('../webapp/src/games/tabletennis/',import.meta.url))},bundle:true,write:false,platform:'node',format:'esm'});
const {buildCompetitionTable,instanceCompetitionEquipment,T}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
test('filtered WebGL weave retains the real competition envelope and one net draw',()=>{
 const old=buildCompetitionTable(),modern=buildCompetitionTable(true);
 const a=old.getObjectByName('Competition net weave'),b=modern.getObjectByName(a.name);
 assert.equal(a.geometry.index.count/3,346);
 assert.equal(b.geometry.index.count/3,2);
 assert.equal(a.material.transparent,false);
 assert.equal(b.material.transparent,true);
 assert.equal(b.material.depthWrite,false);
 assert.equal(b.material.depthTest,true);
 assert.equal(b.material.forceSinglePass,true);
 assert.equal(b.material.side,T.DoubleSide);
 assert.equal(b.receiveShadow,a.receiveShadow);
 assert.equal(b.castShadow,a.castShadow);
 assert.equal(b.material.color.getHex(),a.material.color.getHex());
 assert.equal(b.material.roughness,a.material.roughness);
 const bounds=o=>new T.Box3().setFromObject(o,true);
 const x=bounds(a),y=bounds(b);
 for(const axis of ['x','y'])for(const end of ['min','max'])assert.ok(Math.abs(x[end][axis]-y[end][axis])<1e-6);
 assert.equal(b.position.z,0); // centred inside the old +/- 0.25 mm ribbons
 for(const mesh of old.children.filter(m=>m!==a)){
  const j=old.children.indexOf(mesh),next=modern.children[j];
  assert.equal(mesh.name,next.name);
  assert.deepEqual(mesh.position.toArray(),next.position.toArray());
  assert.deepEqual(mesh.geometry.attributes.position.array,next.geometry.attributes.position.array);
 }
 const shader={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <alphamap_fragment>'};
 b.material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/vTTNetUv = uv;/);
 assert.match(shader.fragmentShader,/fwidth\(cell\)/);
 assert.match(shader.fragmentShader,/coverage\.x\+coverage\.y-coverage\.x\*coverage\.y/);
 assert.equal(shader.uniforms.ttNetCells.value.x+shader.uniforms.ttNetCells.value.y,175);
 const size=b.geometry.parameters;
 assert.ok(Math.abs(shader.uniforms.ttNetFibre.value.x*size.width/shader.uniforms.ttNetCells.value.x-.001)<1e-8);
 assert.ok(Math.abs(shader.uniforms.ttNetFibre.value.y*size.height/shader.uniforms.ttNetCells.value.y-.001)<1e-8);
 for(const v of Object.values(b.material))assert.ok(!v?.isTexture);
 instanceCompetitionEquipment(old);instanceCompetitionEquipment(modern);
 assert.equal(old.children.length,modern.children.length);
 assert.ok(!(modern.getObjectByName(a.name) instanceof T.InstancedMesh));
});
test('periodic integral exactly matches explicit stripe overlap across mobile subpixel footprints',()=>{
 const integral=(t,w)=>{const s=t+.5*w;return Math.floor(s)*w+Math.min(s-Math.floor(s),w)};
 let checked=0;
 for(const n of [13,140,163])for(const w of [.088,.091,.095])for(const footprint of [.0001,.01,.1,.3,.7,1,2.7,5,10])for(let i=0;i<=500;i++){
  const t=(n+.3)*i/500-.15,size=Math.max(footprint,.0001),lo=Math.max(.5,Math.min(n-.5,t-.5*size)),hi=Math.max(.5,Math.min(n-.5,t+.5*size));
  const filtered=Math.max(0,Math.min(1,(integral(hi,w)-integral(lo,w))/size));
  let exact=0;
  for(let j=1;j<n;j++)exact+=Math.max(0,Math.min(hi,j+w/2)-Math.max(lo,j-w/2));
  assert.ok(Math.abs(filtered-Math.max(0,Math.min(1,exact/size)))<3e-11);
  checked++;
 }
 assert.equal(checked,40581);
});
