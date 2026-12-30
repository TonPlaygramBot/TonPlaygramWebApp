// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ShopCustomer,findBrowsingSpace} from './ShopCustomer';
import {BusinessRoom} from './BusinessRoom';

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
  customer.update(player,.04,true);
  expect(customer.update(player,.06,true)).toBe(false);
  customer.actor.dispose();
  expect(customer.actor.group.children).toHaveLength(0);
  room.dispose();
});

it('skips the visitor in a full room',()=>{
  const room=new BusinessRoom(1,()=>{});
  room.footprint(0,0,6,6);
  expect(findBrowsingSpace(room,1)).toBeUndefined();
  room.dispose();
});
