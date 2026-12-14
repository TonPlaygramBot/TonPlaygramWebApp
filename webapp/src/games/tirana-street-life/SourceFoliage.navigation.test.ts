// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { expect,test } from 'vitest';
import { DistantBroadleafLayer, planeCardTile } from './DistantBroadleafLayer';
import { ImportedTreeLayer } from './ImportedTreeLayer';

const profile={id:'upright',file:'plane-kiln-distance-atlas.webp',shapes:['upright'],width:1.1,height:1.1,basePad:.05,capacity:3,atlas:true};
const tree={x:10,z:20,y:2,height:9,crown:7,seed:0,shape:'upright'};
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));

test('card direction is relative to the authored trunk orientation with all four rows mapped',()=>{
  for(const [i,[x,y]] of [[0,.5],[.5,.5],[0,0],[.5,0]].entries()){
    const yaw=i*Math.PI/2+17*2.399;
    expect(planeCardTile(yaw,17)).toEqual({x,y,frame:i});
    expect(planeCardTile(yaw-8*Math.PI,17).frame).toBe(i);
  }
});
test('a single bounded atlas batch preserves fitted canopy height and base',async()=>{
  const texture=new T.DataTexture(new Uint8Array(4),1,1);
  const layer=new DistantBroadleafLayer(async()=>texture,profile);
  expect(layer.add(tree,{x:10,z:30})).toBe(false);
  layer.request();await settle();
  expect(layer.ready).toBe(true);
  const corners=new T.Matrix4();
  layer.begin();
  expect(layer.add(tree,{x:10,z:30})).toBe(true);
  expect(layer.add({...tree,shape:'column'},{x:10,z:30})).toBe(false);
  layer.end();
  layer.mesh.getMatrixAt(0,corners);
  const trunkBase=new T.Vector3(0,-.5+profile.basePad/profile.height,0).applyMatrix4(corners);
  expect(trunkBase.distanceTo(new T.Vector3(tree.x,tree.y,tree.z))).toBeLessThan(.0001);
  const attribute=layer.mesh.geometry.getAttribute('treeTile');
  if(!(attribute instanceof T.BufferAttribute))throw Error('Expected a packed tile buffer');
  expect([attribute.getX(0),attribute.getY(0)]).toEqual([0,.5]);
  expect(attribute.updateRanges).toEqual([{start:0,count:2}]);
  layer.dispose();
});
test('3D bridge accepts upright anchors only and honors the existing battery capacity',async()=>{
  const scene=new T.Group();scene.add(new T.Mesh(new T.BoxGeometry(1,2,1),new T.MeshBasicMaterial()));
  const layer=new ImportedTreeLayer(async()=>scene,'/not-used.glb',['upright']);
  layer.request();await settle();
  layer.begin();
  expect(layer.add({...tree,shape:'column'},true)).toBe(false);
  expect(Array.from({length:4},()=>layer.add(tree,true))).toEqual([true,true,true,false]);
  layer.dispose();
});
test('shipped model and matching atlas match publisher/derivative content records',()=>{
  const asset=(n:string)=>readFileSync(new URL('../../../public/assets/tirana-streets/city-realism/'+n,import.meta.url));
  const manifest=JSON.parse(String(asset('plane-kiln-provenance.json')));
  for(const file of [manifest.mesh,manifest.derivedAtlas]){
    const bytes=asset(file.file);
    expect(bytes.length).toBe(file.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);
  }
  expect(manifest.mesh.triangles).toBe(1700);
  expect(manifest.mesh.bytes).toBeLessThan(165000);
  expect(manifest.derivedAtlas.bytes).toBeLessThan(115000);
  expect(manifest.license).toBe('CC0-1.0');
});

test('a lopsided crown rotates around the foot of the transformed trunk at the mapped pavement opening',async()=>{
 const scene=new T.Group(),parent=new T.Group();
 parent.position.set(-1,0,3);
 parent.rotation.y=.37;
 const trunk=new T.Mesh(new T.CylinderGeometry(.15,.25,3,12),new T.MeshBasicMaterial());
 trunk.position.set(1,1.5,-2);
 const canopy=new T.Mesh(new T.SphereGeometry(3),new T.MeshBasicMaterial());
 canopy.position.set(2,5,.75);
 parent.add(trunk,canopy);
 scene.add(parent);
 const layer=new ImportedTreeLayer(async()=>scene,'/tree.glb',['upright']);
 layer.request();await settle();
 layer.begin();
 for(const seed of [0,2,17])expect(layer.add({...tree,seed})).toBe(true);
 layer.end();
 const matrix=new T.Matrix4();
 const batch=layer.group.children[0] as T.InstancedMesh;
 for(let i=0;i<3;i++){
  batch.getMatrixAt(i,matrix);
  const base=new T.Vector3(0,-1.5,0).applyMatrix4(matrix);
  expect(base.distanceTo(new T.Vector3(tree.x,tree.y,tree.z))).toBeLessThan(.0001);
 }
 layer.dispose();
});
