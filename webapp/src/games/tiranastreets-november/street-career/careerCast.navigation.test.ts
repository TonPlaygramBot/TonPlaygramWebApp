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
import {FirstPersonBody,type MarchPose} from './FirstPersonBody';
import {createBody,MOTOR} from './playerCore.mjs';
import {humanoidBones} from './humanoidRig.mjs';
import {humanoidPalmPoint} from './humanoidHands.mjs';
import {marchHands} from './city/marchHands.mjs';
import {CAREER_TURI} from '../../../config/playerCharacter.js';
import motion from './data/careerMotion.json';
import soles from './data/careerSoles.json';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

afterEach(()=>vi.unstubAllGlobals());

it('pins the offline sole corrections to each fitted body and the original Turi cycles',()=>{
  const roles=[careerMotionRole(undefined,'rpm-current')!,...careerCharacters.slice(1)];
  expect(Object.keys(soles).sort()).toEqual(roles.map(role=>role.id).sort());
  for(const role of roles){
    const curve=soles[role.id as keyof typeof soles];
    expect(curve.sha256).toBe(role.sha256);
    expect(curve.height).toBe(role.height);
    for(const {name,frames} of motion.clips){
      const corrections=curve.offsets[name as keyof typeof curve.offsets];
      expect(corrections).toHaveLength(frames.length*(name==='Run'?4:name==='Walk'?2:1));
      expect(corrections.every(v=>Number.isInteger(v)&&Math.abs(v)<=1500)).toBe(true);
    }
  }
});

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
    const frame=(speed:number,eyes=false,march?:MarchPose)=>{
      player.speed=speed;
      b.travelZ=-speed;
      time+=1/60;
      rig.update(actor,player,b,time,1/60,undefined,eyes,undefined,undefined,false,undefined,undefined,march);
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
      frame(0,false,{fall:.8,guard:false,health:100});
      expect(head.getWorldPosition(new T.Vector3()).y,character.label).toBeLessThan(upright-.18);
      for(let i=0;i<30;i++)frame(0);
      expect(head.getWorldPosition(new T.Vector3()).y).toBeGreaterThan(upright-.24);
      const point=(key:string)=>group.worldToLocal(bones.get(key)!.getWorldPosition(new T.Vector3()));
      const palm=(side:'left'|'right')=>group.worldToLocal(humanoidPalmPoint(bones,side));
      const carried=marchHands({selected:'nova',pitch:0});
      // Follow the real prop clock through camera and heading changes.
      // A rigid hand still has a palm beyond its last weighted joint.
      for(const eyes of [false,true]){
        b.yaw=eyes?-.86:1.25;
        frame(0,eyes,{guard:false,fall:0,health:100,hands:carried});
        const grip=carried.right;
        const contact=palm('right');
        expect(contact.distanceTo(point('righthand')),character.label).toBeGreaterThan(.025);
        expect(contact.distanceTo(new T.Vector3(-grip.right,grip.height,grip.forward)),character.label).toBeLessThan(.04);
      }
      // Both arms return to a defensive stance, then take turns reaching
      // at the same contact time. The actual motor and eye stay untouched.
      b.yaw=0;
      b.guard=true;
      for(let i=0;i<18;i++)frame(0);
      for(const side of ['left','right'] as const){
        expect(palm(side).y,character.label).toBeGreaterThan(point('hips').y+.24);
        expect(palm(side).z,character.label).toBeGreaterThan(.1);
      }
      b.guard=false;
      for(const hand of [0,1]){
        b.action={kind:'punch',start:time,duration:.4,active:.16,hand};
        for(let i=0;i<10;i++)frame(0);
        const side=hand?'right':'left';
        expect(palm(side).z,character.label).toBeGreaterThan(palm(hand?'left':'right').z+.08);
        if(!bones.has(side+'handmiddle1')){
          const wrist=point(side+'hand');
          const forearm=wrist.clone().sub(point(side+'forearm')).normalize();
          expect(palm(side).sub(wrist).normalize().dot(forearm),character.label).toBeGreaterThan(.97);
        }
        b.action={kind:'kick',start:time,duration:.6,active:.26,hand};
        for(let i=0;i<16;i++)frame(0);
        expect(point(side+'foot').y,character.label).toBeGreaterThan(point((hand?'left':'right')+'foot').y+.3);
      }
      expect(group.position.x).toBe(player.x);
      expect(group.position.z).toBe(player.z);
      expect(b.eye).toBe(MOTOR.eye);
      for(const bone of bones.values())expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    } finally {rig.dispose();mixer.stopAllAction();}
  }
},60000);
