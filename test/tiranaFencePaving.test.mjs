import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {auditFencePaving} from '../webapp/scripts/tirana/auditFencePaving.mjs';
import {FENCE_PAVING} from '../webapp/src/games/tirana-environment/fencePavingData.mjs';
import {FENCE_RAILS} from '../webapp/src/games/tirana-environment/fenceProfile.mjs';
import {fenceVisualBays} from '../webapp/src/games/tirana-environment/fenceVisualArt.ts';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';

const entry=new URL('../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href&&['./fenceVisualArt','./perimeterFinishes','./yardGateArt'].includes(id))id+='.ts';
  return next(id,context);
}});
const {MappedPerimeterWalls}=await import(entry.href).finally(()=>hooks.deregister());

test('the shipped fit table exactly matches the raised paving triangles and clipped crossbars',async()=>{
  const {cuts,counts}=await auditFencePaving();
  assert.deepEqual(cuts,FENCE_PAVING);
  assert.ok(counts.donors>counts.affected&&counts.affected>0);
});

test('only buried beams lift at both LODs with fixed feet, caps, openings and batch count',()=>{
  const world={roads:[],buildings:[],water:[]};
  const paved=new MappedPerimeterWalls(world,{paving:{raisedPavingAt(){throw Error('stream order dependency');}}});
  const bare=new MappedPerimeterWalls(world);
  const key=(x,z)=>x.toFixed(3)+','+z.toFixed(3);
  const targets=new Set();
  for(const [,ax,az,bx,bz,height,depth,style,mask] of FENCE_PAVING){
    const bays=fenceVisualBays({a:[ax,az],b:[bx,bz],height,depth,style},groundHeight);
    for(const [i,{x,z}] of bays.entries())if(mask&(1<<i))targets.add(key(x,z));
  }
  const visited=new Set(),matrix=new T.Matrix4();
  let allocated=0,released=0,untouched=0;
  try{
    for(const [cell,rows] of paved.cells){
      if(!rows.some(p=>FENCE_PAVING.some(([id])=>id===p.id)))continue;
      const original=bare.load(cell,rows).root;
      const fitted=paved.load(cell,rows).root;
      assert.equal(fitted.children.length,original.children.length);
      for(const [j,batch] of fitted.children.entries()){
        const baseline=original.children[j];
        assert.deepEqual(batch.instanceMatrix.array,baseline.instanceMatrix.array);
        assert.equal(batch.geometry.index?.count,baseline.geometry.index?.count);
        assert.equal(baseline.morphTexture,null);
        if(!batch.morphTexture)continue;
        allocated++;
        batch.morphTexture.addEventListener('dispose',()=>released++);
        const [style,lod]=batch.name.split(':');
        const mesh=new T.Mesh(batch.geometry,batch.material);
        const base=batch.geometry.attributes.position;
        const raised=batch.geometry.morphAttributes.position[0];
        const [,y,,,h]=FENCE_RAILS[style][0],bottom=y-h/2;
        let sill=-1;
        for(let v=0;v<base.count;v++){
          assert.equal(raised.getX(v),base.getX(v));
          assert.equal(raised.getZ(v),base.getZ(v));
          if(base.getY(v)<.001||base.getY(v)>.91)assert.equal(raised.getY(v),base.getY(v));
          if(Math.abs(base.getY(v)-bottom)<1e-6)sill=v;
        }
        assert.ok(sill>=0);
        for(let i=0;i<batch.count;i++){
          batch.getMatrixAt(i,matrix);
          const m=matrix.elements,site=key(m[12]+fitted.position.x,m[14]+fitted.position.z);
          batch.getMorphAt(i,mesh);
          const [weight]=mesh.morphTargetInfluences;
          if(!targets.has(site)){assert.equal(weight,0);untouched++;continue;}
          assert.ok(weight>0&&weight<=1);
          const low=T.MathUtils.lerp(base.getY(sill),raised.getY(sill),weight);
          assert.ok(Math.abs(m[13]+m[5]*low-.29)<1e-6,site);
          visited.add(site+lod);
        }
      }
    }
  }finally{bare.retire();paved.retire();}
  assert.ok(untouched>0&&allocated>0);
  assert.equal(visited.size,targets.size*2);
  assert.equal(released,allocated);
});
