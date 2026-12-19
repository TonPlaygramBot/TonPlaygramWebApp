// @vitest-environment node
import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {beginCityFrame} from '../tiranastreets/renderSettings';

const start={x:1216.89,z:242.51}, opposite={x:1226.94,z:248.66};
const todi='1268839477', todiRoot='Building details 1320:360';
function fixture(id:string){
 const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
 const front=reviewedBuildingHeight(source);
 const center=(b:typeof source)=>(b.p as [number,number][]).reduce<[number,number]>(([x,z],p)=>[x+p[0]/b.p.length,z+p[1]/b.p.length],[0,0]);
 const [x,z]=center(source);
 const same=(b:typeof source)=>{
  const [bx,bz]=center(b);
  return Math.floor(bx/240)===Math.floor(x/240)&&Math.floor(bz/240)===Math.floor(z/240);
 };
 const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const sample=NEIGHBOURHOOD.buildings.filter(same);
 const cells=new MappedBuildingCells(sample,wall,glass,false,false,true);
 const direct=cells.build([front],true,true);
 const trim=direct.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
 const points=trim.geometry.getAttribute('position').array;
 const sampleXYZ=Array.from(points.slice(0,9));
 const material=trim.material;
 const match=()=>{
  let hits=0;
  cells.group.traverseVisible(o=>{
   if(!(o instanceof T.Mesh)||o.material!==material)return;
   const p=o.geometry.getAttribute('position').array;
   for(let i=0;i+9<=p.length;i+=9)if(sampleXYZ.every((v,j)=>p[i+j]===v))hits++;
  });
  return hits;
 };
 return {cells,match,dispose(){
  direct.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  cells.dispose();wall.dispose();glass.dispose();
 }};
}
const update=(cells:MappedBuildingCells,viewer:{x:number;z:number},battery=true)=>{
 beginCityFrame(60);cells.update(viewer,battery);
};
function settle(f:ReturnType<typeof fixture>,viewer:typeof start,battery=true){
 for(let i=0;i<500 && (i===0||f.cells.group.userData.pendingDistricts||f.cells.group.userData.pendingJobs);i++){
  update(f.cells,viewer,battery);
 }
}
test('cold battery-mode Todi approach attaches the exact authored trim once',()=>{
 const f=fixture(todi);
 try{
  update(f.cells,start);
  for(let i=1;i<=18;i++){
   update(f.cells,{x:start.x+(opposite.x-start.x)*i/18,z:start.z+(opposite.z-start.z)*i/18});
  }
  settle(f,opposite);
  assert.equal(f.match(),1);
  assert.equal(f.cells.group.children.filter(c=>c.name===todiRoot).length,1);
  assert.equal(f.cells.group.userData.pendingJobs,0);
  settle(f,opposite,false);
  settle(f,opposite,true);
  assert.equal(f.match(),1);
 }finally{f.dispose();}
});

test('the short-range trigger starts or drops only its one detail job without a district rescan',()=>{
 const f=fixture(todi);
 // Remain on the frontage side and cross the short-range threshold
 // while the owning cell is still too far away for the ordinary scan.
 const far={x:1222,z:223},near={x:1222,z:233};
 type State={frame:number;priority?:{root?:T.Group};jobs:{length:number}};
 const state=f.cells as unknown as State;
 try{
  update(f.cells,far);
  assert.equal(Boolean(state.priority),false);
  assert.equal(state.jobs.length,0);
  const frame=state.frame;
  update(f.cells,near);
  assert.ok(state.priority?.root);
  assert.equal(state.jobs.length,1);
  assert.equal(state.frame,frame);
  update(f.cells,far);
  assert.equal(Boolean(state.priority),false);
  assert.equal(state.jobs.length,0);
  assert.equal(state.frame,frame);
  settle(f,near);
  assert.equal(f.match(),1);
 }finally{f.dispose();}
});

test('high quality at the original Todi start and nearby Don Bosko use the normal working path',()=>{
 for(const [id,x,z,battery] of [[todi,start.x,start.z,false],['1185063314',-1315.13,-1013.81,true],
 ['1210708944',1064.44,167.09,true]] as const){
  const f=fixture(id);
  try{settle(f,{x,z},battery);assert.ok(f.match()>=1,id);}finally{f.dispose();}
 }
});
