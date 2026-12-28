import {afterEach,expect,it,vi} from 'vitest';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {modelFractures} from './paneFracture';
import {markVan, createVan, vanBay, crackLimit} from './parkedVan.mjs';
import {createTrucks,moveTrucks,serviceTruck} from './waterCycle.mjs';
import {createWaterFleet} from './waterFleet';
import {markStreet} from './streetStatus.mjs';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

function canvas() {
  vi.stubGlobal('Path2D',class {});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillText:vi.fn(),fillRect:vi.fn(),save:vi.fn(),restore:vi.fn(),translate:vi.fn(),transform:vi.fn(),
    moveTo:vi.fn(),lineTo:vi.fn(),beginPath:vi.fn(),stroke:vi.fn(),fill:vi.fn(),
    createLinearGradient:()=>({addColorStop:vi.fn()})
  } as unknown as CanvasRenderingContext2D);
}
async function vehicle(name:string) {
  const bytes=await readFile('public/assets/tirana-streets/albanian-forces/glb/'+name+'.glb');
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'');
  scene.rotation.y+=Math.PI/2;
  const box=new T.Box3().setFromObject(scene);
  scene.position.sub(box.getCenter(new T.Vector3()));
  scene.position.y+=box.getSize(new T.Vector3()).y/2;
  return scene;
}

it('projects a local fracture onto only the selected van pane, with bounded replay and chips',async()=>{
  canvas();
  const scene=await vehicle('fnsh_armored_van');
  const glass=modelFractures(scene,'Sprinter_windows','van')!;
  const van=createVan();
  const c=Math.cos(vanBay.yaw),s=Math.sin(vanBay.yaw);
  function contact(z:number,y:number,t:number) {
    return markVan(van,t,{kind:'chalk',author:-1},{van:true,y,
      x:vanBay.x-1.33*c+z*s,z:vanBay.z+1.33*s+z*c,nx:c,nz:-s});
  }
  expect(contact(-1.57,.46,0)).toBe(false);
  expect(contact(-1.14,1.58,0)).toBe(false);
  expect(van.cracked).toBe(false);
  expect(contact(-1.57,1.58,1)).toBe(true);
  const hits=van.glassHits!;
  expect(hits[0].z).toBeCloseTo(-1.57);
  glass.update(hits,1.13,false);
  const mesh=glass.group.children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  expect(mesh.visible).toBe(true);
  expect(mesh.children[0].visible).toBe(true);
  const vertices=mesh.geometry.getAttribute('position');
  const projected=new T.Box3();
  for (const i of mesh.geometry.index!.array.slice(0,mesh.geometry.drawRange.count)) {
    projected.expandByPoint(new T.Vector3().fromBufferAttribute(vertices,i));
  }
  expect(projected.max.x).toBeLessThan(-.8);
  expect(projected.min.z).toBeGreaterThan(-2.2);
  expect(projected.max.z).toBeLessThan(-1.2);
  expect(mesh.material.map!.wrapS).toBe(T.ClampToEdgeWrapping);
  const fragment=mesh.children[0] as T.Mesh;
  const copy=fragment.geometry.attributes.position.array.slice();
  const uv=mesh.geometry.attributes.uv.array.slice();
  const version=mesh.material.map!.version;
  const revision=mesh.geometry.index!.version;
  glass.update(hits.map(h=>({...h})),1.13,false);
  expect(mesh.geometry.index!.version).toBe(revision);
  expect(mesh.material.map!.version).toBe(version);
  expect(mesh.geometry.index!.updateRanges[0].count).toBe(mesh.geometry.drawRange.count);
  expect(mesh.geometry.index!.updateRanges[0].count).toBeLessThan(mesh.geometry.index!.count);
  const cloud=()=>new T.Box3().setFromBufferAttribute(fragment.geometry.attributes.position as T.BufferAttribute);
  const first=cloud().getCenter(new T.Vector3());
  expect(fragment.geometry.attributes.color.itemSize).toBe(4);
  glass.update(hits,1.13,false);
  expect(fragment.geometry.attributes.position.array).toEqual(copy);
  glass.update(hits,1.36,false);
  const falling=cloud().getCenter(new T.Vector3());
  expect(falling.x).toBeLessThan(first.x);
  expect(falling.y).toBeLessThan(first.y-.2);
  expect(mesh.geometry.attributes.uv.array).toEqual(uv);
  expect(mesh.material.map!.version).toBe(version);
  expect(mesh.material.map!.repeat.toArray()).toEqual([1,1]);
  glass.update(hits,1.62,false);
  expect(cloud().min.y).toBeGreaterThan(0);
  glass.update(hits,1.13,true);
  expect(mesh.visible).toBe(true);
  expect(fragment.visible).toBe(false);
  glass.update(hits,1.7,false);
  expect(fragment.visible).toBe(false);
  expect(mesh.visible).toBe(true);
  // The angled A-pillar has glass deeper inside the van. A side contact
  // there must not appear on the windscreen, but a front hit should.
  glass.update([{x:-1.23,y:1.73,z:-2.12,flank:true,at:1}],1.8,false);
  expect(mesh.visible).toBe(false);
  glass.update([{x:.12,y:1.55,z:-3.51,flank:false,at:1}],1.8,false);
  expect(mesh.visible).toBe(true);
  for(const i of mesh.geometry.index!.array.slice(0,mesh.geometry.drawRange.count)) {
    expect(vertices.getZ(i)).toBeLessThan(-1.8);
  }
  for(let i=0;i<8;i++)contact(.12+i*.03,1.44,3+i);
  glass.update(hits,11,false);
  expect(hits).toHaveLength(crackLimit);
  expect(glass.group.children).toHaveLength(crackLimit);
  expect(glass.group.children[0]).toBe(mesh);
  glass.update([],12,false);
  expect(mesh.visible).toBe(false);
  const release=vi.spyOn(mesh.material.map!,'dispose');
  glass.dispose();
  expect(release).toHaveBeenCalledTimes(1);
});

