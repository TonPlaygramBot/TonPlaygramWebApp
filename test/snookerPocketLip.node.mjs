import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSnookerProfile } from '../webapp/src/pages/Games/snookerProceduralTable.js';
import { separateSnookerLips } from '../webapp/src/pages/Games/snookerPocketLip.js';

test('only the two upper collars write depth and every lower face keeps its map, alpha and ordering',async()=>{
  const bytes=await readFile(new URL('../webapp/public/assets/snooker-royal/mesxwi/snooker-v1.bin',import.meta.url));
  const {scene,dispose}=await buildSnookerProfile(bytes,async()=>({}));
  const meshes=scene.children.filter(o=>o.isMesh);
  const materials=meshes.map(o=>o.material);
  const indices=meshes.map(o=>o.geometry.index?.array.slice());
  separateSnookerLips(scene);
  separateSnookerLips(scene);
  let released=0;
  meshes.forEach((mesh,i)=>{
    const old=materials[i], g=mesh.geometry;
    if(!['Object_84','Object_90'].includes(mesh.name)){
      assert.equal(mesh.material,old);
      assert.deepEqual(g.index?.array,indices[i]);
      return;
    }
    const [top,net]=mesh.material;
    assert.equal(net,old);
    assert.equal(top.map,old.map);
    assert.equal(net.depthWrite,false);
    assert.equal(top.depthWrite,true);
    assert.equal(top.transparent,true);
    assert.equal(g.groups.length,2);
    const p=g.attributes.position,e=mesh.matrix.elements;
    const height=j=>e[1]*p.getX(j)+e[5]*p.getY(j)+e[9]*p.getZ(j)+e[13];
    const lists=[[],[]], a=indices[i];
    for(let j=0;j<a.length;j+=3){
      const t=[a[j],a[j+1],a[j+2]];
      lists[t.map(height).reduce((x,y)=>x+y)/3>.883?0:1].push(...t);
    }
    assert.deepEqual([...g.index.array],lists.flat());
    assert.equal(g.groups[0].count,lists[0].length);
    top.addEventListener('dispose',()=>released++);
  });
  dispose();
  assert.equal(released,2);
});
