// @vitest-environment node
import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {selimBalustrades} from '../tirana-east/selimBalustrades';
import {sourceBuildingColour,windowRows} from './buildingAppearance';
import {MappedBuildingCells} from './MappedBuildingCells';
import {reviewedFrontage} from './reviewedFrontage.mjs';

const selected:Record<string,number | number[]>={
 '480743939':[0,3],'730235648':0,'1170399860':[0, 5],'1178662349':3,'1177347031':2,'1280989534':[0, 1],'449530204':2,
 '730225965':1,'295122366':1,'419299141':7,'1313105632':[16, 17, 18, 19, 20, 0],'1313105638':3,'1115503303':[3, 0],
 '1268839477':1,'1210708944':3,'1185063314':4,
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
   if(!(Array.isArray(index)?index.includes(i):index===i)){assert.equal(parts.length,0,id);continue;}
   assert.ok(parts.length>1&&parts.length<=200,id);
   assert.deepEqual(reviewedFrontage(b,e,rows.slice(1)),[]);
   assert.ok(parts[0].z+parts[0].d/2>.055,'cover the painted fallback');
   const bottom=id==='1300707929'?0:3.2;
   const epsilon=1e-9; // Subtracting half the storey span can yield 3.1999999999999993.
   for(const part of parts){
    assert.ok(Object.values(part).every(Number.isFinite));
    assert.ok(part.w>0&&part.h>0&&part.d>0);
    // The return at Selim Brahja wraps past the outside corner only.
    const wrap=id==='480743939';
    assert.ok(part.u-part.w/2>=(wrap&&i===0?-.71:0)&&part.u+part.w/2<=e.length+(wrap&&i===3?.66:0),id);
    const s=Math.abs(Math.sin(part.tilt??0)),c=Math.abs(Math.cos(part.tilt??0));
    const half=(part.h*c+part.d*s)/2;
    assert.ok(part.y-half>=bottom-epsilon&&part.y+half<=b.h+epsilon,id);
    assert.ok(part.z+(part.d*c+part.h*s)/2<.76,id);
   }
  }
  for(const key of ['building:colour','building:material']){
   const override=reviewedBuildingHeight({...source,tags:{...source.tags,[key]:'brick'}});
   assert.equal(override.h,b.h);
   assert.deepEqual(reviewedFrontage(override,edges[Array.isArray(index)?index[0]:index],rows),[]);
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
     // Include the sloping shade in addition to the two ends of the buffer.
     for(const n of new Set([0,parts.length-1,...parts.flatMap((p,i)=>p.tilt?[i]:[])])){
      const part=parts[n];
      const box=new T.BoxGeometry(part.w,part.h,part.d),ref=box.toNonIndexed();
      box.dispose();
      ref.rotateX(part.tilt??0).rotateY(edge.yaw).translate(edge.a[0]+edge.ux*part.u+edge.nx*part.z,buildingGround(b)+part.y,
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

test('surveyed glazing stays on the outside of its own panel and shares one glass draw',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([],wall,glass,false,false,true);
 try{
  for(const id of Object.keys(selected)){
   const b=reviewedBuildingHeight(NEIGHBOURHOOD.buildings.find(o=>o.id===id)!);
   const floor=buildingGround(b);
   const group=cells.build([b],true,true);
   try{
    const panes=group.children.filter(o=>o instanceof T.Mesh&&o.material===glass);
    assert.equal(panes.length,1,id);
    const geo=(panes[0] as T.Mesh).geometry;
    const pos=geo.getAttribute('position'),code=geo.getAttribute('cityBay');
    const centre=new T.Vector3(),v=new T.Vector3();
    assert.equal(geo.index!.count,pos.count/4*6);
    for(const edge of facadeEdges(b.p)){
     const parts=reviewedFrontage(b,edge,windowRows(b));
     for(const part of parts){
      if(!part.bay)continue;
      const depth=part.z+part.d/2+.009;
      const target=new T.Vector3(edge.a[0]+edge.ux*part.u+edge.nx*depth,floor+part.y,
                                 edge.a[1]+edge.uz*part.u+edge.nz*depth);
      let matches=0;
      for(let k=0;k<pos.count;k+=4){
       if(code.getX(k)!==part.bay)continue;
       centre.set(0,0,0);
       for(let i=k;i<k+4;i++)centre.add(v.fromBufferAttribute(pos,i));
       if(centre.multiplyScalar(.25).distanceTo(target)<.0003)matches++;
      }
      assert.equal(matches,1,id);
     }
    }
   }finally{group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }
 }finally{cells.dispose();glass.dispose();wall.dispose();}
});

test('Selim Brahja stonework sits on two upper slabs below the existing roof',()=>{
 const b=reviewedBuildingHeight(NEIGHBOURHOOD.buildings.find(o=>o.id==='459234223')!);
 const edge=facadeEdges(b.p)[1],base=buildingGround(b);
 const geometry=selimBalustrades(edge,base);
 try{
  const points=geometry.getAttribute('position'),rows=new Set<number>();
  assert.equal(points.count,geometry.getAttribute('color').count);
  for(let i=0;i<points.count;i++){
   const x=points.getX(i)-edge.a[0],z=points.getZ(i)-edge.a[1],y=points.getY(i)-base;
   const u=x*edge.ux+z*edge.uz,d=x*edge.nx+z*edge.nz;
   assert.ok(u>=0&&u<=edge.length&&d>=-.01&&d<.72);
   assert.ok(y>3&&y<b.h);
   if(d>.70)rows.add(Math.round(y/3.2));
  }
  assert.deepEqual([...rows],[1,2]);
 }finally{geometry.dispose();}
});

test('the rails at Selim Brahja meet at the corner outside both walls',()=>{
 const b=reviewedBuildingHeight(NEIGHBOURHOOD.buildings.find(o=>o.id==='480743939')!);
 const edges=facadeEdges(b.p);
 const tips=[0,3].map(i=>{
  const edge=edges[i];
  const rail=reviewedFrontage(b,edge,windowRows(b)).find(part=>part.y===4.28&&part.w>1)!;
  const u=rail.u+rail.w*(i===0?-.5:.5);
  return new T.Vector2(edge.a[0]+edge.ux*u+edge.nx*rail.z,edge.a[1]+edge.uz*u+edge.nz*rail.z);
 });
 assert.ok(tips[0].distanceTo(tips[1])<.035);
});

test('the plaster palette leaves reviewed paint, source material and roof colors intact',()=>{
 const placeholder={id:'0',h:3.2,tags:{},p:[[0,0],[4,0],[4,5],[0,5]]};
 assert.equal(sourceBuildingColour(placeholder,false).getHex(),0xd0bfa7);
 assert.equal(sourceBuildingColour({...placeholder,reviewedWall:0xe1d2b9}).getHex(),0xe1d2b9);
 assert.equal(sourceBuildingColour({...placeholder,reviewedWall:0xe1d2b9,tags:{'building:material':'brick'}}).getHex(),0xa57361);
 assert.equal(sourceBuildingColour({...placeholder,tags:{'roof:colour':'#936445'}},false).getHex(),0x936445);
});