it('the actual patrol hatch has one isolated timed fracture',async()=>{
  canvas();
  const scene=await vehicle('patrol_hatch');
  const glass=modelFractures(scene,'glass','patrol')!;
  glass.update([glass.staged],.2,false);
  expect(glass.group.children).toHaveLength(1);
  expect(glass.group.children[0].visible).toBe(true);
  glass.dispose();
});

it('cab glass only appears on the marked half, moves with its rig and clears on service',()=>{
  canvas();
  const shade=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial());
  const fleet=createWaterFleet(shade);
  const trucks=createTrucks(0,4);
  const truck=trucks[0];
  const c=Math.cos(truck.yaw),s=Math.sin(truck.yaw);
  const event={vehicle:0,material:'glass',x:truck.x+.5*c-3.42*s,y:2.38,
    z:truck.z-.5*s-3.42*c,nx:s,nz:c};
  expect(markStreet({session:{mode:'free'},duel:{},trucks},{author:-1,kind:'chalk'},event)).toBe(true);
  moveTrucks(trucks,.09);
  fleet.update(5,false,false,trucks);
  const glass=fleet[truck.model as 'white'|'black'].getObjectByName('Cab · glass chip') as T.Mesh;
  expect(glass.visible).toBe(true);
  for(const i of glass.geometry.index!.array.slice(0,glass.geometry.drawRange.count))expect(glass.geometry.attributes.position.getX(i)).toBeGreaterThan(.03);
  expect(fleet.reserve.getObjectByName('Cab · glass chip')).toBeUndefined();
  serviceTruck(truck,0);
  fleet.update(6,false,false,trucks);
  expect(glass.visible).toBe(false);
  fleet.dispose(); shade.geometry.dispose(); shade.material.dispose();
});
