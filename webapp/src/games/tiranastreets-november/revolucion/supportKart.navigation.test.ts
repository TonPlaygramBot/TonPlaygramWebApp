// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { humanoidPalmPoint } from '../street-career/humanoidHands.mjs';
import { createCityKarts } from './cityKarts';
import { createSupportKart, createSupportKarts, supportMuzzle } from './supportKart.mjs';
import { kartMistPitch } from './mistLight.mjs';
import { loadPolice } from './police';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

function palm(member:T.Object3D,suffix:string) {
  const bone=(name:string)=>member.getObjectByName(name+suffix) as T.Bone;
  const side=suffix==='L'?'left':'right';
  const bones=new Map([
    [side+'hand',bone('wrist')],
    [side+'handmiddle1',bone('finger3-1')],
    [side+'handring1',bone('finger4-1')]
  ]);
  return humanoidPalmPoint(bones,side);
}

async function testPolice() {
  // Load the real rig and LOD, replacing browser image codecs in Node.
  const ctx=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  vi.stubGlobal('fetch',async(href:string)=>{
    const {pathname}=new URL(href,'https://example.test/');
    return new Response(readFileSync(new URL('../../../../public'+pathname,import.meta.url)));
  });
  const parse=GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(function(this:GLTFLoader,bytes,path) {
    this.register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
  });
  return loadPolice();
}

it('seats two independent FNSH rigs, keeps hands on the rim and raises only the passenger signal',async()=>{
  const police=await testPolice();
  const crew=vi.spyOn(police,'responder');
  const karts=createCityKarts({drive:vi.fn()},police);
  const kart=createSupportKart();
  const ride={near:[],parked:[],active:-1,speed:0,distance:0,steer:0,chasers:[]};
  const tour={ride,district:3,walking:false};
  const frame={session:{field:{kart}},tour,player:{x:0,z:0},elapsed:1};
  karts.group.rotation.y=.87;
  karts.group.position.set(110,.1,-80);
  try {
    karts.update(frame,.01,false);
    const car=karts.group.getObjectByName('FNSH · Ndihma e parë')!;
    const driver=car.getObjectByName('Shoferi')!, medic=car.getObjectByName('Ndihmësi')!;
    const skin=driver.getObjectByName('Anatomical_head_and_hands') as T.SkinnedMesh;
    const other=medic.getObjectByName('Anatomical_head_and_hands') as T.SkinnedMesh;
    expect(skin.skeleton).not.toBe(other.skeleton);
    expect(skin.geometry).toBe(other.geometry);
    expect(car.getObjectByName('FNSH shield')).toBeUndefined();
    const release=vi.spyOn(skin.skeleton,'dispose');
    const body=car.getObjectByName('body')!;
    const steering=car.getObjectByName('steering_wheel')!;
    const frameOf=(p:T.Object3D,name:string)=>car.worldToLocal(p.getObjectByName(name)!.getWorldPosition(new T.Vector3()));
    const hand=(member:T.Object3D,suffix:string)=>car.worldToLocal(palm(member,suffix));
    for (const suffix of ['L','R']) {
      const sign=suffix==='L'?1:-1;
      const rim=car.worldToLocal(steering.localToWorld(new T.Vector3(sign*.16,0,0)));
      const pedal=car.worldToLocal(body.localToWorld(new T.Vector3(sign*.176,.22,.65)));
      expect(hand(driver,suffix).distanceTo(rim)).toBeLessThan(.025);
      expect(frameOf(driver,'foot'+suffix).distanceTo(pedal)).toBeLessThan(.025);
    }
    const rest=hand(medic,'R'), wheel=hand(driver,'R');
    kart.signal=1;
    kart.z=-5;
    karts.update(frame,.02,true);
    const high=hand(medic,'R');
    expect(high.y-rest.y).toBeGreaterThan(.31);
    expect(high.x-rest.x).toBeGreaterThan(.15);
    frame.elapsed+=2;
    karts.update(frame,.02,true);
    expect(hand(medic,'R').distanceTo(high)).toBeLessThan(.001);
    karts.update(frame,.02,false);
    expect(hand(medic,'R').distanceTo(high)).toBeGreaterThan(.01);
    expect(hand(driver,'R').distanceTo(wheel)).toBeLessThan(.001);
    tour.walking=true;
    karts.update(frame,.02,false);
    expect(hand(medic,'R').distanceTo(rest)).toBeLessThan(.001);
    karts.update({...frame,session:null},0,true);
    expect(car.visible).toBe(false);
    karts.update(frame,.02,false);
    expect(car.visible).toBe(true);
    expect(crew).toHaveBeenCalledTimes(2);
    karts.dispose();
    expect(release).not.toHaveBeenCalled();
    police.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    karts.dispose();
    police.dispose();
  }
},20000);

