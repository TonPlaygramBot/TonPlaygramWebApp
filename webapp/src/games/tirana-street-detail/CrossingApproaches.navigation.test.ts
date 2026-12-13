import {expect,it,vi} from 'vitest';
import * as T from 'three';
import type {Decal} from './roadDetailCore.mjs';
import {roadBandGeometry} from './RoadBandGeometry';
import {paintBatches} from './PriorityStencils';
import {StreetDetailLayer} from './StreetDetailLayer';
import {CrossingSlopes} from '../tirana-neighbourhood/sidewalkLevels';

vi.mock('../tiranastreets/shared/streetLayout.mjs',()=>({SIDEWALK_HEIGHT:.23}));

const zone={x:0,z:0,dx:1,dz:0,length:3.73,half:1.36};
const pair:Decal[]=[-1.25,1.25].map(z=>({
 x:0,z,w:5.56,d:.215,yaw:0,kind:'marked-walk',node:'one',reserved:zone
}));

it('reserves the same pair on both sidewalk lips, once per source node',()=>{
 const ramps=new CrossingSlopes([],pair);
 for(const sign of [-1,1]){
  const box=new T.Box3(new T.Vector3(3.5*sign-.2,0,-.5),new T.Vector3(3.5*sign+.2,1,.5));
  expect(ramps.candidates(box)).toEqual([zone]);
 }
 expect(paintBatches(pair,[]).get('mapped-zebra')).toEqual(pair);
 expect(paintBatches(pair,[],(x,z)=>z>0).get('mapped-zebra')).toEqual([]);
});

it('short profiles include a crown, a buried skirt, fasteners and finite surface normals',()=>{
 for(const bump of [true,false]){
  const g=roadBandGeometry(bump);
  g.computeBoundingBox();
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),color=g.getAttribute('color');
  expect(p.count).toBe(color.count);
  expect(p.count/3).toBeLessThanOrEqual(bump?650:115);
  expect(g.boundingBox!.min.y).toBeLessThan(0);
  expect(g.boundingBox!.max.y).toBeCloseTo(bump?.0528:.009);
  expect(g.boundingBox!.max.x).toBeLessThanOrEqual(.5);
  expect(g.boundingBox!.max.z).toBeLessThanOrEqual(.5);
  for(let i=0;i<n.count;i++){
   if(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))<.99||n.getY(i)<-.001)
    throw Error('Incorrect road band winding at '+i);
  }
  g.dispose();
 }
});

it('keeps two profile batches across views and releases their buffers once',()=>{
 const surfaces=['road-bump','rumble-strip'].map((kind,i)=>({
  x:10+i*120,z:0,w:5.36,d:i?1.52:.54,kind,yaw:.1
 }));
 const layer=new StreetDetailLayer({roads:[],buildings:[]},{
  decals:[...pair,...surfaces],accuracy:'test',cycles:[],posts:[]
 });
 const meshes=surfaces.map(p=>layer.group.getObjectByName('Street paint:'+p.kind) as T.InstancedMesh);
 layer.update(1,{x:0,z:0},true);
 expect(meshes.map(m=>m.count)).toEqual([1,0]);
 layer.update(2,{x:0,z:0},false);
 expect(meshes.map(m=>m.count)).toEqual([1,1]);
 const resources=meshes.flatMap(m=>[vi.spyOn(m,'dispose'),vi.spyOn(m.geometry,'dispose')]);
 layer.dispose();layer.dispose();
 for(const release of resources)expect(release).toHaveBeenCalledTimes(1);
});
