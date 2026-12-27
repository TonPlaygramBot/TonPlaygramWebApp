// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {InstancedMesh,Matrix4} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {indexPartyWalls,firstExposedRow,coveredTo} from '../tirana-neighbourhood/partyWalls.mjs';
import {mappedApartmentWindowRows} from '../tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {regionalWindowBayDimensions,regionalWindowHeight} from '../tirana-neighbourhood/wallWindows.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {facadeModules,mappedFacadeStoreys} from './facadeCore.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';

const hosts=NEIGHBOURHOOD.buildings;
const glass=(b:any,options={})=>facadeModules(b,{allowEstimatedHeight:true,...options}).filter(m=>m.model==='window_bay');
const sample={id:'fixture',h:30,levels:10,neighbourhood:true,tags:{building:'yes','building:levels':'10'},
  p:[[0,0],[31,0],[31,12],[0,12]]};

it('removes opposed fallback doors and buried bays on confirmed shared walls only',()=>{
 const find=(id:string)=>hosts.find(b=>b.id===id)!;
 for(const [left,right,model] of [
  ['318664711','318664721','entrance_bay'],
  ['318664721','318664711','entrance_bay'],
  ['206840680','405907476','window_bay']
 ]){
  const b=find(left),adjacent=find(right);
  const partyWalls=indexPartyWalls([b,adjacent]);
  const hidden=facadeEdges(b.p).filter(e=>partyWalls.get(e.a)===adjacent);
  expect(hidden.length).toBeGreaterThan(0);
  const before=facadeModules(b,{allowEstimatedHeight:true});
  const onJoint=(p:typeof before[number])=>hidden.some(e=>{
   const x=p.x-e.a[0],z=p.z-e.a[1],u=x*e.ux+z*e.uz;
   return u>0&&u<e.length&&Math.abs(x*e.nx+z*e.nz)<.1&&Math.abs(p.yaw-e.yaw)<1e-6;
  });
  expect(before.some(p=>p.model===model&&onJoint(p))).toBe(true);
  expect(facadeModules(b,{allowEstimatedHeight:true,partyWalls})).toEqual(before.filter(p=>!onJoint(p)));
 }
});

it('preserves exposed upper floors and gutters above a lower neighbour without buried fittings',()=>{
 const b={...sample,h:12.8,levels:4,tags:{building:'yes'},p:[[0,0],[15,0],[13,8],[1,8]]};
 const neighbour={h:6.4,p:b.p};
 const partyWalls=new WeakMap([[b.p[0],neighbour]]);
 const front=(p:{yaw:number})=>Math.cos(p.yaw)<-.999;
 const exposed=facadeModules(b,{allowEstimatedHeight:true,partyWalls}).filter(front);
 expect(exposed).toEqual(glass(b).filter(p=>front(p)&&p.y>neighbour.h));
 expect(exposed.length).toBeGreaterThan(0);
 const fittings=buildingDetails(b,undefined,partyWalls).filter(front);
 expect(fittings.some(p=>p.model==='gutter')).toBe(true);
 expect(fittings.every(p=>p.y>neighbour.h)).toBe(true);
 neighbour.h=b.h;
 expect(buildingDetails(b,undefined,partyWalls).filter(front)).toEqual([]);
});

