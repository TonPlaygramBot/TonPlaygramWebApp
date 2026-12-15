// @vitest-environment node
import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {windowRows} from './buildingAppearance';
import {MappedBuildingCells} from './MappedBuildingCells';
import {reviewedFrontage} from './reviewedFrontage.mjs';

const selected:Record<string,number>={
 '1256330706':6,'1176708948':0,'478500683':1,'1313244486':16,
 '478500680':2,'1226927901':4,'1307361237':1,'1300707929':3,
 '1184338118':1,'1290356267':2,'1172625943':6
};

test('the dated finish is confined to the verified edge, roof and detail budget',()=>{
 for(const [id,index] of Object.entries(selected)){
  const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
  const b=reviewedBuildingHeight(source);
  const rows=windowRows(b),edges=facadeEdges(b.p);
  assert.equal(rows.length,b.visualLevels);
  for(const [i,e] of edges.entries()){
   const parts=reviewedFrontage(b,e,rows);
   if(i!==index){assert.equal(parts.length,0,id);continue;}
   assert.ok(parts.length>1&&parts.length<=200,id);
   assert.deepEqual(reviewedFrontage(b,e,rows.slice(1)),[]);
   assert.ok(parts[0].z+parts[0].d/2>.055,'cover the painted fallback');
   const bottom=id==='1300707929'?0:3.2;
   const epsilon=1e-9; // Subtracting half the storey span can yield 3.1999999999999993.
   for(const part of parts){
    assert.ok(Object.values(part).every(Number.isFinite));
    assert.ok(part.w>0&&part.h>0&&part.d>0);
    assert.ok(part.u-part.w/2>=0&&part.u+part.w/2<=e.length,id);
    assert.ok(part.y-part.h/2>=bottom-epsilon&&part.y+part.h/2<=b.h+epsilon,id);
    assert.ok(part.z+part.d/2<.76);
   }
  }
  for(const key of ['building:colour','building:material']){
   const override=reviewedBuildingHeight({...source,tags:{...source.tags,[key]:'brick'}});
   assert.equal(override.h,b.h);
   assert.deepEqual(reviewedFrontage(override,edges[index],rows),[]);
  }
 }
});

test('direct trim buffers retain original Three.js box transforms on both winding orders',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([],wall,glass,false,false,false);
 const signs=new Set<number>();
 try{
  for(const id of [...Object.keys(selected),'651919188','1210708942']){
   const b=reviewedBuildingHeight(NEIGHBOURHOOD.buildings.find(p=>p.id===id)!);
   const group=cells.build([b],true,true);
   try{
    const trim=group.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
    const attrs=trim.geometry.attributes;
    let offset=0;
    for(const edge of facadeEdges(b.p)){
     const parts=reviewedFrontage(b,edge,windowRows(b));
     if(!parts.length)continue;
     signs.add(Math.sign(edge.nz*edge.ux-edge.nx*edge.uz));
     // Check the first and last part of every edge after concatenation.
     for(const n of new Set([0,parts.length-1])){
      const part=parts[n];
      const box=new T.BoxGeometry(part.w,part.h,part.d),ref=box.toNonIndexed();
      box.dispose();
      ref.rotateY(edge.yaw).translate(edge.a[0]+edge.ux*part.u+edge.nx*part.z,buildingGround(b)+part.y,
                                      edge.a[1]+edge.uz*part.u+edge.nz*part.z);
      for(const key of ['position','normal','uv']){
       const source=ref.getAttribute(key);
       for(let v=0;v<source.array.length;v++){
        const value=attrs[key].array[(offset+n*36)*source.itemSize+v];
        assert.ok(Math.abs(source.array[v]-value)<(key==='position'?.0003:.00001),id+' '+key);
       }
      }
      ref.dispose();
     }
     offset+=parts.length*36;
    }
    assert.equal(attrs.position.count,offset);
    assert.equal(attrs.color.count,offset);
   }finally{group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }
  assert.deepEqual([...signs].sort(),[-1,1]);
 }finally{cells.dispose();glass.dispose();wall.dispose();}
});
