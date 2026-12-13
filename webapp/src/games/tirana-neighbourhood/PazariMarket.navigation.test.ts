import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/centralWorld.mjs';
import {MARKET_ID,NINE_STOREY_IDS} from '../tirana-city-source/oldTownExterior.mjs';
import {URBAN_MONUMENTS} from '../tirana-landmarks/urbanMonuments.mjs';
import type {StreetLifeData} from '../tirana-street-life/registry.mjs';
import {pazariMarket} from './PazariMarket';
import {cycleDisplays,dibraElevations,monumentSides,tahsinForecourt} from './DibraTrade';
import {releaseOldTown} from './OldTownParts';

afterEach(()=>vi.restoreAllMocks());
const ring=WORLD.buildings.find(b=>b.id===MARKET_ID)!.p;
const streets:StreetLifeData={
 acquired:'',attribution:'',license:'',trees:[],advertising:[],stops:[],
 storefronts:[{id:'node/4464782049',buildingId:'1197088779',kind:'shop',shop:'bicycle',name:'Pilot.al',
  width:4.8,x:405.868,z:-141.42,yaw:-2.873,point:[],placementAccuracy:'',terrace:false}],
 fuel:[{id:'way/735269860',canopy:true,name:'Bolv-Oil',street:'Rruga Hoxha Tahsin',ring:null,
  x:627.072,z:-295.733,yaw:-2.552,width:6.748,depth:3.34,point:[],placementAccuracy:''}]
};
function instances(group:T.Group,check:(center:T.Vector3,bounds:T.Box3,mesh:T.InstancedMesh)=>void){
 const matrix=new T.Matrix4(),pos=new T.Vector3();
 for(const mesh of group.children){
  if(!(mesh instanceof T.InstancedMesh))continue;
  mesh.geometry.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   check(pos.setFromMatrixPosition(matrix),mesh.geometry.boundingBox!.clone().applyMatrix4(matrix),mesh);
  }
 }
}

it('keeps booths inside the actual pavilion and clears the central aisle, with one shared inscription sheet',()=>{
 const noop=()=>{};
 const text=vi.fn(),ctx={fillText:text,translate:noop,save:noop,restore:noop,beginPath:noop,arc:noop,
  ellipse:noop,fillRect:noop,strokeRect:noop,fill:noop};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const before=structuredClone(ring);
 const {hall,display}=pazariMarket(ring)!;
 expect(ring).toEqual(before);
 expect(pazariMarket([[0,0],[2,0],[2,2],[0,2]])).toBeUndefined();
 expect(text.mock.calls.map(c=>c[0])).toContain('PAZARI I RI');
 expect(text.mock.calls.map(c=>c[0])).toContain('MOLLË');
 expect(hall.children).toHaveLength(2);
 expect(display.children).toHaveLength(2);
 let low=0,fruit=0;
 const a=ring[0],b=ring[1],dx=b[0]-a[0],dz=b[1]-a[1],width=Math.hypot(dx,dz);
 for(const group of [hall,display])instances(group,(p,box,mesh)=>{
  const u=((p.x-a[0])*dx+(p.z-a[1])*dz)/width;
  const v=((p.z-a[1])*dx-(p.x-a[0])*dz)/width;
  if(!(u>0&&u<width&&v>0&&v<38.68&&box.min.y>.07&&box.max.y<8.1))throw Error(mesh.name+' outside market');
  if(p.y<2){
   low++;
   if(Math.abs(u-width/2)<1.9)throw Error('central aisle blocked');
  }
  if(mesh.name.endsWith('produce'))fruit++;
 });
 expect(low).toBeGreaterThan(1200);
 expect(fruit).toBeGreaterThan(1100);
 const label=hall.children[1] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const release=vi.spyOn(label.material.map!,'dispose');
 const instanceRelease=vi.spyOn(display.children[0] as T.InstancedMesh,'dispose');
 for(const group of [hall,display]){releaseOldTown(group);releaseOldTown(group);}
 expect(release).toHaveBeenCalledTimes(1);
 expect(instanceRelease).toHaveBeenCalledTimes(1);
});

it('reserves the existing rack, mapped shop and canopy IDs, suppressing all additions inside a race mask',()=>{
 const racks=[{id:'node/6847572247',x:268.58,z:-144.07,count:4,capacity:8,yaw:1,source:''}];
 const all=()=>true,none=()=>false,base=()=>.23;
 const bikes=cycleDisplays(racks,streets,none,base);
 expect((bikes.children.find(o=>o.name.endsWith('wheels')) as T.InstancedMesh).count).toBe(18);
 expect(cycleDisplays(racks,streets,all,base).children).toHaveLength(0);
 expect(tahsinForecourt(streets,all).children).toHaveLength(0);
 expect(monumentSides(URBAN_MONUMENTS,all).children).toHaveLength(0);
 const station=tahsinForecourt(streets,none);
 expect(station.children).toHaveLength(1);
 const host=streets.fuel[0];
 instances(station,p=>{
  const dx=p.x-host.x,dz=p.z-host.z;
  const u=dx*Math.cos(host.yaw)-dz*Math.sin(host.yaw),v=dz*Math.cos(host.yaw)+dx*Math.sin(host.yaw);
  if(Math.abs(u)>host.width/2||Math.abs(v)>host.depth/2)throw Error('outside canopy');
 });
 const plinth=monumentSides(URBAN_MONUMENTS,none);
 expect(plinth.children).toHaveLength(1);
 for(const g of [station,bikes,plinth])releaseOldTown(g);
});

it('keeps nine-storey additions off ground-floor shops and unrelated façades',()=>{
 const blocks=WORLD.buildings.filter(b=>NINE_STOREY_IDS.includes(b.id));
 expect(blocks).toHaveLength(4);
 for(const block of blocks){
  const details=dibraElevations([block]);
  expect(details.children).toHaveLength(2);
  instances(details,(_,box)=>{if(box.min.y<3.2||box.max.y>block.h)throw Error('outside upper floors');});
  releaseOldTown(details);
 }
 expect(dibraElevations([{...blocks[0],id:'unrelated'}]).children).toHaveLength(0);
});
