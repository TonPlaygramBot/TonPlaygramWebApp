// @vitest-environment node
import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {anchors} from '../tirana-tabakeve/eastAnchors.mjs';
import {bounds,inside,nearestPoint,spatialIndex} from './placementCore.mjs';
import {doorSeed} from './doorTrim';
import {addressRoads,addressLabel,AddressPlaques} from './addressPlaques';
import {facadeModules} from './facadeCore.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';

const building=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id);
const entrance=(b:any)=>facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;
const facade=building('265788333'),door=entrance(facade);
const matrix=(p:typeof door)=>new T.Matrix4().makeRotationY(p.yaw).setPosition(p.x,p.y,p.z);
const batch=(root:T.Group)=>root.getObjectByName('Tirana:street-address-plaques') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
afterEach(()=>vi.unstubAllGlobals());
function capture(){
  const text:string[]=[];
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),fillText:(s:string)=>text.push(s)},
    {get:(t,k)=>Reflect.get(t,k)??(()=>{})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  return text;
}

it('pins retained OSM house numbers to existing doors facing their tagged street, clear of other buildings',()=>{
  const neighbours=spatialIndex(NEIGHBOURHOOD.buildings,b=>bounds(b.p),32);
  const streets=new Set<string>();
  expect(Object.keys(addressRoads)).toHaveLength(17);
  for(const [id,[slot,segment]] of Object.entries(addressRoads)){
    const b=building(id),entry=entrance(b);
    expect(doorSeed(b,entry),id).toBeDefined();
    expect(anchors.some(([host])=>host===id)).toBe(false);
    const road=NEIGHBOURHOOD.roads[slot];
    expect(road.id).toBe(segment);
    expect(addressLabel(b,entry)).toEqual({number:b.tags['addr:housenumber'],street:road.name});
    expect(road.name).toBe(b.tags['addr:street']);
    streets.add(road.name);
    const {x,z,yaw}=entry,[u,v]=nearestPoint([x,z],road.a,road.b);
    const d=Math.hypot(u-x,v-z),near=neighbours(x,z,d);
    for(let t=.15;t<d-road.w/2;t+=.15){
      for(const k of [-.44,0,.44]){
        const blocked=near.some(host=>inside(x+(u-x)*t/d+k*Math.cos(yaw),z+(v-z)*t/d-k*Math.sin(yaw),host.p));
        expect(blocked,id).toBe(false);
      }
    }
  }
  expect(streets.size).toBeGreaterThanOrEqual(12);
  expect(addressLabel({...facade,tags:{}},door)).toBeUndefined();
  expect(addressLabel({...facade,tags:{...facade.tags,'addr:street':'unmapped'}},door)).toBeUndefined();
  expect(addressLabel(facade,{...door,yaw:door.yaw+Math.PI})).toBeUndefined();
  expect(addressLabel(facade,{...door,buildingId:'other'})).toBeUndefined();
});

it('clips artwork to the fixed transom, reuses the atlas, bounds draws and disposes all GPU resources',()=>{
  const text=capture(),root=new T.Group(),plates=new AddressPlaques(root);
  const doors=Array.from({length:6},()=>({...door}));
  for(const d of doors)plates.register(facade,d);
  function refresh(battery=false,x=door.x){
    plates.reset();
    for(const d of doors)plates.include(d,matrix(d),{x,z:d.z},battery);
    plates.flush();
  }
  refresh(false,door.x+46);
  expect(root.children).toHaveLength(0);
  refresh();
  const mesh=batch(root),geo=mesh.geometry,mat=mesh.material,map=mat.map!;
  const version=map.version;
  expect(text).toEqual(Array(4).fill(['35','Rruga Fortuzi']).flat());
  expect(root.children).toHaveLength(1);
  expect(geo.drawRange.count/3).toBe(48);
  const inverse=matrix(door).invert();
  for(let j=0;j<geo.attributes.position.count;j++){
    const p=new T.Vector3().fromBufferAttribute(geo.attributes.position,j).applyMatrix4(inverse);
    expect(p.x).toBeGreaterThan(.04);
    expect(p.x).toBeLessThan(.94);
    expect(p.y).toBeGreaterThan(.87);
    expect(p.y).toBeLessThan(1.145);
    expect(p.z).toBeGreaterThan(.1524);
    expect(p.z).toBeLessThan(.245);
    const u=geo.attributes.uv.getX(j)*4;
    expect(Math.floor(u)).toBe(Math.floor(j/24));
  }
  refresh(true);
  expect(geo.drawRange.count/3).toBe(24);
  expect(map.version).toBe(version);
  refresh(true,door.x+23);
  expect(mesh.visible).toBe(false);
  expect(geo.drawRange.count).toBe(0);
  let freed=0;
  for(const resource of [map,geo,mat])resource.addEventListener('dispose',()=>freed++);
  plates.dispose();plates.dispose();refresh();
  expect(freed).toBe(3);
  expect(root.children).toHaveLength(0);
});

it('streams the exact house number with its entrance through the shared facade layer',()=>{
  const text=capture(),layer=new FacadeCompletionLayer([facade]);
  try{
    layer.update(0,door);
    expect(text).toEqual(['35','Rruga Fortuzi']);
    expect(batch(layer.group).visible).toBe(true);
    layer.update(1,{x:0,z:0});
    expect(batch(layer.group).visible).toBe(false);
    layer.update(2,door,true);
    expect(batch(layer.group).visible).toBe(true);
  }finally{layer.dispose();}
});
