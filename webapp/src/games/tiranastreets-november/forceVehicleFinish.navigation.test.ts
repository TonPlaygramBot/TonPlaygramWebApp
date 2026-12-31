// @vitest-environment jsdom
import {readFile} from 'node:fs/promises';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {finishCareerForceVehicle} from './forceVehicleFinish';
import {pyramidVans} from './revolucion/pyramidVans';
import {createWaterFleet} from './revolucion/waterFleet';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

it('fits the original rear 112 numbers to both sides of the shipped v2 vehicle shells',async()=>{
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  for(const id of ['patrol_hatch','patrol_sedan','shqiponja_compact','fnsh_armored_van','police_van']){
    const bytes=await readFile('public/assets/tirana-streets/albanian-forces/glb/'+id+'.glb');
    const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'');
    scene.updateMatrixWorld(true);
    const mesh=scene.getObjectByName(id==='fnsh_armored_van'?'Batch_Pearl_white_paint':'Batch_Deep_blue_enamel') as T.Mesh;
    const p=mesh.geometry.attributes.position,original=p.clone();
    const door=scene.getObjectByName('Wheel_FL')!,pivot=door.matrixWorld.clone();
    const bounds=new T.Box3().setFromObject(scene);
    const panel=scene.getObjectByName(id.endsWith('van')?'Sprinter_windows':id==='patrol_sedan'?'S8_body':'body')!;
    const finish=panel as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const map=finish.material.map;
    finishCareerForceVehicle(scene,id);
    expect(finish.material.map).toBe(map);
    expect(new T.Box3().setFromObject(scene).equals(bounds)).toBe(true);
    expect(door.matrixWorld.equals(pivot)).toBe(true);
    const checked=new Set<number>();
    for(let i=0;i<p.count;i++){
      const current=new T.Vector3().fromBufferAttribute(p,i);
      if(current.distanceTo(new T.Vector3().fromBufferAttribute(original,i))<.025)continue;
      current.applyMatrix4(mesh.matrixWorld);
      const side=Math.sign(current.z);
      if(checked.has(side))continue;
      const from=current.clone();from.z=side*2;
      const hit=new T.Raycaster(from,new T.Vector3(0,0,-side)).intersectObject(panel,false)[0];
      const gap=side*(current.z-hit.point.z);
      expect(gap,id).toBeGreaterThan(0);
      expect(gap,id).toBeLessThan(.024);
      checked.add(side);
    }
    expect(checked.size,id).toBe(2);
  }
},30000);

it('keeps the reserve van livery, bays, draw count and distant mesh budget',()=>{
  const shade=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial());
  const base=pyramidVans(shade),fleet=pyramidVans(shade,true);
  try{
    for(const v of [base,fleet])v.update(undefined,false,false);
    const [shell,trim]=fleet.group.children as T.InstancedMesh[];
    const [oldShell,oldTrim]=base.group.children as T.InstancedMesh[];
    expect(fleet.group.children).toHaveLength(3);
    expect(shell.instanceColor!.array).toEqual(oldShell.instanceColor!.array);
    expect(trim.instanceMatrix.array).toEqual(oldTrim.instanceMatrix.array);
    expect(trim.geometry.index!.count).toBeGreaterThan(oldTrim.geometry.index!.count);
    expect(trim.geometry.index!.count/3).toBeLessThan(1100);
    trim.geometry.computeBoundingBox();
    const box=trim.geometry.boundingBox!;
    expect(Math.max(-box.min.x,box.max.x)).toBeLessThan(1.12);
    expect(Math.max(-box.min.z,box.max.z)).toBeLessThan(2.85);
  }finally{base.dispose();fleet.dispose();shade.geometry.dispose();shade.material.dispose();}
});

it('batches both sets of pump hatches without moving axles, plate UVs or the monitor',()=>{
  vi.stubGlobal('Path2D',class {});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillText:vi.fn(),fillRect:vi.fn(),save:vi.fn(),restore:vi.fn(),translate:vi.fn(),
    transform:vi.fn(),fill:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()})
  } as unknown as CanvasRenderingContext2D);
  const base=createWaterFleet(),fleet=createWaterFleet(undefined,true);
  try{
    for(const unit of ['white','black'] as const){
      const old=base.roadParts[unit],now=fleet.roadParts[unit];
      const triangles=(m:T.Mesh)=>m.geometry.attributes.position.count/3;
      const extra=triangles(now.body)-triangles(old.body);
      expect(extra).toBeGreaterThan(0);
      expect(extra).toBeLessThan(700);
      expect(now.decals.geometry.attributes.uv.array).toEqual(old.decals.geometry.attributes.uv.array);
      expect(now.wheels.map(w=>w.position)).toEqual(old.wheels.map(w=>w.position));
      const monitor='Roof · water monitor';
      expect(fleet[unit].getObjectByName(monitor)!.position).toEqual(base[unit].getObjectByName(monitor)!.position);
      expect(fleet[unit].children).toHaveLength(base[unit].children.length);
    }
  }finally{base.dispose();fleet.dispose();}
});