it('keeps four FNSH seats planted and both passenger grips on their own moving prop',async()=>{
  const police=await testPolice();
  const crew=vi.spyOn(police,'responder');
  const karts=createCityKarts({drive:vi.fn()},police);
  const supportKarts=createSupportKarts();
  const ride={near:[],parked:[],active:-1,speed:0,distance:0,steer:0,chasers:[]};
  const tour={ride,district:3,walking:false};
  const frame={session:{field:{supportKarts}},tour,player:{x:0,z:0},elapsed:1};
  karts.group.rotation.y=.87;
  karts.group.position.set(110,.1,-80);
  const v=()=>new T.Vector3();
  try {
    karts.update(frame,.01,false);
    expect(crew).toHaveBeenCalledTimes(4);
    const skins=crew.mock.results.map(result=>
      (result.value.getObjectByName('Anatomical_head_and_hands') as T.SkinnedMesh));
    expect(new Set(skins.map(s=>s.skeleton)).size).toBe(4);
    expect(new Set(skins.map(s=>s.geometry)).size).toBe(1);
    const release=vi.spyOn(skins[0].skeleton,'dispose');
    for (const k of supportKarts) {
      const name=k.kind==='gas'?'Gaz':'Gomë';
      const car=karts.group.getObjectByName('FNSH · '+name)!;
      const driver=car.getObjectByName('Shoferi')!, operator=car.getObjectByName('Pasagjeri')!;
      const item=car.getObjectByName(name)!;
      const steering=car.getObjectByName('steering_wheel')!;
      const point=(o:T.Object3D)=>car.worldToLocal(o.getWorldPosition(v()));
      const hips=operator.getObjectByName('root')!, seat=point(hips);
      const world=(o:T.Object3D)=>karts.group.worldToLocal(o.getWorldPosition(v()));
      for (const angle of [-.99,0,.99]) {
        k.z+=.1;
        k.targetX=k.x-1.01+7*Math.sin(angle);
        k.targetZ=k.z+.13+7*Math.cos(angle);
        k.aim=1;
        karts.update(frame,.01,false);
        const muzzle=supportMuzzle(k,v());
        expect(world(item).distanceTo(muzzle)).toBeLessThan(.001);
        const direction=karts.group.worldToLocal(item.localToWorld(v().set(0,0,-1))).sub(muzzle);
        const distance=Math.hypot(k.targetX-muzzle.x,k.targetZ-muzzle.z);
        const pitch=k.kind==='gas'?kartMistPitch(distance):Math.atan2(k.targetY-muzzle.y,distance);
        const expected=v().set(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch));
        expect(direction.distanceTo(expected)).toBeLessThan(.001);
        expect(point(hips).distanceTo(seat)).toBeLessThan(.001);
        for (const side of ['L','R']) {
          const socket=side==='L'?v().set(-.016,k.kind==='gas'?-.073:-.067,.205):v().set(.034,-.109,.407);
          const rim=steering.localToWorld(v().set(side==='L'?.16:-.16,0,0));
          expect(palm(driver,side).distanceTo(rim)).toBeLessThan(.025);
          const error=item.worldToLocal(palm(operator,side)).distanceTo(socket);
          expect(error).toBeLessThan(.01);
          const middle=item.worldToLocal(operator.getObjectByName('finger3-3'+side)!.getWorldPosition(v()));
          if (side==='L') expect(middle.y).toBeGreaterThan(socket.y+.025);
          else expect(middle.x).toBeLessThan(-.01);
        }
      }
      const anchor=point(item);
      k.recoil=.9;
      if (k.kind==='rubber') Object.assign(k.round,{active:true,x:k.x-.75,y:1.17,z:k.z+1.07});
      karts.update(frame,.01,false);
      expect(point(item).distanceTo(anchor)).toBeGreaterThan(.03);
      const round=car.getObjectByName('Predha');
      if (k.kind==='rubber') {
        expect(round?.visible).toBe(true);
        expect(world(round!).distanceTo(v().copy(k.round))).toBeLessThan(.001);
      } else expect(round).toBeUndefined();
      karts.update(frame,.01,true);
      expect(point(item).distanceTo(anchor)).toBeLessThan(.001);
      tour.walking=true;
      karts.update(frame,.01,false);
      expect(round?.visible).toBeFalsy();
      expect(point(item).y).toBeLessThan(anchor.y-.1);
      tour.walking=false;
    }
    frame.player.z=185;
    karts.update(frame,.01,false);
    expect(karts.group.children.every(o=>!o.visible)).toBe(true);
    frame.player.z=0;
    karts.update(frame,.01,false);
    expect(crew).toHaveBeenCalledTimes(4);
    karts.dispose();
    expect(release).not.toHaveBeenCalled();
    police.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    karts.dispose();
    police.dispose();
  }
},20000);
