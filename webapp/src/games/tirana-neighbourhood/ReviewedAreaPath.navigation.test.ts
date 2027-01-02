import {describe,it,expect} from 'vitest';
import {Mesh,Group,Raycaster,Vector3} from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {roadRing,staticRoadBends,subtractConvex,signedArea,type Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {streetSurfaceStyle,reviewedSurface} from './streetCorridorMaterial.mjs';
import {pavementFinish} from '../tirana-environment/pavementFinish.mjs';
import {reviewedAreaPathDuplicate} from './reviewedAreaPath';
import {UrbanRoadCells} from './UrbanRoadCells';
import {pavingCell} from '../tirana-environment/roadSurfaceRegistry';
import {insideRing} from '../tirana-environment/surfaceCore.mjs';
const sourceRoads:readonly Road[]=WORLD.roads;
const boundary=sourceRoads.find(r=>r.id==='1169650884:11')!;
const cycle=sourceRoads.find(r=>r.id==='671536310:16')!;
const bends=staticRoadBends(WORLD.roads);
const adjacent=sourceRoads.filter(r=>r.id==='23819938:2'||r.id==='23819938:3');
const exposed=[-278.37,1396.9];
describe('reviewed native cycleway surface ownership',()=>{
 it('proves the exact area ribbon is contained at the same height by the tagged cycleway',()=>{
  const inner=roadRing(boundary,boundary.w,.06,bends)!,outer=roadRing(cycle,cycle.w,.06,bends)!;
  expect(Math.abs(signedArea(inner))).toBeCloseTo(27.210823,5);
  expect(subtractConvex(inner,outer).reduce((area,ring)=>area+Math.abs(signedArea(ring)),0)).toBeCloseTo(0,6);
  const finish=(r:Road)=>{const s=reviewedSurface(r);return pavementFinish(s,streetSurfaceStyle(s));};
  expect(finish(boundary)).toBe(28);expect(finish(cycle)).toBe(0);
  expect(reviewedAreaPathDuplicate(WORLD.roads,bends)).toBe(boundary);
  expect(sourceRoads.find(r=>r.id===boundary.id)).toBe(boundary);
 });
 it('fails closed if the primary strip, source tags, level, nodes or footprint are changed',()=>{
  expect(reviewedAreaPathDuplicate([boundary],bends)).toBeUndefined();
  expect(reviewedAreaPathDuplicate([boundary,{...cycle,w:2.3}],bends)).toBeUndefined();
  expect(reviewedAreaPathDuplicate([boundary,{...cycle,layer:1}],bends)).toBeUndefined();
  expect(reviewedAreaPathDuplicate([boundary,{...cycle,a:[cycle.a[0]+.1,cycle.a[1]]}],bends)).toBeUndefined();
  expect(reviewedAreaPathDuplicate([boundary,{...cycle,tags:{...cycle.tags,foot:'yes'}}],bends)).toBeUndefined();
  expect(reviewedAreaPathDuplicate([{...boundary,nodeA:'other'},cycle],bends)).toBeUndefined();
 });
 it('actual Career district publishes only cycle strip, without deleting either source',()=>{
  const layer=new UrbanRoadCells(false,true,undefined,true);
  // Real production district generator, exact native four-record fixture;
  // other districts/lighting are omitted. Source ownership is separate
  // from the local geometry batch. Downward ray verifies visible coverage.
  const native=[boundary,cycle,...adjacent];
  const district={key:'area-pair-proof',roads:native,bounds:[-282,1385,-260,1438],used:0,root:undefined as Group|undefined};
  try{
   [...layer['buildDistrict'](district)];
   expect(district.roads).toBe(native);expect(district.roads).toEqual([boundary,cycle,...adjacent]);
   const meshes:Mesh[]=[];district.root!.traverse(o=>{if(o instanceof Mesh)meshes.push(o)});
   expect(meshes.length).toBeGreaterThan(0);
   const walk=meshes.filter(mesh=>mesh.material===layer['pavement']);
   const seen=new Set<number>();for(const mesh of walk){const g=mesh.geometry,mat=g.getAttribute('corridorMaterial'),index=g.index;
    if(mat&&index)for(let i=0;i<index.count;i++)seen.add(mat.getX(index.getX(i)));}
   expect([...seen].sort((a,b)=>a-b)).toEqual([0]);
   district.root!.visible=true;district.root!.updateMatrixWorld(true);
   const ray=new Raycaster(new Vector3(exposed[0],5,exposed[1]),new Vector3(0,-1,0));
   expect(ray.intersectObjects(meshes)[0].object).toBe(walk[0]);
   expect(adjacent.every(r=>!insideRing(exposed,roadRing(r,r.w,.06,bends)!))).toBe(true);
  }finally{layer.dispose();}
 },30000);
 it('leaves the actual higher nearby paver detail and both source paths intact',()=>{
  const layer=new UrbanRoadCells(false,true,undefined,true);
  try{
   // At this location the existing higher nearby sidewalk detail covers the
   // exposed margin. Preserve its actual source owners; the base correction
   // improves only first-frame/distant geometry, not settled near paving.
   const cell=layer['cells'].get('-2:5')!;
   expect(cell.roads).toContain(boundary);expect(cell.roads).toContain(cycle);
   const donors=[...pavingCell(cell,bends)].filter(item=>item!==undefined);
   const owned=donors.filter(item=>item.r.id===boundary.id||item.r.id===cycle.id);
   expect(owned).toEqual([]);
   const at=donors.filter(item=>[exposed,[-279.1,1393],[-277.6,1400.8]].some(pt=>insideRing(pt,item.polygon[0])));
   const ids=[...new Set(at.map(item=>item.r.id))].sort();
   expect(ids).toEqual(['23819938:2','23819938:3']);
   expect(at.every(item=>pavementFinish(item.r,item.base,item.right)===28)).toBe(true);
  }finally{layer.dispose();}
 },30000);
});
