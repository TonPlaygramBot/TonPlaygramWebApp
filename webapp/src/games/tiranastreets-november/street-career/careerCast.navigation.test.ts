// @vitest-environment node
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {it,expect,vi,afterEach} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {careerCharacter,careerCharacters} from './careerCast';
import {careerMotionRole,fitCareerCharacter} from './fitCareerCharacter';
import {careerGuestRoster} from './city/careerGuestRoster';
import {openCityEvents} from './city/events.mjs';
import {FirstPersonBody} from './FirstPersonBody';
import {createBody,MOTOR} from './playerCore.mjs';
import {humanoidBones} from './humanoidRig.mjs';
import {CAREER_TURI} from '../../../config/playerCharacter.js';
import motion from './data/careerMotion.json';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

afterEach(()=>vi.unstubAllGlobals());

it('maps every march identity to one verified solo model and keeps partners in the city',()=>{
  expect(careerCharacter('turi')?.url).toBe(CAREER_TURI.url);
  expect(motion.source).toBe(CAREER_TURI.sha256);
  expect(careerCharacter('../file.glb')).toBeUndefined();
  const events=openCityEvents(0);
  const names=careerCharacters.map(role=>role.label);
  expect(new Set(names).size).toBe(21);
  for(const character of careerCharacters){
    const bytes=readFileSync(new URL('../../../../public'+character.url,import.meta.url));
    expect(bytes.length).toBe(character.size);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(character.sha256);
    const roster=Array.from(careerGuestRoster(events,character.id).values()).flat(2).map(r=>r.id);
    expect(roster.sort()).toEqual(careerCharacters.map(c=>c.id).filter(id=>id!==character.id&&id!=='turi').sort());
  }
});

it('keeps personal bodies separate from lobby roles and preserves existing authored clips',()=>{
  const guest=careerCharacter('venue-guest-7');
  expect(careerMotionRole(guest,'rpm-current')).toBe(guest);
  expect(careerMotionRole(careerCharacter('turi'),'rpm-current')).toBeUndefined();
  for(const body of ['operator','turi','unknown',undefined])
    expect(careerMotionRole(undefined,body)).toBeUndefined();
  expect(careerCharacter('rpm-current')).toBeUndefined();
  expect(careerMotionRole(undefined,'rpm-current')?.id).toBe('rpm-current');
});

it('moves the twenty skinned characters and the clipless personal body through the local controller',async()=>{
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  vi.stubGlobal('ProgressEvent',class{});
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  vi.stubGlobal('self',globalThis);
  for(const character of [careerMotionRole(undefined,'rpm-current')!,...careerCharacters.slice(1)]){
    const data=readFileSync(new URL('../../../../public'+character.url,import.meta.url));
    const source=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const {root,clips}=fitCareerCharacter(source.scene,character);
    const group=clone(root) as T.Group;
    const mixer=new T.AnimationMixer(group);
    const actions=Object.fromEntries(clips.map(clip=>[clip.name,mixer.clipAction(clip)]));
    const actor={model:'local-player',group,mixer,clips:actions,idle:actions.Idle,walk:actions.Walk,run:actions.Run} as Actor;
    const player={x:2,z:-3,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const b=createBody(),rig=new FirstPersonBody(new T.Scene()),bones=humanoidBones(group);
    const head=bones.get('head')!;
    const forward=new T.Vector3(0,0,1).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()).invert());
    const elevation=()=>forward.clone().applyQuaternion(head.getWorldQuaternion(new T.Quaternion())).y;
    let time=0;
    const frame=(speed:number,eyes=false,fall=0)=>{
      player.speed=speed;
      b.travelZ=-speed;
      time+=1/60;
      rig.update(actor,player,b,time,1/60,undefined,eyes,undefined,undefined,false,undefined,undefined,
        fall?{fall,guard:false,health:100,hands:{right:{right:.25,height:1.2,forward:.5},open:true}}:undefined);
      group.updateMatrixWorld(true);
    };
    try{
      expect(group.getObjectByName('Phone')).toBeUndefined();
      expect(group.getObjectByName('Selfie stick')).toBeUndefined();
      expect(clips.map(clip=>clip.name)).toEqual(['Idle','Walk','Run']);
      for(const clip of clips)expect(clip.validate()).toBe(true);
      frame(0);
      if(character.id==='rpm-current'){
        // The controller deliberately blends out of bind pose over 180 ms.
        for(let i=0;i<17;i++)frame(0);
        expect(actor.idle!.getEffectiveWeight()).toBeCloseTo(1);
        const hip=bones.get('hips')!.getWorldPosition(new T.Vector3());
        for(const side of ['left','right']){
          const hand=bones.get(side+'hand')!.getWorldPosition(new T.Vector3());
          // The personal body's authored A pose must not leak into idle.
          expect(Math.abs(hand.x-hip.x)).toBeLessThan(.39);
          expect(Math.abs(hand.x-hip.x)).toBeGreaterThan(.17);
        }
      }
      for(const [speed,key] of [[MOTOR.walk,'Walk'],[MOTOR.run,'Run']] as const){
        const strides:number[]=[];
        for(let i=0;i<42;i++){
          frame(speed);
          strides.push(bones.get('leftfoot')!.getWorldPosition(new T.Vector3()).z);
        }
        expect(actor.clips![key].getEffectiveWeight(),character.label).toBeGreaterThan(.94);
        expect(Math.max(...strides)-Math.min(...strides),character.label).toBeGreaterThan(.16);
        expect(group.position.toArray()).toEqual([player.x,b.y,player.z]);
      }
      frame(0,true);
      frame(0,false);
      b.pitch=.85;
      for(let i=0;i<24;i++)frame(0);
      const up=elevation();
      b.pitch=-.85;
      for(let i=0;i<24;i++)frame(0);
      expect(up-elevation(),character.label).toBeGreaterThan(.24);
      b.pitch=0;
      const upright=head.getWorldPosition(new T.Vector3()).y;
      frame(0,false,.8);
      expect(head.getWorldPosition(new T.Vector3()).y,character.label).toBeLessThan(upright-.18);
      for(let i=0;i<30;i++)frame(0);
      expect(head.getWorldPosition(new T.Vector3()).y).toBeGreaterThan(upright-.24);
      for(const bone of bones.values())expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    } finally {rig.dispose();mixer.stopAllAction();}
  }
},60000);
