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
import {TuriStance} from './turiStance';
import {createBody,MOTOR} from './playerCore.mjs';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {humanoidPalmPoint} from './humanoidHands.mjs';
import {marchHands} from './city/marchHands.mjs';
import {CAREER_TURI} from '../../../config/playerCharacter.js';
import {AVATAR_BODIES} from '../../shared/avatarScanner/bodies';
import {attachAvatarHead} from '../../shared/avatarScanner/gameAdapter';
import motion from './data/careerMotion.json';
import soles from './data/careerSoles.json';
import type {Actor} from '../cityBaseRenderer';
import type {Car,Player} from '../shared/engine.mjs';
import {LANA_CRAFT_DRAFT,lanaCraftMotion} from '../lanaWatercraftLayout.mjs';
import {LANA_JET_SKI_DOCKS,LANA_SKI_Y} from './lanaJetSki.mjs';
import {carPoint,steeringWheelContacts,vehicleAnchors} from './vehicleCore.mjs';

afterEach(()=>vi.unstubAllGlobals());

it('pins the offline sole corrections to each fitted body and the original Turi cycles',()=>{
  const roles=[careerMotionRole(undefined,'rpm-current')!,...careerCharacters.slice(1)];
  expect(Object.keys(soles).sort()).toEqual(roles.map(role=>role.id).sort());
  for(const role of roles){
    const curve=soles[role.id as keyof typeof soles];
    expect(curve.sha256).toBe(role.sha256);
    expect(curve.height).toBe(role.height);
    for(const {name,frames} of motion.clips){
      const {values,rates}=curve.offsets[name as keyof typeof curve.offsets];
      expect(values).toHaveLength(rates.length);
      expect(values.every(v=>Number.isInteger(v)&&Math.abs(v)<=1500)).toBe(true);
      const baseRate=name==='Run'?4:name==='Walk'?2:1;
      expect(rates.every(rate=>Number.isInteger(Math.log2(rate))&&rate>=baseRate)).toBe(true);
      // Subdivisions must preserve every original support time and loop
      // back to zero on the same frame as the Turi rotations.
      let frame=0,originalKeys=0;
      for(const rate of rates){
        if(Number.isInteger(frame*baseRate))originalKeys++;
        frame+=1/rate;
      }
      expect(originalKeys).toBe(frames.length*baseRate);
      expect(frame).toBe(frames.length);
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

function careerLoader(){
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  vi.stubGlobal('ProgressEvent',class{});
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  return (url:string)=>{
    const data=readFileSync(new URL('../../../../public'+url,import.meta.url));
    return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  };
}

function careerActor(group:T.Group,clips:T.AnimationClip[]){
  const mixer=new T.AnimationMixer(group);
  const actions=Object.fromEntries(clips.map(clip=>[clip.name,mixer.clipAction(clip)]));
  return {model:'local-player',group,mixer,clips:actions,idle:actions.Idle,walk:actions.Walk,run:actions.Run,wheels:[]} satisfies Actor;
}

it('turns the fitted Career guard through the forearm without moving either wrist',async()=>{
  const load=careerLoader();
  for(const id of ['venue-guest-1','venue-guest-4','media-norest']){
    const role=careerCharacter(id)!;
    const {root,clips}=fitCareerCharacter((await load(role.url)).scene,role);
    const group=clone(root) as T.Group;
    const actor=careerActor(group,clips),rig=new FirstPersonBody(new T.Scene());
    const bones=humanoidBones(group),body=createBody();
    const player={x:3,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    body.guard=true;
    body.yaw=.67;
    const pose=(dt:number,eyes=false,royale=false)=>{
      rig.update(actor,player,body,.5,dt,undefined,eyes,undefined,undefined,royale);
      group.updateMatrixWorld(true);
      return (['left','right'] as const).map(side=>({
        arm:bones.get(side+'forearm')!.quaternion.clone().normalize(),
        wrist:bones.get(side+'hand')!.getWorldPosition(new T.Vector3())
      }));
    };
    const original=TuriStance.prototype.finishHand;
    const finish=vi.spyOn(TuriStance.prototype,'finishHand');
    try{
      // Capture baseline IK, then repeat the same instant with Turi’s
      // final guard turn on rigid palms and on a rig with fingers.
      finish.mockImplementation(()=>{});
      for(let i=0;i<14;i++)pose(1/60);
      const before=pose(0);
      finish.mockImplementation(original);
      const after=pose(0);
      for(const [i,side] of (['left','right'] as const).entries()){
        expect(bones.has(side+'handmiddle1')).toBe(role.media!==undefined);
        const axis=bones.get(side+'hand')!.position.clone().normalize();
        const turn=new T.Quaternion().setFromAxisAngle(axis,i===0?-.91:.91);
        expect(after[i].arm.angleTo(before[i].arm.multiply(turn)),role.label).toBeLessThan(.0001);
        expect(after[i].wrist.distanceTo(before[i].wrist),role.label).toBeLessThan(.0001);
      }
      finish.mockClear();
      pose(0,true);
      pose(0,false,true);
      body.guard=false;
      pose(0);
      expect(finish).not.toHaveBeenCalled();
    }finally{finish.mockRestore();rig.dispose();actor.mixer.stopAllAction();}
  }
},30000);

it('moves the twenty skinned characters and the clipless personal body through the local controller',async()=>{
  const load=careerLoader();
  for(const character of [careerMotionRole(undefined,'rpm-current')!,...careerCharacters.slice(1)]){
    const source=await load(character.url);
    const {root,clips}=fitCareerCharacter(source.scene,character);
    const group=clone(root) as T.Group;
    const actor=careerActor(group,clips);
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
    } finally {rig.dispose();actor.mixer.stopAllAction();}
  }
},60000);

// Measure the actual soles separately in bind space before the body turns.
// Ankle height alone misses both tipped shoes and a distorted leg solve.
function careerSoleHeights(group:T.Group){
  group.updateMatrixWorld(true);
  const vertex=new T.Vector3();
  const samples:{mesh:T.SkinnedMesh;left:number[];right:number[]}[]=[];
  group.traverse(mesh=>{
    if(!(mesh instanceof T.SkinnedMesh))return;
    const left:number[]=[],right:number[]=[];
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
      if(vertex.y<.10)(vertex.x>0?left:right).push(i);
    }
    if(left.length||right.length)samples.push({mesh,left,right});
  });
  return (side:'left'|'right')=>{
    let y=Infinity;
    for(const sample of samples)for(const i of sample[side]){
      sample.mesh.getVertexPosition(i,vertex).applyMatrix4(sample.mesh.matrixWorld);
      y=Math.min(y,vertex.y);
    }
    return y;
  };
}

it('grounds both fitted shoes through low stance, alternating steps and standing back up',async()=>{
  const load=careerLoader();
  for(const role of [careerMotionRole(undefined,'rpm-current')!,...careerCharacters.slice(1)]){
    const {root,clips}=fitCareerCharacter((await load(role.url)).scene,role);
    const group=clone(root) as T.Group,scale=group.children[0].scale.clone();
    const sole=careerSoleHeights(group);
    const actor=careerActor(group,clips),rig=new FirstPersonBody(new T.Scene());
    const player={x:12,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody();
    body.y=3.25;
    body.yaw=.81;
    let time=0;
    const advance=(frames:number,eyes=false)=>{
      for(let i=0;i<frames;i++){
        time+=1/60;
        rig.update(actor,player,body,time,1/60,undefined,eyes);
      }
      group.updateMatrixWorld(true);
      expect(group.children[0].scale,role.label).toEqual(scale);
    };
    const contact=(left:number,right:number)=>{
      expect(Math.abs(sole('left')-body.y-left),role.label).toBeLessThan(.006);
      expect(Math.abs(sole('right')-body.y-right),role.label).toBeLessThan(.006);
    };
    try{
      advance(18);
      body.crouched=true;
      body.eye=MOTOR.crouchEye;
      // During weight transfer the advancing shoe lifts. The other one
      // must already support the character, including the wider media rig.
      advance(6);
      expect(Math.abs(Math.min(sole('left'),sole('right'))-body.y),role.label).toBeLessThan(.006);
      advance(10);
      contact(0,0);
      player.speed=MOTOR.crouch;
      body.travelZ=-MOTOR.crouch;
      body.gait=0;
      advance(18);
      contact(.045,0);
      body.gait=Math.PI;
      advance(1);
      contact(0,.045);
      body.yaw=-.76;
      advance(1,true);
      contact(0,.045);
      body.crouched=false;
      body.eye=MOTOR.eye;
      body.travelZ=player.speed=0;
      advance(24);
      expect(group.position.y,role.label).toBe(body.y);
      expect(Math.abs(Math.min(sole('left'),sole('right'))-body.y),role.label).toBeLessThan(.006);
    }finally{rig.dispose();actor.mixer.stopAllAction();}
  }
},60000);

// A socket alone could be aligned while the sleeve or wrist misses the grip.
// Sample the actual weighted hand geometry after each controller update.
function handSurface(root:T.Group,wrist:T.Bone){
  const samples:{mesh:T.SkinnedMesh;indices:number[]}[]=[];
  root.traverse(mesh=>{
    if(!(mesh instanceof T.SkinnedMesh))return;
    const joint=mesh.skeleton.bones.indexOf(wrist);
    if(joint<0)return;
    const {skinIndex,skinWeight}=mesh.geometry.attributes;
    const indices:number[]=[];
    for(let i=0;i<skinIndex.count;i++)
      if(skinIndex.getX(i)===joint&&skinWeight.getX(i)>.5)indices.push(i);
    if(indices.length)samples.push({mesh,indices});
  });
  const vertex=new T.Vector3();
  return (target:T.Vector3)=>{
    let nearest=Infinity;
    for(const {mesh,indices} of samples)for(const i of indices)
      nearest=Math.min(nearest,mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).distanceTo(target));
    return nearest;
  };
}

it('seats the Career cast on the moving Lana hull and follows both sides of the steering wheel',async()=>{
  const load=careerLoader();
  const hull=(await load('/assets/tirana-streets/environment/lana-watercraft.glb')).scene;
  hull.rotation.y=-Math.PI/2;
  hull.updateMatrixWorld(true);
  const grip=(sign:number)=>new T.Box3().setFromObject(hull.getObjectByName('Personal_watercraft_handgrip'+sign)!,true)
    .getCenter(new T.Vector3());
  const grips={left:grip(1),right:grip(-1)};
  const restY=LANA_SKI_Y-new T.Box3().setFromObject(hull).min.y-LANA_CRAFT_DRAFT;
  for(const character of [...careerCharacters,careerMotionRole(undefined,'rpm-current')!]){
    const source=await load(character.url);
    const {root:group,clips}=character.id==='turi'
      ? {root:normalizePlayableHuman(source.scene),clips:source.animations}
      : fitCareerCharacter(source.scene,character);
    const actor=careerActor(group,clips);
    const player={x:12,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody(),rig=new FirstPersonBody(new T.Scene()),bones=humanoidBones(group);
    const at=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3());
    const fitted=!!group.userData.careerCharacter;
    const sole=fitted ? careerSoleHeights(group) : undefined;
    const shoes=new Map<string,{height:number;toe:T.Vector3}>();
    if(sole)for(const side of ['left','right'] as const){
      const ankle=at(side+'foot');
      shoes.set(side,{height:ankle.y-sole(side),toe:at(side+'toebase').sub(ankle).normalize()});
    }
    const surface={left:handSurface(group,bones.get('lefthand')!),right:handSurface(group,bones.get('righthand')!)};
    const contact=(side:'left'|'right',target:T.Vector3)=>{
      expect(humanoidPalmPoint(bones,side).distanceTo(target),character.label).toBeLessThan(.002);
      expect(surface[side](target),character.label).toBeLessThan(.033);
    };
    try{
      // The normal unarmed idle clip is active when a player boards.
      rig.update(actor,player,body,0,.1,undefined,false);
      await rig.prepare('egg');
      body.grounded=false;
      body.interaction='watercraft';
      for(const [index,speed,roll] of [[0,0,0],[1,12,.24],[2,9,-.24]]){
        // A stale pocket selection cannot appear over the handlebars.
        player.weapon=index===2?'egg':'';
        const time=3.7+index,heading=body.yaw=1.25-index;
        const craft={dock:LANA_JET_SKI_DOCKS[index],x:player.x,z:player.z,heading,roll,speed};
        const {bob,pitch,roll:bank}=lanaCraftMotion(time,index,craft);
        const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,heading+Math.PI,bank,'YXZ'))
          .setPosition(craft.x,restY+bob,craft.z);
        const before=structuredClone({player,body,craft});
        rig.update(actor,player,body,time,1/60,undefined,false,craft);
        group.updateMatrixWorld(true);
        expect({player,body,craft}).toEqual(before);
        expect(rig.weapon.visible).toBe(false);
        const inverse=matrix.clone().invert();
        for(const side of ['left','right'] as const){
          contact(side,grips[side].clone().applyMatrix4(matrix));
          const ankle=at(side+'foot').applyMatrix4(inverse);
          expect(at(side+'toebase').applyMatrix4(inverse).z-ankle.z,character.label).toBeGreaterThan(.08);
          expect(Math.abs(ankle.x),character.label).toBeGreaterThan(.32);
        }
      }
      player.weapon='';
      body.interaction='driving';
      for(const vehicle of fitted ? ['city-car','golf-gti','benz','tirana-bus'] : ['city-car']){
        const planted=new Map<string,T.Vector3>();
        for(const steering of [-1,0,.65,1]){
          const car={x:player.x,z:player.z,model:vehicle==='tirana-bus'?vehicle:'city-car',
            collectionVehicle:['golf-gti','benz'].includes(vehicle)?vehicle:undefined,heading:steering+1.4,steering} as Car;
          const before=structuredClone({player,body,car});
          rig.update(actor,player,body,7+steering,1/60,car,steering>0);
          group.updateMatrixWorld(true);
          expect({player,body,car}).toEqual(before);
          const {seat,leftPedal,rightPedal}=vehicleAnchors(car);
          expect(at('hips').distanceTo(new T.Vector3().copy(carPoint(car,{...seat,z:seat.z-.035})))).toBeLessThan(.001);
          const rim=steeringWheelContacts(car);
          for(const side of ['left','right'] as const){
            const label=character.label+' '+vehicle+' '+side;
            contact(side,new T.Vector3().copy(rim[side]));
            if(!sole)continue;
            const rest=shoes.get(side)!,ankle=at(side+'foot');
            const pedal=carPoint(car,side==='left'?leftPedal:rightPedal);
            // These are ankle targets, not modelled pedals. A short leg may
            // rest farther back, but never lift or slide while steering.
            expect(Math.abs(sole(side)+rest.height-pedal.y),label).toBeLessThan(.04);
            const inverse=group.quaternion.clone().invert();
            const toe=at(side+'toebase').sub(ankle).applyQuaternion(inverse);
            expect(toe.angleTo(rest.toe),label).toBeLessThan(.001);
            const offset=ankle.sub(pedal).applyQuaternion(inverse);
            expect(Math.hypot(offset.x,offset.y),label).toBeLessThan(.001);
            expect(offset.z,label).toBeLessThan(.001);
            expect(offset.z,label).toBeGreaterThan(-.29);
            if(planted.has(side))expect(offset.distanceTo(planted.get(side)!),label).toBeLessThan(.001);
            else planted.set(side,offset);
          }
        }
      }
      body.interaction='free';
      body.grounded=true;
      for(let i=0;i<18;i++)rig.update(actor,player,body,9+i/60,1/60,undefined,false);
      group.updateMatrixWorld(true);
      if(sole)expect(Math.abs(Math.min(sole('left'),sole('right'))-body.y),character.label).toBeLessThan(.006);
    } finally {rig.dispose();actor.mixer.stopAllAction();}
  }
},60000);

it('keeps a private head attached through run, jump, landing and camera switches on every supported template',async()=>{
  const load=careerLoader();
  for(const role of AVATAR_BODIES){
    const source=await load(role.url);
    // Replicate both clone boundaries. The shared loader reads bounds before
    // fitting. Its independent NPC model must keep the original control rig.
    const scene=clone(source.scene);
    new T.Box3().setFromObject(scene);
    const fitted=careerMotionRole(undefined,role.id);
    const {root,clips}=fitted ? fitCareerCharacter(scene,fitted)
      : {root:normalizePlayableHuman(scene),clips:source.animations};
    const group=clone(root) as T.Group,bones=humanoidBones(group);
    // A metre-scale head proxy exercises the actual private head fitting
    // and collar, without needing a user's photographs in the test suite.
    const head=new T.Group(),mm=new T.Group();
    mm.name='HeadGeometry';
    mm.scale.setScalar(.001);
    const ear=new T.Mesh(new T.BoxGeometry(16,40,20));
    ear.name='Ear_L';
    ear.geometry.setAttribute('color',new T.Float32BufferAttribute([.45,.32,.21],3));
    mm.add(ear,new T.Mesh(new T.BoxGeometry(180,220,202)));
    head.add(mm);
    const mount=attachAvatarHead(group,head,{replaceTuriHead:true,body:role.id})!;
    expect(mount,role.id).toBeTruthy();
    const joint=bones.get('head')!,offset=mount.group.position.clone();
    const neck=mount.group.getObjectByName('NeckJoin') as T.SkinnedMesh;
    expect(neck.skeleton.bones).toContain(joint);
    const actor={...careerActor(group,clips),personalAvatarMount:mount};
    const body=createBody(),rig=new FirstPersonBody(new T.Scene());
    const player={x:3,z:8,speed:MOTOR.run,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    body.travelZ=-MOTOR.run;
    let time=0;
    const frame=(eyes=false)=>{
      time+=1/60;
      rig.update(actor,player,body,time,1/60,undefined,eyes);
      group.updateMatrixWorld(true);
      expect(mount.group.visible,role.id).toBe(!eyes);
      expect(mount.group.getWorldPosition(new T.Vector3()).distanceTo(joint.localToWorld(offset.clone()))).toBeLessThan(.0001);
    };
    try{
      frame();
      await import('./turiJumpPresentation.mjs');
      for(let i=0;i<20;i++)frame();
      body.grounded=false;
      for(let i=1;i<36;i++){
        body.vy=MOTOR.jumpSpeed-MOTOR.gravity*i/60;
        frame();
      }
      body.grounded=true;
      body.vy=0;
      body.landUntil=time+.16;
      frame();
      const height=()=>bones.get('hips')!.getWorldPosition(new T.Vector3()).y;
      const landing=height();
      for(let i=0;i<4;i++)frame();
      expect(landing-height(),role.id).toBeGreaterThan(.05);
      frame(true);
      frame(false);
      expect(group.position.toArray()).toEqual([player.x,body.y,player.z]);
    }finally{
      rig.dispose();
      actor.mixer.stopAllAction();
      mount.detach();
    }
    expect(mount.group.parent).toBeNull();
    expect(mount.group.getObjectByName('NeckJoin')).toBeUndefined();
  }
},60000);
