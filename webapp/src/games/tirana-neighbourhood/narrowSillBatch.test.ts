import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';

// Compare whole rendered attributes, not just vertex counts. Opaque trim
// triangle order may change when consolidated, but each triangle must retain
// all nine surface/normal/color coordinates and UVs, in original winding.
function fingerprints(group:T.Group) {
 const result:unknown[]=[];
 group.traverse(node=>{
  if(!(node instanceof T.Mesh))return;
  const geo=node.geometry, names=Object.keys(geo.attributes).sort();
  const rows=Array.from({length:geo.getAttribute('position').count},(_,i)=>names.flatMap(name=>{
   const a=geo.getAttribute(name);
   return Array.from({length:a.itemSize},(_,k)=>a.array[i*a.itemSize+k]||0);
  }));
  const normal=geo.index?rows:rows.filter((_,i)=>i%3===0).map((_,i)=>JSON.stringify(rows.slice(i*3,i*3+3))).sort();
  result.push({name:node.name,attributes:names,normal,index:geo.index?Array.from(geo.index.array):null});
 });
 return result;
}
it('consolidates battery sill buffers without changing the actual rendering attributes',()=>{
 const ids=new Set(['462618222','712376981','1488055163','249222792','344111028']);
 const buildings=WORLD.buildings.filter(b=>ids.has(String(b.id)));
 const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells(buildings,wall,glass,true,false,true,true);
 const internal=cells as unknown as {battery:boolean};
 internal.battery=false;
 const ordinary=cells.build(buildings,true,true);
 internal.battery=true;
 const battery=cells.build(buildings,true,true);
 try {
  expect(fingerprints(battery)).toEqual(fingerprints(ordinary));
 } finally {
  for(const group of [ordinary,battery])group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  cells.dispose();wall.dispose();glass.dispose();
 }
});
