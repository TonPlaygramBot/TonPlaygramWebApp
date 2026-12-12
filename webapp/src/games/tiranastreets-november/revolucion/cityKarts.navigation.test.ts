// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { driverPose } from '../../kartroyale/driverPose.mjs';
import { humanoidPalmPoint } from '../street-career/humanoidHands.mjs';
import { humanoidBones, normalizePlayableHuman } from '../street-career/humanoidRig.mjs';
import { createCityKarts } from './cityKarts';
import { createKartSeat, type KartSeat } from './turi';
import { districts, toWorld } from './cityWalk.mjs';

function bytes(file:string) {
  const b = readFileSync(new URL('../../../../public/assets/'+file, import.meta.url));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}

function street(district=2) {
  let seat: KartSeat | null = null;
  const karts = createCityKarts({drive(value){seat=value;}});
  const parked = Array.from({length:9},(_,i)=>({
    ...toWorld(district,{x:3+i*4,z:-15,y:.09}),yaw:districts[district].yaw+.4
  }));
  const ride = {parked,active:-1,speed:0,steer:0,distance:0,near:[2,0,1],chasers:[]};
  const frame = {tour:{district,ride},elapsed:2.3,player:{x:3,z:-15}};
  const root = new T.Group();
  root.rotation.y = districts[district].yaw;
  root.position.copy(districts[district]);
  root.add(karts.group);
  return {karts, frame, ride, root, seat:()=>seat};
}

describe('Free Protest karts', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(bytes('kart-royale/karts/race-driver-lod.glb'))));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('recycles parked models, orients the nose, drives the same steering rack and clears active controls on exit',()=>{
    const {karts,frame,ride,seat} = street();
    karts.update(frame,0,false);
    const pool = karts.group.children;
    expect(pool).toHaveLength(3);
    expect(pool[1].getObjectByName('Drive')!.visible).toBe(true);
    expect(seat()).toBeNull();
    const wheel = pool[1].getObjectByName('wheel_fl')!;
    const mesh = wheel.children[0] as T.Mesh;
    expect(mesh.geometry).toBe((pool[0].getObjectByName('wheel_fl')!.children[0] as T.Mesh).geometry);
    const dispose = vi.spyOn(mesh.geometry,'dispose');
    // A cancelled fetch must settle and free its slot in the shared city cache.
    vi.stubGlobal('fetch',vi.fn((_url:string,{signal}:{signal:AbortSignal})=>
      new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))));
    try {
      Object.assign(ride,{active:0,speed:4,steer:1,distance:9});
      karts.update(frame,.016,false);
      const pilot = seat()!;
      expect(pilot.yaw).toBeCloseTo(.4);
      expect(pilot.steer).toBe(1);
      expect(pool[1].getObjectByName('Drive')!.visible).toBe(false);
      expect(pool[1].getObjectByName('steering_wheel')!.rotation.z).toBeCloseTo(driverPose(1).wheelAngle);
      expect(wheel.rotation.x).toBeGreaterThan(0);
      expect(pilot.body.getWorldDirection(new T.Vector3()).z).toBeCloseTo(-Math.cos(ride.parked[0].yaw));
      expect(pool[1].getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3().copy(ride.parked[0]))).toBeLessThan(.001);
      const stop = (pool[1].getObjectByName('Brake strip') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material;
      const before = wheel.rotation.x;
      Object.assign(ride,{speed:-2,distance:9.3,braking:true});
      karts.update(frame,.1,false);
      expect(wheel.rotation.x).toBeLessThan(before);
      expect(stop.color.getHex()).toBe(0xff3631);
      karts.update(frame,0,true);
      expect(wheel.rotation.x).toBe(0);
      ride.near=[3,4]; ride.active=-1;
      karts.update(frame,.1,false);
      expect(seat()).toBeNull();
      expect(pool).toHaveLength(3);
      expect(pool[2].visible).toBe(false);
      karts.update({...frame,tour:null},.01,false);
      expect(karts.group.visible).toBe(false);
    } finally {
      karts.dispose();karts.dispose();
    }
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(karts.group.parent).toBeNull();
  });

  it('keeps a helmeted racer in the patrol kart and reuses the existing van model',async()=>{
    const {karts,frame,ride} = street();
    const car = {...ride.parked[2],speed:5,distance:11};
    Object.assign(ride,{active:0,chasers:[{...car,kind:'kart',unit:'Shqiponja'},{...car,kind:'van',unit:'Operacionalja'}]});
    try {
      karts.update(frame,.016,false);
      await karts.whenIdle();
      karts.update(frame,.016,false);
      expect(karts.group.getObjectByName('Shqiponja · kart')!.getObjectByName('helmet')).toBeTruthy();
      expect(karts.group.getObjectByName('Operacionalja · van')!.getObjectByName('Alloy wheels')).toBeTruthy();
      ride.active=-1;
      karts.update(frame,.016,false);
      expect(karts.group.getObjectByName('Shqiponja · kart')!.visible).toBe(false);
      expect(karts.group.getObjectByName('Operacionalja · van')!.visible).toBe(false);
    } finally {
      karts.dispose();
    }
  });

  it.each(['turi','turi-b-hija-c99d2b79'])('%s keeps both palms on the rim, feet on the pedals, and restores the walking pose',async id=>{
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
    const {scene} = await loader.parseAsync(bytes('tirana-streets/players/'+id+'.glb'),'');
    const model = normalizePlayableHuman(scene);
    const bones = humanoidBones(model);
    const {karts,root,frame,ride,seat} = street(6);
    const owner = new T.Group();
    root.add(owner);
    owner.position.set(frame.player.x,.09,frame.player.z);
    model.rotation.y = Math.PI;
    owner.add(model);
    const pose = createKartSeat(model,bones);
    const hips = bones.get('hips')!, hip = hips.position.clone();
    bones.get('leftarm')!.rotateX(.35);
    const arm = bones.get('leftarm')!.quaternion.clone();
    try {
      ride.active=0;
      for (const steer of [-1,0,.8]) {
        ride.steer=steer;
        karts.update(frame,.016,false);
        const pilot=seat()!;
        owner.rotation.y=pilot.yaw;
        pose.apply(pilot,false);
        const sockets=driverPose(steer);
        for (const [side,key] of [['left','l'],['right','r']] as const) {
          const hand=pilot.body.localToWorld(new T.Vector3(...sockets.arms[key].hand));
          const ankle=pilot.body.localToWorld(new T.Vector3(...sockets.legs[key].ankle));
          expect(humanoidPalmPoint(bones,side).distanceTo(hand)).toBeLessThan(.015);
          expect(bones.get(side+'foot')!.getWorldPosition(new T.Vector3()).distanceTo(ankle)).toBeLessThan(.015);
        }
      }
      pose.restore();
      expect(hips.position.equals(hip)).toBe(true);
      expect(bones.get('leftarm')!.quaternion.equals(arm)).toBe(true);
    } finally {
      karts.dispose();
    }
  });
});
