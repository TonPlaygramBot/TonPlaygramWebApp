import {it} from 'vitest';
import assert from 'node:assert/strict';
import * as T from 'three';
import {shellCornerIndex,StreetDetailLayer} from './StreetDetailLayer';

// Exercise the real material replacement with neutral synthetic geometry;
// the asynchronous texture loader is deliberately represented by a ready map.
function fixture(owned:boolean,alreadyTextured=false) {
  const root=new T.Group(),geometry=new T.BoxGeometry(4,7,4).translate(0,3.5,0);
  const old=new T.MeshStandardMaterial({color:0xc9bda7}),photo=new T.Texture();
  if(owned) old.userData.tiranaSoloFacadeOwner=true;
  if(alreadyTextured) old.map=photo;
  const mesh=new T.Mesh(geometry,old);root.add(mesh);
  const corners=shellCornerIndex([{p:[[-2,-2],[-2,2],[2,2],[2,-2]]}]);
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

it('uses centimetre rounding, distinct corners, signed zero and overflow-safe coordinates',()=>{
  const points=[[-.005,-.005],[0,0],[.005,0],[0,.005],[-.0051,-.0051],
    [1,-.01],[0,(2**26-1)/100],[0,-(2**26+1)/100],[-1,-.01],[1e11,3]];
  const expected=new Set(points.map(([x,z])=>`${Math.round(x*100)},${Math.round(z*100)}`));
  assert.equal(shellCornerIndex([{p:points}]).size,expected.size);

  const f=fixture(false);
  const a=[-2.004,2.004],b=[2,-2];
  const index=shellCornerIndex([{p:[a,a,b,b,[-2.001,2.001]]}]);
  Object.assign(f.layer,{corners:index});
  f.layer.apply(f.root,[]);
  assert.equal(f.mesh.material,f.old);
  assert.equal(f.geometry.getAttribute('uv'),f.uv);
  Object.assign(f.layer,{corners:shellCornerIndex([{p:[a,b]},{p:[[2,2]]}])});
  f.layer.apply(f.root,[]);
  assert.equal(f.mesh.material.map,f.plaster.map);
});

it('prunes transformed and excluded branches while preserving root-relative shell ownership',()=>{
  const f=fixture(false);
  f.root.position.set(25,0,91);
  f.root.rotation.y=.38;
  const skipped=[new T.Group(),new T.Group(),new T.Group(),new T.Group()];
  skipped[1].position.z=.001;
  skipped[2].scale.x=.95;
  skipped[3].rotation.x=.1;
  const copies=skipped.map(group=>{
    const mesh=new T.Mesh(f.geometry.clone(),f.old),parent=new T.Group();
    parent.add(mesh);group.add(parent);f.root.add(group);
    return mesh;
  });
  const nested=new T.Group();
  nested.add(f.mesh);
  f.root.add(nested);
  f.layer.apply(f.root,[skipped[0]]);
  for(const mesh of copies)assert.equal(mesh.material,f.old);
  assert.equal(f.mesh.material.map,f.plaster.map);
  skipped[1].position.z=0;
  f.layer.apply(f.root,[skipped[0]]);
  assert.equal(copies[1].material,f.mesh.material);
});
