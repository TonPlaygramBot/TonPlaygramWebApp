import * as T from 'three';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {WORLD as STREET} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../tiranastreets/shared/world.mjs';
import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';
import {inside} from '../tirana-city-completion/placementCore.mjs';
import {facadeModules} from '../tirana-city-completion/facadeCore.mjs';
import {COMPLETION_MESHES} from '../tirana-city-completion/meshData.mjs';
import {petroMarketRow,petroMarketSteps,petroVjosaBay} from './petroMarketRow.mjs';
import {QUARTER} from './quarterData.mjs';
import {quarterFacadeParts} from './quarterCore.mjs';
import {eastFronts,eastFrontParts,VJOSA_HOST} from './eastFronts';
import {EastBalconies} from './eastBalconies';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';

const fronts=eastFronts(NEIGHBOURHOOD.buildings);
const kit='Tirana:Petro-Todi-facade-kit';
beforeEach(()=>{
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
});
afterEach(()=>vi.restoreAllMocks());

it('aligns upper bays with retained Petro Nini and Todi homes in both games and labels only numbered houses',()=>{
 const ids=new Set(fronts.map(f=>f.id));
 expect(ids.size).toBe(47);
 expect(fronts).toHaveLength(60);
 expect(fronts.reduce((n,f)=>n+f.columns*f.rows.length,0)).toBe(596);
 expect(fronts.filter(f=>f.id===VJOSA_HOST).map(f=>f.high)).toEqual(Array(4).fill(22.4));
 expect(fronts.filter(f=>f.address)).toHaveLength(20);
 const retained=[STREET,RACING].map(world=>world.buildings.filter(b=>ids.has(b.id)));
 for(const id of ids){
  const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
  for(const list of retained){
   const hosts=list.filter(b=>b.id===id);
   expect(hosts).toHaveLength(1);
   expect(hosts[0].p).toEqual(source.p);
   expect(hosts[0].h).toBe(fronts.find(f=>f.id===id)!.high);
  }
  const numbered=fronts.filter(f=>f.id===id&&f.address);
  if(numbered.length)expect(numbered.map(f=>f.address)).toEqual([source.tags['addr:housenumber']]);
 }
 const source=NEIGHBOURHOOD.buildings.find(b=>b.id===VJOSA_HOST);
 expect(eastFronts([{...source,h:6.4}])).toEqual([]);
 expect(eastFronts([{...source,p:source.p.map(([x,z]:number[])=>[x+.1,z])}])).toEqual([]);
 expect(eastFronts(NEIGHBOURHOOD.buildings,()=>true)).toEqual([]);
});

it('keeps each balcony above the shop strip, within its face and clear of neighbouring buildings and traffic',()=>{
 const roads=STREET.roads.filter(r=>!r.walk&&!r.tunnel&&r.a[0]>450&&r.a[0]<2450&&r.a[1]>0&&r.a[1]<800);
 const hosts=STREET.buildings.filter(b=>b.h>3.3&&b.p.some(([x,z])=>x>500&&x<2200&&z>0&&z<700));
 for(const f of fronts){
  const e=f.edge;
  const near=hosts.filter(b=>String(b.id)!==f.id&&b.p.some(([x,z])=>Math.hypot(x-e.x,z-e.z)<55));
  const lanes=roads.filter(r=>segmentDistance(e.x,e.z,r.a,r.b)<44);
  for(const close of [true,false]){
   const parts=eastFrontParts(f,close);
   expect(parts.length).toBeGreaterThan(0);
   const conflict=parts.find(p=>{
    const c=Math.cos(p.tilt),s=Math.abs(Math.sin(p.tilt));
    const w=(c*p.w+s*p.h)/2,h=(c*p.h+s*p.w)/2;
    const u=(p.x-e.x)*e.ux+(p.z-e.z)*e.uz;
    const d=(p.x-e.x)*e.nx+(p.z-e.z)*e.nz;
    if(Math.abs(u)+w>=e.length/2||d-p.d/2<-.0001||d+p.d/2>.98||
      p.y-h<f.base+3.02||p.y+h>f.base+f.high)return true;
    return [-1,1].some(side=>{
     const x=p.x+side*e.ux*w+e.nx*p.d/2,z=p.z+side*e.uz*w+e.nz*p.d/2;
     return near.some(b=>b.h>p.y-h&&inside(x,z,b.p,b.holes||[]))||
       lanes.some(r=>segmentDistance(x,z,r.a,r.b)<r.w/2+.38);
    });
   });
   expect(conflict,f.id).toBeUndefined();
  }
 }
});

