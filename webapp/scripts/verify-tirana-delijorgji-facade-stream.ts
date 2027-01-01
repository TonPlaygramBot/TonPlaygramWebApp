import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import * as T from 'three';
import {MappedBuildingCells} from '../src/games/tirana-neighbourhood/MappedBuildingCells';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {facadeEdges} from '../src/games/tirana-city-source/sourceCore.mjs';
import {beginCityFrame} from '../src/games/tiranastreets/renderSettings';
const center=(q:any)=>(q.p as [number,number][]).reduce<[number,number]>(([x,z],p)=>[x+p[0]/q.p.length,z+p[1]/q.p.length],[0,0]);
const result=[];
for(const [id,ei] of [['1184315630',3],['1184315631',0]] as const){
 const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;const [cx,cz]=center(raw);
 const sample=NEIGHBOURHOOD.buildings.filter(q=>{const [x,z]=center(q);return Math.floor(x/240)===Math.floor(cx/240)&&Math.floor(z/240)===Math.floor(cz/240);});
 const edge=facadeEdges(raw.p)[ei],viewer={x:edge.a[0]+edge.ux*edge.length/2+edge.nx*5,z:edge.a[1]+edge.uz*edge.length/2+edge.nz*5};
 const rootName='Building details '+(Math.floor(cx/240)*240+120)+':'+(Math.floor(cz/240)*240+120);
 for(const battery of [true,false]){
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells(sample,wall,glass,true,false,true,true,true);
  try{
   const root=()=>cells.group.children.find(x=>x.name===rootName);
   let frames=0;for(;frames<900;frames++){beginCityFrame(60);cells.update(viewer,battery);if(root()?.children.length&&!cells.group.userData.pendingDistricts&&!cells.group.userData.pendingJobs)break;}
   assert.ok(cells.hasWall(id));assert.equal(cells.group.children.filter(x=>x.name===rootName).length,1);assert.ok(root()?.visible);
   let meshes=0,triangles=0,bytes=0;
   root()?.traverse(o=>{if(o instanceof T.Mesh){meshes++;const g=o.geometry;triangles+=(g.index?.count??g.getAttribute('position').count)/3;bytes+=Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0)+(g.index?.array.byteLength??0);}});
   assert.ok(meshes>0&&triangles>0);result.push({id,battery,cell:rootName,buildings:sample.length,meshes,triangles,bytes,frames});
  }finally{cells.dispose();wall.dispose();glass.dispose();}
 }
}
writeFileSync(process.argv[2],JSON.stringify(result,null,2));console.log(JSON.stringify(result));
