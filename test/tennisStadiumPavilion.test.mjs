import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`export * as THREE from 'three'; export {buildStadium} from './stadium';`,
    resolveDir:new URL('../webapp/src/games/tennis/',import.meta.url).pathname},
  bundle:true,write:false,platform:'node',format:'esm'
});
const {THREE,buildStadium}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

// Geometry/asset ownership regression only; actual canvas appearance is
// separately captured in browser QA using the real 2D and WebGL contexts.
const gradient={addColorStop(){}};
const context=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},
 {get(t,k){return k in t?t[k]:(()=>{});}});
const oldDocument=globalThis.document;
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context})};
const gather=low=>{
 const parent=new THREE.Group(),result=buildStadium(parent,low),records=[];
 let meshes=0,instances=0,triangles=0,casters=0;
 const textures=new Set(),geometries=new Set();
 result.group.updateMatrixWorld(true);
 result.group.traverse(o=>{
  // Spectators are shared and tested by their own system; exclude their
  // descendants so unrelated asset upgrades cannot invalidate venue budgets.
  for(let a=o;a;a=a.parent)if(a===result.fans?.group)return;
  if(!o.isMesh||!o.geometry)return;
  const count=o.isInstancedMesh?o.count:1;
  meshes++;instances+=count;triangles+=Math.floor((o.geometry.index?.count??o.geometry.attributes.position.count)/3)*count;
  if(o.castShadow)casters+=count;
  geometries.add(o.geometry);
  for(const mat of Array.isArray(o.material)?o.material:[o.material])
    for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
  if(o.isInstancedMesh){
    const matrix=new THREE.Matrix4();
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);const p=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();matrix.decompose(p,q,scale);
      records.push({p:p.toArray(),scale:scale.toArray(),color:o.material.color?.getHex(),metalness:o.material.metalness});
    }
  }
 });
 return {meshes,instances,triangles,casters,geometries:geometries.size,
  dims:[...textures].map(t=>[t.image?.width,t.image?.height]).sort((a,b)=>a[0]-b[0]),
  records,ends:result.ends,enclosures:result.enclosures,board:result.board};
};
try{
 const high=gather(false),low=gather(true);
 test('actual pavilion geometry: 122 fitted dielectric panes, 84 thin LED faces and no shadow caster',()=>{
  const panes=high.records.filter(r=>r.color===0x385a62||r.color===0x7a6752);
  assert.equal(panes.length,122);
  for(const p of panes){
    assert.ok(p.scale[0]>.14&&p.scale[0]<=.860001);
    assert.ok(Math.abs(p.scale[1]-1.51)<1e-6);
    assert.ok(Math.abs(p.scale[2]-.035)<1e-6);
    assert.equal(p.metalness,0);
  }
  const leds=high.records.filter(r=>Math.abs(r.scale[0]-.31)<1e-6&&Math.abs(r.scale[1]-.32)<1e-6&&Math.abs(r.scale[2]-.035)<1e-6);
  assert.equal(leds.length,84);assert.equal(high.casters,0);
 });
 test('high and low stadium budgets retain original geometry/texture allocations and low mesh counts',()=>{
  assert.deepEqual(high.dims,[[1024,256],[2048,512],[2048,128]]);
  assert.equal(high.geometries,6);assert.equal(high.meshes,48);assert.equal(high.triangles,33520);
  assert.deepEqual(low.dims,[[2048,128]]);
  assert.equal(low.geometries,3);assert.equal(low.meshes,25);assert.equal(low.instances,1184);assert.equal(low.triangles,14188);assert.equal(low.casters,0);
 });
 test('near-end cutaway group placement and scoreboard preserve existing runtime contract',()=>{
  for(const s of [high,low]){
    assert.deepEqual(s.ends.map(g=>g.position.toArray()),[[0,0,-20],[0,0,20]]);
    assert.deepEqual(s.ends.map(g=>g.rotation.y),[Math.PI,0]);
    assert.equal(s.enclosures.length,2);
  }
  assert.ok(high.board);assert.equal(low.board,null);
 });
}finally{globalThis.document=oldDocument;}