it('streams complete façades with one instance batch, one plate atlas and bounded cleanup',()=>{
 const layer=new EastBalconies(null);
 const viewer={x:1759,z:423};
 expect(layer.group.children).toHaveLength(0);
 layer.update(viewer,false);
 expect(layer.group.children).toHaveLength(2);
 const mesh=layer.group.getObjectByName(kit) as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
 const plates=layer.group.getObjectByName('Tirana:Petro-Todi-addresses') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 expect(plates.geometry.drawRange.count).toBeGreaterThan(0);
 expect(mesh.count).toBeGreaterThan(0);
 expect(mesh.count).toBeLessThanOrEqual(2700);
 const version=mesh.instanceMatrix.version;
 layer.update(viewer,false);
 expect(mesh.instanceMatrix.version).toBe(version);
 layer.update({x:910,z:216},true);
 expect(mesh.count).toBeGreaterThan(0);
 expect(mesh.count).toBeLessThanOrEqual(1000);
 expect(plates.visible).toBe(false);
 layer.update({x:0,z:0},true);
 expect(layer.group.visible).toBe(false);
 const resources:{dispose:()=>void}[]=[mesh,mesh.geometry,mesh.material,plates.material,plates.material.map!,plates.geometry];
 const disposals=resources.map(resource=>vi.spyOn(resource,'dispose'));
 layer.dispose();layer.dispose();
 expect(layer.group.children).toHaveLength(0);
 for(const spy of disposals)expect(spy).toHaveBeenCalledTimes(1);
});

it.each(['street','fps'] as const)('reserves upper floors and removes the old 3.2 m market trims in the %s layer',profile=>{
 const layer=new TabakeveQuarterLayer({profile});
 try{
  layer.update(0,{x:910,z:216});
  expect(layer.ownsVjosa).toBe(true);
  // No generic door through the named restaurant. Preserve the same
  // entrance rule on other buildings, even with an identical footprint.
  const host=STREET.buildings.find(b=>b.id===VJOSA_HOST)!;
  const modules=(b:typeof host)=>facadeModules(b,{allowEstimatedHeight:true});
  expect(modules(host).some(p=>p.model==='entrance_bay')).toBe(false);
  expect(modules({...host,id:'other'}).some(p=>p.model==='entrance_bay')).toBe(true);
  expect(modules(host).some(p=>p.model==='window_bay'&&p.y>4)).toBe(true);
  const sill=Math.max(...COMPLETION_MESHES.models.window_bay.flatMap(part=>part.position.filter((_,i)=>i%3===2)));
  const bays=[...petroMarketRow(NEIGHBOURHOOD),petroVjosaBay(NEIGHBOURHOOD)!];
  for(const bay of bays){
   const shop=layer.group.getObjectByName(bay.name)!;
   expect(shop.position.toArray()).toEqual([bay.x,bay.y,bay.z]);
   const [trim,board]=shop.children as T.Mesh[];
   expect(board.position.z).toBeGreaterThan(sill);
   const xyz=trim.geometry.getAttribute('position');
   const depth=Array.from({length:xyz.count},(_,i)=>xyz.getZ(i));
   expect(Math.max(...depth)).toBeLessThan(1.03);
   for(const step of petroMarketSteps(bay))
    expect(depth.some(z=>Math.abs(z-step.z-step.depth/2)<.0001)).toBe(true);
  }
  const mesh=layer.group.getObjectByName(kit) as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
  expect(mesh.count).toBeGreaterThan(0);
  const stale=quarterFacadeParts({...QUARTER.buildings.find(b=>b.id===VJOSA_HOST),h:3.2});
  expect(stale.length).toBeGreaterThan(0);
  const matrix=new T.Matrix4(),pos=new T.Vector3();
  for(const child of layer.group.children){
   if(!(child instanceof T.InstancedMesh))continue;
   for(let i=0;i<child.count;i++){
    child.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);
    if(stale.some(p=>Math.hypot(p.x-pos.x,p.y-pos.y,p.z-pos.z)<.001))
     throw Error('Obsolete 3.2 m trim crossing the market');
   }
  }
 }finally{layer.dispose();}
});