it('aligns existing frames and sills to the projected shell without assigning residential features',()=>{
 const partyWalls=indexPartyWalls(hosts);
 let fitted=0,hidden=0;
 const cells=new Set<string>();
 for(const b of hosts){
  if(!mappedFacadeStoreys(b)||mappedApartmentWindowRows(b)||CIVIC_EXTERIORS.has(b.id))continue;
  const style=cityFacadeCharacter(b);
  const rows=windowRows(b).slice(1);
  const base=buildingGround(b),panes=glass(b,{partyWalls});
  let i=0;
  for(const e of facadeEdges(b.p)){
   const {columns,glassWidth}=regionalWindowBayDimensions(e.length,style);
   const first=firstExposedRow(rows,coveredTo(partyWalls.get(e.a),base));
   hidden+=columns*first;
   for(const row of rows.slice(first))for(let j=0;j<columns;j++){
    const p=panes[i++],u=(j+.5)*e.length/columns;
    const x=e.a[0]+e.ux*u+e.nx*.065,z=e.a[1]+e.uz*u+e.nz*.065;
    if(!p||p.flat||Math.hypot(p.x-x,p.y-base-row.y,p.z-z)>1e-6||
      Math.abs(p.scaleX!*1.34-glassWidth)>1e-6||
      Math.abs(p.scaleY!*1.51-regionalWindowHeight(row.height,style))>1e-6)throw Error('Mismatched pane on '+b.id);
   }
  }
  if(i!==panes.length)throw Error('Extra window on '+b.id);
  if(i){
   fitted++;
   cells.add(Math.floor(b.p[0][0]/960)+':'+Math.floor(b.p[0][1]/960));
  }
 }
 expect(fitted).toBeGreaterThan(1400);
 expect(cells.size).toBeGreaterThan(28);
 expect(hidden).toBeGreaterThan(500);
},90000);

it('preserves special sites, dedicated shops, unverified counts and the local civic datum',()=>{
 const legacy=glass({...sample,neighbourhood:false});
 for(const change of [{originalHeight:10},{name:'Landmark'},{minHeight:3},{roofShape:'gabled'},{part:true},
    {tags:{building:'yes'}},{tags:{...sample.tags,shop:'bakery'}},{tags:{...sample.tags,'building:levels':'?'}}]){
  expect(mappedFacadeStoreys({...sample,...change})).toBeNull();
 }
 expect(glass(sample,{publicShell:true})).toEqual(legacy);
 expect(glass(sample,{overlapsShop:Object.assign(()=>false,{upper:()=>true})})).toHaveLength(0);
 const offset={...sample,p:sample.p.map(([x,z])=>[x+6040,z+1000])};
 expect(buildingGround(offset)).toBeGreaterThan(0);
 expect(glass(offset)[0].y).toBeCloseTo(buildingGround(offset)+1.52*3);
});

it('fits regional ornaments to real rows and columns under the eight-level budget',()=>{
 const details=buildingDetails(sample);
 const windows=details.filter(p=>p.model==='window');
 expect(windows.length).toBeGreaterThan(0);
 expect(windows.every(p=>p.y===.52*3)).toBe(true);
 const neighbour={h:30,p:sample.p};
 const partyWalls=new WeakMap([[sample.p[0],neighbour]]);
 const exposed=buildingDetails(sample,undefined,partyWalls);
 expect(exposed.filter(p=>p.model==='balcony').length).toBeLessThan(details.filter(p=>p.model==='balcony').length);
 expect(windows.every(p=>Math.hypot(p.x-15.5,p.z)>2.4)).toBe(true);
 const rails=details.filter(p=>p.model==='balcony');
 expect(rails.length).toBeGreaterThan(0);
 const panes=glass(sample);
 for(const p of rails){
  expect(p.y).toBeLessThan(24);
  expect(panes.some(w=>Math.hypot(w.x-p.x,w.z-p.z)<.04&&Math.abs(w.y-p.y-.93)<.001)).toBe(true);
 }
});

it('uses aligned mobile instances with the baked kit before download',()=>{
 const b=hosts.find(b=>b.id==='173988967');
 const first=glass(b)[0];
 const spy=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(()=>new Promise(()=>{}));
 const layer=new FacadeCompletionLayer([b]);
 try{
  layer.update(0,first,true);
  const pose=new Matrix4().makeRotationY(first.yaw).multiply(new Matrix4().makeScale(first.scaleX!,first.scaleY!,1))
   .setPosition(first.x,first.y,first.z);
  const matrix=new Matrix4();
  expect(layer.group.children.some(mesh=>{
   if(!(mesh instanceof InstancedMesh)||!mesh.count||mesh.instanceMatrix.count!==900)return false;
   expect(mesh.count).toBeLessThanOrEqual(320);
   mesh.getMatrixAt(0,matrix);
   return pose.elements.every((x,index)=>Math.abs(x-matrix.elements[index])<.00025);
  })).toBe(true);
 }finally{layer.dispose();spy.mockRestore();}
});
