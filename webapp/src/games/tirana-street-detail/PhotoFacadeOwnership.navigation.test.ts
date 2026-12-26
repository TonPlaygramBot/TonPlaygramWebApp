import {it} from 'vitest';
import assert from 'node:assert/strict';
import * as T from 'three';
import {StreetDetailLayer} from './StreetDetailLayer';

// Exercise the real material replacement with neutral synthetic geometry;
// the asynchronous texture loader is deliberately represented by a ready map.
function fixture(owned:boolean,alreadyTextured=false) {
  const root=new T.Group(),geometry=new T.BoxGeometry(4,7,4).translate(0,3.5,0);
  const old=new T.MeshStandardMaterial({color:0xc9bda7}),photo=new T.Texture();
  if(owned) old.userData.tiranaSoloFacadeOwner=true;
  if(alreadyTextured) old.map=photo;
  const mesh=new T.Mesh(geometry,old);root.add(mesh);
  const p=geometry.getAttribute('position'),corners=new Set<string>();
  for(let i=0;i<p.count;i++)corners.add(`${Math.round(p.getX(i)*100)},${Math.round(p.getZ(i)*100)}`);
  const plaster=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture(),aoMap:new T.Texture()});
  const layer=Object.assign(Object.create(StreetDetailLayer.prototype),{dead:false,material:plaster,replacements:new WeakMap(),upgraded:new WeakSet(),group:new T.Group(),corners}) as {apply:(root:T.Object3D,excluded:readonly T.Object3D[])=>void};
  const uv=geometry.getAttribute('uv'),bytes=Array.from(uv.array);
  return{root,geometry,old,photo,mesh,plaster,layer,uv,bytes};
}
it('the photo shell owns its original material and UV while its asynchronous photo is pending',()=>{
  const f=fixture(true);f.layer.apply(f.root,[]);
  assert.equal(f.mesh.material,f.old);
  assert.equal(f.geometry.getAttribute('uv'),f.uv);
  assert.deepEqual(Array.from(f.uv.array),f.bytes);
  f.old.map=f.photo;f.layer.apply(f.root,[]);
  assert.equal(f.mesh.material.map,f.photo);
  assert.equal(f.mesh.userData.tiranaPbrFinish,undefined);
});
it('a generic unmarked shell still receives the legacy plaster and remains idempotent',()=>{
  const f=fixture(false);f.layer.apply(f.root,[]);
  assert.notEqual(f.mesh.material,f.old);assert.equal(f.mesh.material.map,f.plaster.map);
  assert.equal(f.mesh.userData.tiranaPbrFinish,true);
  const final=f.mesh.material;f.layer.apply(f.root,[]);assert.equal(f.mesh.material,final);
});
it('an unrelated already textured shell and its UV remain untouched',()=>{
  const f=fixture(false,true);f.layer.apply(f.root,[]);
  assert.equal(f.mesh.material,f.old);assert.equal(f.geometry.getAttribute('uv'),f.uv);
});
