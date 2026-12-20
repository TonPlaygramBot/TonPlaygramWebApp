// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Matrix4,InstancedMesh} from 'three';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {wallWindowProjection} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {facadeModules,mappedEntrance} from './facadeCore.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
import {inside} from './placementCore.mjs';
import {ENTRANCE_POINTS} from './entrancePoints.mjs';

const hosts=NEIGHBOURHOOD.buildings.filter(b=>Object.hasOwn(ENTRANCE_POINTS,b.id));
const doors=(b:any)=>facadeModules(b,{allowEstimatedHeight:true}).filter(p=>p.model==='entrance_bay');

it('places one doorway at each matching way vertex and sends the normal toward the exterior',()=>{
 expect(hosts.length).toBe(Object.keys(ENTRANCE_POINTS).length);
 expect(hosts.length).toBeGreaterThan(60);
 const cells=new Set<string>();
 for(const b of hosts){
  expect(CIVIC_EXTERIORS.has(String(b.id))).toBe(false);
  const [node,i,, , ,x,z]=ENTRANCE_POINTS[b.id];
  expect(node).toBeGreaterThan(0);
  expect(b.p[i]).toEqual([x,z]);
  cells.add(Math.floor(x/960)+':'+Math.floor(z/960));
  const results=doors(b);
  expect(results,b.id).toHaveLength(1);
  const door=results[0];
  expect([door.x,door.y,door.z]).toEqual([x,buildingGround(b)+1.25,z]);
  expect(door.scaleX).toBeGreaterThan(.66);
  expect(door.scaleX).toBeLessThanOrEqual(1);
  const dx=Math.sin(door.yaw),dz=Math.cos(door.yaw);
  expect(inside(x+dx*.3,z+dz*.3,b.p)).toBe(false);
  expect(inside(x-dx*.3,z-dz*.3,b.p)).toBe(true);
  const edges=facadeEdges(b.p);
  for(const edge of [edges[i],edges[(i+edges.length-1)%edges.length]]){
   const span=wallWindowProjection(b,windowRows(b),edge.length,undefined,true,true);
   if(span){
    const pitch=edge.length/span.columns;
    const paneWidth=(span.size>>8)*pitch/255;
    expect((pitch-paneWidth)/2).toBeGreaterThan(1.375*door.scaleX!+.08);
   }
  }
  const regional=buildingDetails(b);
  expect(regional.some(p=>p.model==='porch')).toBe(false);
  for(const p of regional)if(p.model==='downpipe'||p.model==='window'&&p.y<buildingGround(b)+2.6)
    expect(Math.hypot(p.x-x,p.z-z)).toBeGreaterThan(1.375*door.scaleX!+(p.model==='window'?.9:.065));
 }
 expect(cells.size).toBeGreaterThan(12);
});

it('retires changed geometry, respects an intervening shop and leaves unreviewed buildings on their existing path',()=>{
 const host=hosts[0],slot=ENTRANCE_POINTS[host.id][1];
 const edited=structuredClone(host);
 edited.p[slot][0]+=.01;
 expect(mappedEntrance(edited,facadeEdges(edited.p))).toBeUndefined();
 expect(mappedEntrance({...host,part:true},facadeEdges(host.p))).toBeUndefined();
 expect(mappedEntrance({...host,tags:{...host.tags,shop:'bakery'}},facadeEdges(host.p))).toBeUndefined();
 const [door]=doors(host);
 const overlapsShop=Object.assign((id:string|number,x:number,z:number)=>id===host.id&&x===door.x&&z===door.z,{upper:()=>false});
 expect(facadeModules(host,{allowEstimatedHeight:true,overlapsShop}).some(m=>m.model==='entrance_bay')).toBe(false);
 expect(doors({...host,id:'unmapped'})).toHaveLength(1);
 expect(doors({...host,id:'unmapped'})[0].x).not.toEqual(door.x);
});

it('uses the fitted transform for the existing baked kit, GLB and trim on mobile',async()=>{
 const b=hosts.find(b=>b.id==='331537877')!;
 const door=doors(b)[0];
 expect(door.scaleX).toBeLessThan(1);
 const bytes=await readFile(new URL('../../../public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
 const kit=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
 const spy=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(kit);
 const layer=new FacadeCompletionLayer([b]);
 try{
  const matrix=new Matrix4(),expected=new Matrix4().makeRotationY(door.yaw)
   .multiply(new Matrix4().makeScale(door.scaleX!,1,1)).setPosition(door.x,door.y,door.z);
  for(const t of [0,1]){
   layer.update(t,door,true);
   const instances=layer.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.count>0);
   function matches(m:InstancedMesh,pose:Matrix4){
    m.getMatrixAt(0,matrix);
    return matrix.elements.every((v,i)=>Math.abs(v-pose.elements[i])<.00025);
   }
   expect(instances.some(m=>m.name.endsWith('-door')&&matches(m,expected))).toBe(true);
   // Baked vertices include the local transform. The GLB keeps it on the node.
   for(const part of ['dark','glass','frame','steel']){
    const node=kit.scene.getObjectByName('entrance_bay__'+part)!;
    const pose=t?expected.clone().multiply(node.matrixWorld):expected;
    expect(instances.some(m=>m.instanceMatrix.count===180&&matches(m,pose)),part).toBe(true);
   }
   if(!t)await vi.waitFor(()=>expect(layer.group.userData.source).toBe('Blender glTF kit'));
  }
 }finally{layer.dispose();spy.mockRestore();}
});
