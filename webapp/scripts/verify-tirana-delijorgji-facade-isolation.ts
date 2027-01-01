import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import * as T from 'three';
import {MappedBuildingCells} from '../src/games/tirana-neighbourhood/MappedBuildingCells';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {reviewedBuildingHeight} from '../src/games/tirana-city-source/reviewedBuildingHeights.mjs';
const ids=['1184315630','1184315631',...Array.from({length:7},(_,i)=>String(659792494+i)),'1268839477','1185063314','1210708944','651919188'];
const raw=ids.map(id=>NEIGHBOURHOOD.buildings.find(b=>b.id===id)).filter(Boolean);
const world=raw.map(b=>reviewedBuildingHeight(b));
function describe(root:T.Object3D){
 const hash=createHash('sha256');let triangles=0,meshes=0,bytes=0;
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  meshes++;const g=o.geometry;triangles+=(g.index?.count??g.getAttribute('position').count)/3;
  hash.update(o.name);
  for(const k of Object.keys(g.attributes).sort()){
   const a=g.getAttribute(k);hash.update(k+':'+a.itemSize+':'+a.normalized+':'+a.array.constructor.name);
   hash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));bytes+=a.array.byteLength;
  }
  if(g.index){hash.update(Buffer.from(g.index.array.buffer,g.index.array.byteOffset,g.index.array.byteLength));bytes+=g.index.array.byteLength;}
 });
 return {hash:hash.digest('hex'),triangles,meshes,bytes};
}
const out:{details:unknown[];distant:unknown[]}={details:[],distant:[]};
for(const photoFacades of [false,true])for(const careerDetail of [false,true]){
 const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells(raw,wall,glass,true,false,photoFacades,true,careerDetail);
 try{
  for(const b of world){
   const root=cells.build([b],true,true);out.details.push({id:b.id,photoFacades,careerDetail,...describe(root)});root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
  }
  const priv=cells as unknown as {districts:{key:string;root?:T.Group;buildings:{building:{id:string}}[]}[];buildDistrict:(d:unknown)=>Generator<void,void>};
  for(const district of priv.districts){
   for(const _ of priv.buildDistrict(district)){}
   out.distant.push({district:district.key,ids:district.buildings.map(x=>x.building.id),photoFacades,careerDetail,...describe(district.root!)});
  }
 }finally{cells.dispose();wall.dispose();glass.dispose();}
}
writeFileSync(process.argv[2],JSON.stringify(out,null,2));console.log('details',out.details.length,'distant',out.distant.length);
