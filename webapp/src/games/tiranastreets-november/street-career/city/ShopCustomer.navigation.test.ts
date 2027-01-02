// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ShopCustomer,findBrowsingSpace} from './ShopCustomer';
import {BusinessRoom} from './BusinessRoom';
import {humanoidBones} from '../humanoidRig.mjs';

it('leaves the entrance and counter clear, defers crowded spawns and disposes the private rig',async()=>{
  const room=new BusinessRoom(4,()=>{});
  room.footprint(1.6,.6,1.4,3.7);
  const spot=findBrowsingSpace(room,2)!;
  expect(spot.x).toBeLessThan(-1);
  expect(spot.z).toBeLessThan(2.2);
  const buffer=readFileSync(new URL('../../../../../public/assets/tirana-streets/population/citizen-1.glb',import.meta.url));
  const loader=new GLTFLoader().register(()=>({name:'image-stub',loadTexture:async()=>new T.Texture()}));
  const model=(await loader.parseAsync(Uint8Array.from(buffer).buffer,'')).scene;
  const ids:number[]=[];
  const customer=new ShopCustomer(i=>{ids.push(i);return model;},2,spot);
  const player=new T.Vector3(spot.x,1.56,spot.z);
  expect(customer.update(player,.08,false)).toBe(false);
  expect(ids).toHaveLength(0);
  player.set(0,1.56,2.8);
  expect(customer.update(player,.08,false)).toBe(true);
  expect(ids).toEqual([1]);
  expect(customer.clear(spot.x,spot.z)).toBe(false);
  expect(customer.clear(0,spot.z)).toBe(true);
  const trousers=(root:T.Object3D)=>{
    const mesh=root.getObjectsByProperty('isSkinnedMesh', true).find(o=>o.name.includes('Outfit_Bottom'));
    return (mesh as T.SkinnedMesh).material as T.MeshStandardMaterial;
  };
  const shared=trousers(model), local=trousers(customer.actor.group);
  expect(local).not.toBe(shared);
  expect(local.map).toBe(shared.map);
  expect(local.color.equals(shared.color)).toBe(false);
  const disposeLocal=vi.spyOn(local,'dispose'), disposeSource=vi.spyOn(shared,'dispose');
  // A player crossing the shopper's gaze should not trigger the clerk wave.
  player.set(spot.x+Math.sin(spot.yaw),1.56,spot.z+Math.cos(spot.yaw));
  const bones=humanoidBones(customer.actor.group);
  const arm=bones.get('rightarm')!.quaternion, head=bones.get('head')!.quaternion;
  const rest=arm.clone(), start=head.clone();
  let scan=0;
  for(let frame=0;frame<420;frame++){
    if(!customer.update(player,1/60,false)) continue;
    expect(arm.angleTo(rest)).toBeLessThan(1e-5);
    scan=Math.max(scan,head.angleTo(start));
  }
  expect(scan).toBeGreaterThan(.35);
  customer.update(player,.04,true);
  expect(customer.update(player,.06,true)).toBe(false);
  customer.actor.dispose();
  expect(disposeLocal).toHaveBeenCalledTimes(1);
  expect(disposeSource).not.toHaveBeenCalled();
  expect(customer.actor.group.children).toHaveLength(0);
  room.dispose();
});

it('skips the visitor in a full room',()=>{
  const room=new BusinessRoom(1,()=>{});
  room.footprint(0,0,6,6);
  expect(findBrowsingSpace(room,1)).toBeUndefined();
  room.dispose();
});
