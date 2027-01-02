// @vitest-environment node
import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {windowRows} from './buildingAppearance';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {delijorgjiElevation,delijorgjiObservedEdges} from './delijorgjiElevation.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {beginCityFrame} from '../tiranastreets/renderSettings';
const cases=[{id:'1184315630',edges:[3,4],glazing:[3,2],role:'ribbon-slab',total:35},{id:'1184315631',edges:[0,2],glazing:[2,1],role:'bay-floor',total:21}];
for(const c of cases){
 const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===c.id)!;
 const b=reviewedBuildingHeight(raw),rows=windowRows(b),edges=facadeEdges(b.p);
 test(c.id+' exact source guard, seven upper rows, retained two service levels',()=>{
  assert.deepEqual(delijorgjiObservedEdges(b),c.edges);
  assert.equal(rows.length,9);
  for(const [i,e] of edges.entries()){
   const parts=delijorgjiElevation(b,e,rows);
   if(!c.edges.includes(i)){assert.equal(parts.length,0);continue;}
   const per=c.glazing[c.edges.indexOf(i)];
   for(let row=2;row<9;row++){
    assert.equal(parts.filter(p=>p.row===row&&p.role==='glass'&&p.bay).length,per);
    assert.equal(parts.filter(p=>p.row===row&&p.role===c.role).length,c.id==='1184315630'?1:per);
   }
   for(const p of parts){
    assert.ok([p.u,p.y,p.z,p.w,p.h,p.d].every(Number.isFinite));
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    assert.ok(p.u-p.w/2>=-.000001&&p.u+p.w/2<=e.length+.000001);
    assert.ok(p.y-p.h/2>=6.4&&p.y+p.h/2<=b.h);
    assert.ok(p.z+p.d/2<=.8);
   }
   assert.equal(delijorgjiElevation(b,e,rows,6.5).length,0);
   assert.equal(delijorgjiElevation(b,{...e,length:e.length+1},rows).length,0);
   assert.equal(delijorgjiElevation(b,e,rows.slice(1)).length,0);
  }
  const moved=b.p.map(p=>[...p]);moved[1][0]+=.02;
  const wrong=[raw,{...b,h:25.6},{...b,visualLevels:8},{...b,originalHeight:4},{...b,visualHeightSource:'other'}, {...b,p:moved},{...b,heightSource:'levels'},
   {...b,part:true},{...b,minHeight:2},{...b,roofHeight:1},{...b,roofShape:'gabled'},{...b,holes:[moved]},{...b,neighbourhood:false},
   {...b,tags:{building:'yes'}},{...b,tags:{...b.tags,height:'28.8'}},{...b,tags:{...b.tags,'building:levels':'9'}},
   {...b,tags:{...b.tags,'facade:material':'glass'}},{...b,tags:{...b.tags,'building:colour':'red'}},{...b,tags:{...b.tags,'roof:shape':'flat'}}];
  for(const w of wrong)assert.equal(delijorgjiObservedEdges(w).length,0);
 });
 test(c.id+' actual merged trim and physical glazing are present only on the reviewed upper edges',()=>{
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells([raw],wall,glass,true,false,true,true,true);
  const direct=cells.build([b],false,true);
  try{
   const trim=direct.children.filter(x=>x.name==='Tirana street balconies and window bands') as T.Mesh[];
   assert.equal(trim.length,1);
   assert.ok(trim[0].geometry.getAttribute('position').count/3<=2700);
   const g=direct.children.find(x=>x instanceof T.Mesh&&x.material===glass) as T.Mesh;
   const pos=g.geometry.getAttribute('position'),base=buildingGround(b);
   assert.ok(g.geometry.index);
   const counts={custom:0,lower:0,unreviewed:0};
   for(let i=0;i<pos.count;i+=4){
    const center=new T.Vector3();for(let k=0;k<4;k++)center.add(new T.Vector3().fromBufferAttribute(pos,i+k));center.multiplyScalar(.25);
    const y=center.y-base;let best:{i:number;d:number}|undefined;
    for(const [j,e] of edges.entries()){
     const dx=center.x-e.a[0],dz=center.z-e.a[1],u=dx*e.ux+dz*e.uz,d=dx*e.nx+dz*e.nz;
     if(u<-.002||u>e.length+.002||d<.03||d>.82)continue;
     if(!best||d<best.d)best={i:j,d};
    }
    if(!best)continue;
    if(c.edges.includes(best.i)&&best.d>.2){assert.ok(y>6.4);counts.custom++;}
    if(Math.abs(best.d-.055)<.004){
     if(c.edges.includes(best.i)){assert.ok(y<6.4,'generic upper pane on authored edge');counts.lower++;}
     else if(y>6.4)counts.unreviewed++;
    }
   }
   assert.equal(counts.custom,c.total);assert.ok(counts.lower>0);assert.ok(counts.unreviewed>0);
  }finally{direct.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});cells.dispose();wall.dispose();glass.dispose();}
 });
 test(c.id+' cold battery/high detail attaches exactly one merged authored trim in the owning cell',()=>{
  const center=(q:typeof raw)=>(q.p as [number,number][]).reduce<[number,number]>(([x,z],p)=>[x+p[0]/q.p.length,z+p[1]/q.p.length],[0,0]);
  const [cx,cz]=center(raw);
  const same=(q:typeof raw)=>{const [x,z]=center(q);return Math.floor(x/240)===Math.floor(cx/240)&&Math.floor(z/240)===Math.floor(cz/240);};
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const sample=NEIGHBOURHOOD.buildings.filter(same);const cells=new MappedBuildingCells(sample,wall,glass,true,false,true,true,true);
  const direct=cells.build([b],true,true);const trim=direct.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
  const points=trim.geometry.getAttribute('position').array,sampleXYZ=Array.from(points.slice(0,9)),mat=trim.material;
  const e=edges[c.edges[0]],viewer={x:e.a[0]+e.ux*e.length/2+e.nx*5,z:e.a[1]+e.uz*e.length/2+e.nz*5};
  const match=()=>{let hits=0;cells.group.traverseVisible(o=>{if(!(o instanceof T.Mesh)||o.material!==mat)return;const p=o.geometry.getAttribute('position').array;for(let i=0;i+9<=p.length;i+=9)if(sampleXYZ.every((v,j)=>p[i+j]===v))hits++;});return hits;};
  const rootName='Building details '+(Math.floor(cx/240)*240+120)+':'+(Math.floor(cz/240)*240+120);
  const state=cells as unknown as {fronts:{a:number[];b:number[]}[]};
  try{
   assert.ok(state.fronts.some(f=>f.a===b.p[c.edges[0]]));
   for(const battery of [true,false,true]){
    for(let i=0;i<900&&(i===0||cells.group.userData.pendingDistricts||cells.group.userData.pendingJobs||!match());i++){
     beginCityFrame(60);cells.update(viewer,battery);
    }
    assert.equal(match(),1);
    assert.equal(cells.group.children.filter(q=>q.name===rootName).length,1);
    assert.ok(cells.hasWall(c.id));
   }
  }finally{direct.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});cells.dispose();wall.dispose();glass.dispose();}
 },30000);
}
