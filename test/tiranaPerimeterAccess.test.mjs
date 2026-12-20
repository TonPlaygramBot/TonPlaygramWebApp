import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {makeTrack,TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';
import {YARD_ENCLOSURES,YARD_HEDGES,YARD_OPENINGS} from '../webapp/src/games/tirana-environment/mappedYardEnclosures.mjs';
import {mappedPerimeterSolids,mappedPerimeterCells,mappedGateLeaves} from '../webapp/src/games/tirana-environment/mappedPerimeterPlan.mjs';
import {wallSegmentDistance,wallWorldMask} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

const entry=new URL('../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href&&['./fenceVisualArt','./perimeterFinishes','./yardGateArt'].includes(id))id+='.ts';
  return next(id,context);
}});
const {MappedPerimeterWalls}=await import(entry.href).finally(()=>hooks.deregister());

test('the permanent collision strips cover each surviving bay in the same city frame as both levels of detail',()=>{
  const walls=mappedPerimeterSolids(WORLD);
  const wrapper={...WORLD,parks:[]};
  const layer=new MappedPerimeterWalls(wrapper);
  assert.equal(wallWorldMask(wrapper),wallWorldMask(WORLD));
  const rows=[...layer.cells.values()].flat();
  assert.equal(rows.length,1968+YARD_ENCLOSURES.length);
  assert.equal(walls.length,rows.length); // No changes of ground sample inside any current fence.
  assert.equal(new Set(walls.map(s=>s.id)).size,walls.length);
  rows.forEach(({a,b,style,surveyedHeight,height,depth,id},i)=>{
    const s=walls[i];
    assert.equal(s.style,style);
    assert.equal(s.surveyedHeight,surveyedHeight);
    assert.ok(s.id.startsWith('yard-wall:'+id+':'));
    const fence=['wire-mesh','wood-rail','metal-rail'].includes(style);
    assert.equal(s.baseY,fence?-.025:-.03);
    assert.equal(s.h,fence?height*.991:height+.0525);
    for(const [j,end] of [a,b].entries()){
      const [l,r]=s.p.slice(j*2,j*2+2);
      assert.ok(Math.hypot((l[0]+r[0])/2-end[0],(l[1]+r[1])/2-end[1])<1e-7);
      assert.ok(Math.abs(Math.hypot(l[0]-r[0],l[1]-r[1])-(fence?Math.min(.2,depth):depth+.055))<1e-7);
    }
  });
  for(const [x,z,width,dx,dz] of YARD_OPENINGS){
    // Test a real line across the entrance instead of checking only its centre.
    const a=[x-dz,z+dx],b=[x+dz,z-dx];
    for(const s of walls)for(let i=0;i<4;i++){
      assert.ok(wallSegmentDistance(a,b,s.p[i],s.p[(i+1)%4])>width/2-.01);
    }
  }
  layer.dispose();
  assert.equal(layer.cells.size,0);
  assert.equal(mappedPerimeterSolids(wrapper),walls);
  assert.equal([...mappedPerimeterCells(WORLD).values()].flat().length,rows.length);
  // A custom exclusion or a changed road array must get a fresh mask.
  assert.equal(mappedPerimeterCells(WORLD,()=>true).size,0);
  const first=rows[0];
  const blocked={...WORLD,roads:[{a:first.a,b:first.b,w:3}]};
  assert.notEqual(wallWorldMask(blocked),wallWorldMask(WORLD));
  assert.equal([...mappedPerimeterCells(blocked).values()].flat().some(p=>p.x===first.x&&p.z===first.z),false);
});

test('gate leaves fold onto the existing boundary, disappear as a pair if one side is missing and leave the entrance open at both distances',()=>{
  const m=new T.Matrix4(),v=new T.Vector3();
  for(const [world,options] of [[WORLD,{}],[RACING,{track:makeTrack(TRACKS[0].id)}]]){
    const layer=new MappedPerimeterWalls(world,options);
    const entries=[...layer.gates.values()].flat();
    assert.equal(entries.length,YARD_OPENINGS.length*2);
    for(const [x,z,width,dx,dz,id] of YARD_OPENINGS){
      const leaves=entries.filter(l=>l.id===id);
      assert.equal(leaves.length,2);
      for(const key of new Set(leaves.map(l=>l.key))){
        const cell=layer.load(key,layer.cells.get(key));
        for(const detail of ['near','far']){
          const batch=cell.root.getObjectByName('Tirana:folded-gate:'+detail);
          const attr=batch.geometry.attributes.position;
          for(let i=0;i<batch.count;i++){
            batch.getMatrixAt(i,m);
            for(let j=0;j<attr.count;j++){
              v.fromBufferAttribute(attr,j).applyMatrix4(m).add(cell.root.position);
              assert.ok(Math.abs((v.x-x)*dx+(v.z-z)*dz)>=width/2);
            }
          }
        }
      }
      const cut=(u,v)=>Math.hypot(u-x-dx*width/2,v-z-dz*width/2)<.5;
      const clipped=mappedPerimeterCells(world,cut);
      assert.equal([...mappedGateLeaves(world,clipped).values()].flat().some(l=>l.id===id),false);
    }
    layer.dispose();
  }
});

test('hedge cells share bounded opaque meshes and release instances at stream-out',()=>{
  for(const [world,options] of [[WORLD,{}],[RACING,{track:makeTrack(TRACKS[0].id)}]]){
    const layer=new MappedPerimeterWalls(world,options);
    const all=[...layer.hedges.values()].flat();
    assert.equal(all.length,YARD_HEDGES.length);
    const shared=new Set(),instances=new Set();
    for(const [key,group] of layer.hedges){
      const p=group[0];
      for(let i=0;i<6;i++)layer.update(p,true);
      const cell=layer.group.getObjectByName(key);
      assert.ok(cell?.visible);
      const near=cell.getObjectByName('Tirana:yard-hedge:near'),far=cell.getObjectByName('Tirana:yard-hedge:far');
      assert.ok(near.visible&&!far.visible);
      assert.ok(near.geometry.index.count>far.geometry.index.count);
      assert.equal(near.count,group.reduce((n,p)=>n+Math.ceil(p.len/2),0));
      assert.deepEqual(near.instanceMatrix.array,far.instanceMatrix.array);
      for(const batch of [near,far]){
        const {min,max}=batch.geometry.boundingBox;
        assert.ok(min.x>=-.5&&min.y>=0&&min.z>=-.5&&max.x<=.5&&max.y<=1&&max.z<=.5);
        assert.equal(batch.material.transparent,false);
        shared.add(batch.geometry);shared.add(batch.material);
        instances.add(batch);
        batch.addEventListener('dispose',()=>assert.ok(instances.delete(batch)));
      }
    }
    for(const part of shared)part.addEventListener('dispose',()=>assert.ok(shared.delete(part)));
    assert.equal(shared.size,3);
    layer.update({x:50000,z:50000},true);
    assert.equal(instances.size,0);
    assert.equal(shared.size,3);
    layer.dispose();layer.dispose();
    assert.equal(shared.size,0);
    assert.equal(layer.hedges.size,0);
    assert.equal(layer.gates.size,0);
  }
});
