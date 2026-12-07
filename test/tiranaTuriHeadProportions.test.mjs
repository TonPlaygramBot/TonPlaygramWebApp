import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {prepareTuriHeadProportions} from '../webapp/src/games/tiranastreets-november/street-career/turiHeadProportions.mjs';

function sourceMesh(name,count,points){
 const p=new Float32Array(count*3),n=new Float32Array(count*3), uv=new Float32Array(count*2);
 for(let i=0;i<count;i++){p.set(points[i%points.length],i*3);n.set([0,0,1],i*3);}
 const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p,3))
  .setAttribute('normal',new T.BufferAttribute(n,3)).setAttribute('uv',new T.BufferAttribute(uv,2));
 const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial());
 mesh.material.name=name;return mesh;
}
test('changes only the original Turi head and beard, with neck continuity and restorable shared copies',()=>{
 const head=sourceMesh('Turi multi-view head',45062,[[.082,1.59,.078],[.083,1.71,.027],[.05,1.52,.027]]);
 const beard=sourceMesh('Turi fine beard strands',12588,[[.082,1.59,.078]]);
 const body=sourceMesh('model',46515,[[.21,1.21,0]]);
 const world=new T.Group();world.add(head,beard,body);
 const hp=head.geometry,bp=beard.geometry,bodyGeometry=body.geometry;
 const release=prepareTuriHeadProportions(world);
 const p=head.geometry.getAttribute('position'),b=beard.geometry.getAttribute('position'),old=hp.getAttribute('position');
 assert.notEqual(head.geometry,hp);
 assert.ok(p.getX(0)<old.getX(0)&&p.getY(1)<old.getY(1));
 assert.equal(p.getX(0),b.getX(0));assert.equal(p.getY(0),b.getY(0));assert.equal(p.getZ(0),b.getZ(0));
 assert.equal(p.getX(2),old.getX(2));assert.equal(p.getY(2),old.getY(2));assert.equal(p.getZ(2),old.getZ(2));
 assert.deepEqual(head.geometry.getAttribute('uv').array,hp.getAttribute('uv').array);
 assert.equal(body.geometry,bodyGeometry);
 const copy=new T.Group(),mesh=head.clone();copy.add(mesh);
 release(copy);
 assert.equal(mesh.geometry,hp);assert.equal(head.geometry,hp);assert.equal(beard.geometry,bp);
});
test('unsupported character topology is untouched',()=>{
 const root=new T.Group();const other=sourceMesh('Turi multi-view head',12,[[1,2,3]]);
 root.add(other);const source=other.geometry;prepareTuriHeadProportions(root)();
 assert.equal(other.geometry,source);
});
