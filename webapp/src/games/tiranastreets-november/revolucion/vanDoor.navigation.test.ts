import { readFile } from 'node:fs/promises';
import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { createVan, vanBay, vanDoorway as bay, type VanState } from './parkedVan.mjs';
import { createSupportFleet } from './supportFleet';

vi.mock('../cityAssetBytes.mjs',()=>({loadCityAssetBytes:vi.fn()}));
afterEach(()=>vi.restoreAllMocks());

it('opens the actual Sprinter skin and glass, then restores the same panel on a district switch',async()=>{
  const bytes=await readFile('public/assets/tirana-streets/albanian-forces/glb/police_van.glb');
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const glb=await loader.parseAsync(Uint8Array.from(bytes).buffer,'');
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockResolvedValueOnce(glb)
    .mockResolvedValueOnce({...glb,scene:new T.Group()});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    moveTo:vi.fn(),lineTo:vi.fn(),beginPath:vi.fn(),stroke:vi.fn(),fill:vi.fn()
  } as unknown as CanvasRenderingContext2D);
  const shadow=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial());
  const fleet=createSupportFleet(shadow);
  const van:VanState=createVan();
  const state={session:{mode:'free'},duel:{van},elapsed:4};
  try {
    fleet.update(state,false);
    await fleet.whenIdle();
    fleet.update(state,false);
    const root=fleet.group.getObjectByName('FNSH')!;
    const wheel=root.getObjectByName('Wheel_FL')!;
    const custody=fleet.group.getObjectByName('FNSH · custody')!;
    const parked=custody.position.clone();
    van.transit={...vanBay,z:vanBay.z-8};
    fleet.update(state,false);
    expect(root.position.z).toBeCloseTo(van.transit.z);
    expect(Math.abs(wheel.rotation.z)).toBeGreaterThan(1);
    expect(custody.position.distanceTo(parked)).toBe(0);
    delete van.transit;
    fleet.update(state,false);
    expect(root.position.z).toBe(vanBay.z);
    expect(wheel.rotation.z).toBe(0);
    const frame=root.getObjectByName('FNSH · access')!;
    const panel=root.getObjectByName('FNSH · sliding door')!;
    const step=root.getObjectByName('FNSH · boarding step') as T.Mesh;
    const skin=root.getObjectByName('Sprinter_coachwork') as T.Mesh;
    const glass=root.getObjectByName('Sprinter_windows') as T.Mesh;
    const geometry=skin.geometry;
    function probe(x:number,y:number,z:number,down=false) {
      root.updateWorldMatrix(true,true);
      const from=root.localToWorld(new T.Vector3(x,y,z));
      const direction=down ? new T.Vector3(0,-1,0) : new T.Vector3(1,0,0);
      direction.transformDirection(root.matrixWorld);
      const parts:T.Mesh[]=[];
      root.traverseVisible(o=>{ if(o instanceof T.Mesh) parts.push(o); });
      const hit=new T.Raycaster(from,direction).intersectObjects(parts,false)[0];
      return root.worldToLocal(hit.point);
    }
    expect(frame.visible).toBe(false);
    expect(probe(-2,1.55,bay.z).x).toBeLessThan(-.84);
    van.doorOpen=.5;
    fleet.update(state,false);
    const half=panel.position.clone();
    expect(half.x).toBeLessThan(-.14);
    expect(half.z).toBeGreaterThan(.28);
    van.doorOpen=1;
    fleet.update(state,true);
    expect(panel.position.z).toBeGreaterThan(bay.width);
    expect(skin.visible || glass.visible).toBe(false);
    expect(frame.visible).toBe(true);
    for (const source of [skin,glass]) {
      expect(panel.children.some(c=>(c as T.Mesh).material===source.material)).toBe(true);
    }
    // A clear passage at boot, waist, window and helmet height.
    for (const y of [bay.floor+.08,1,1.58,bay.header-.08]) {
      for (const dz of [-.44,0,.44]) expect(probe(-2,y,bay.z+dz).x).toBeGreaterThan(.25);
    }
    expect(probe(bay.stepX,.55,bay.z,true).y).toBeCloseTo(bay.stepY,1);
    expect(probe(-.61,.96,bay.z,true).y).toBeCloseTo(bay.floor,1);
    van.cracked=true;
    van.glassHits=[{x:-1.23,y:1.61,z:bay.z,flank:true,at:state.elapsed-.11}];
    fleet.update(state,false);
    const mark=root.getObjectByName('FNSH · frosted cracks')!;
    expect(mark.visible).toBe(true);
    expect(mark.position.toArray()).toEqual(panel.position.toArray());
    const bounds=mark.userData.paneBounds as T.Vector2;
    expect(bounds.x).toBeLessThan(bay.z-bay.width/2);
    expect(bounds.y).toBeGreaterThan(bay.z+bay.width/2);
    expect(bounds.y).toBeLessThan(.4);
    const debris=mark.children[0];
    expect(debris.visible).toBe(true);
    const launch=debris.getWorldPosition(new T.Vector3());
    van.doorOpen=.55;
    fleet.update(state,false);
    expect(mark.position.toArray()).toEqual(panel.position.toArray());
    expect(debris.getWorldPosition(new T.Vector3()).distanceTo(launch)).toBeLessThan(1e-6);
    van.doorOpen=0;
    fleet.update(state,false);
    expect(mark.position.length()).toBe(0);
    expect(bounds.y).toBeGreaterThan(5);
    fleet.update(state,false,undefined,{x:53,y:0,z:32,yaw:1.57,van:createVan()});
    expect(mark.visible || frame.visible).toBe(false);
    expect(geometry).toBe(skin.geometry);
    expect(skin.visible && glass.visible).toBe(true);
    expect(probe(-2,1.55,bay.z).x).toBeLessThan(-.84);
    van.doorOpen=.5;
    fleet.update(state,true);
    expect(panel.position.toArray()).toEqual(half.toArray());
    const release=vi.spyOn(step.geometry,'dispose');
    const original=vi.spyOn(geometry,'dispose');
    fleet.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(original).toHaveBeenCalledOnce();
  } finally {
    fleet.dispose();shadow.geometry.dispose();shadow.material.dispose();
  }
},20000);
