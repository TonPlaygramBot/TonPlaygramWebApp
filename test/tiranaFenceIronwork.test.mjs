import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {fenceUnitGeometry} from '../webapp/src/games/tirana-environment/fenceVisualArt.ts';
import {fenceCloseUp} from '../webapp/src/games/tirana-environment/perimeterFinishes.ts';

test('the distant ironwork retains the six tall pickets in place from either side',()=>{
  const near=fenceCloseUp('metal-rail'), far=fenceUnitGeometry('metal-rail',false);
  const material=new T.MeshBasicMaterial();
  try{
    const meshes=[near,far].map(g=>new T.Mesh(g,material));
    const {position:p}=near.attributes;
    const tips=new Map();
    for(const i of near.index.array){
      if(Math.abs(p.getX(i))<.41 && p.getY(i)>.86 && p.getZ(i)===0)
        tips.set(p.getX(i),p.getY(i));
    }
    // A view straight through each shaft and its finial detects a shifted
    // bar, changed taper or reversed face, even if the bay bounds match.
    const highest=[...tips].sort((a,b)=>b[1]-a[1]).slice(0,6);
    assert.equal(highest.length,6);
    for(const [x,top] of highest)for(const y of [.32,.6,top-.028])for(const side of [-1,1]){
      const ray=new T.Raycaster(new T.Vector3(x,y,side),new T.Vector3(0,0,-side));
      const [front,back]=meshes.map(mesh=>ray.intersectObject(mesh,false)[0]);
      assert.ok(front&&back,'missing picket at '+[x,y,side]);
      assert.ok(front.point.distanceTo(back.point)<1e-6);
      assert.ok(front.face.normal.distanceTo(back.face.normal)<1e-6);
    }
    assert.ok(far.index.count/3<=108 && near.index.count/3<=252);
  }finally{
    near.dispose();far.dispose();material.dispose();
  }
});

test('the folded strap presents a continuous face and four outward bevels between pickets',()=>{
  const geometry=fenceCloseUp('metal-rail'),material=new T.MeshBasicMaterial();
  try{
    const mesh=new T.Mesh(geometry,material);
    const bevels=new Set();
    for(const side of [-1,1])for(const edge of [-1,0,1]){
      const origin=new T.Vector3(0,.79+edge*.008,side);
      const ray=new T.Raycaster(origin,new T.Vector3(0,0,-side));
      const hit=ray.intersectObject(mesh,false)[0];
      assert.ok(hit);
      const n=hit.face.normal;
      assert.ok(n.z*side>0);
      if(edge===0)assert.equal(Math.abs(n.y),0);
      else {
        assert.ok(n.y*edge>0);
        bevels.add([Math.sign(n.y),Math.sign(n.z)].join(','));
      }
    }
    assert.equal(bevels.size,4);
  }finally{geometry.dispose();material.dispose();}
});
