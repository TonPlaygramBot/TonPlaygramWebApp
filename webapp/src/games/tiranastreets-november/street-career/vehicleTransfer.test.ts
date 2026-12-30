import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {expect,test,vi} from 'vitest';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import type {Actor} from '../cityBaseRenderer';
import {selectedPlayerUrl} from '../playerCatalog.mjs';
import type {Car,Player} from '../shared/engine.mjs';
import {FirstPersonBody} from './FirstPersonBody';
import {StreetRenderer} from './StreetRenderer';
import type {StreetSimulation} from './StreetSimulation.mjs';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {createBody} from './playerCore.mjs';
import {carPoint,vehicleAnchors} from './vehicleCore.mjs';
import {poseVehicleDoors,sampleVehicleTransfer} from './vehicleTransfer.mjs';

async function asset(path:string){
  const data=await readFile(new URL('../../../../public'+path,import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
}

function fixture(){
  const car={id:'car',x:12,z:-9,model:'city-car',heading:1.4,speed:0,steering:0} as Car;
  const player={id:'local',x:car.x,z:car.z,carId:car.id,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(car.heading);
  body.interaction='exiting';
  body.action={kind:'exiting',start:0,duration:.7,targetId:car.id};
  const state={players:{local:player},cars:[car],traffic:[],units:[],elapsed:.35,mode:'royale-local-3d'};
  const world={surface:()=>groundHeight(car.x,car.z),clear:()=>true,clearance:()=>true};
  return {body,state,world,player,cars:()=>[car],access:{parachute:{open:false}}} as unknown as StreetSimulation;
}

test('exit side follows live clearance in car space and a blocked departure leaves no pose',()=>{
  const sim=fixture(),car=sim.state.cars[0];
  const before=structuredClone({state:sim.state,body:sim.body});
  expect(sampleVehicleTransfer(sim)?.side).toBe(0);
  sim.world.clearance=p=>(p.x-car.x)*Math.cos(car.heading)-(p.z-car.z)*Math.sin(car.heading)>0;
  const right=sampleVehicleTransfer(sim);
  expect(right?.side).toBe(1);
  expect(right?.opening).toBeCloseTo(1);
  sim.world.clearance=()=>false;
  expect(sampleVehicleTransfer(sim)).toBeUndefined();
  expect({state:sim.state,body:sim.body}).toEqual(before);
  sim.world.clearance=()=>true;
  car.speed=3;
  expect(sampleVehicleTransfer(sim)).toBeUndefined();
  car.speed=0;sim.body.action=null;
  expect(sampleVehicleTransfer(sim)).toBeUndefined();
});

test('the selected city-car door swings out horizontally and resets on cancellation',async()=>{
  const {scene}=await asset('/assets/tirana-streets/living/city-car.glb');
  const root=new T.Group();
  root.add(scene);root.rotation.y=Math.PI;
  const sim=fixture(),sample=sampleVehicleTransfer(sim)!;
  const handle=(side:number)=>{
    root.updateMatrixWorld(true);
    const node=root.getObjectByName(side?'BodyDoorRHandle01':'BodyDoorLHandle01')!;
    return new T.Box3().setFromObject(node).getCenter(new T.Vector3());
  };
  for(const side of [0,1] as const){
    const rest=handle(side),other=handle(1-side);
    const transfer={...sample,side};
    poseVehicleDoors(root,transfer);
    const open=handle(side);
    expect((open.x-rest.x)*(side?1:-1)).toBeGreaterThan(.8);
    expect(open.y).toBeCloseTo(rest.y,5);
    expect(transfer.handle!.distanceTo(open)).toBeLessThan(.001);
    expect(handle(1-side)).toEqual(other);
    poseVehicleDoors(root,undefined);
    expect(handle(side)).toEqual(rest);
  }
});

test('the selected Turi moves through the doorway to the seat and back without moving the player',async()=>{
  const gltf=await asset(selectedPlayerUrl()!);
  const group=normalizePlayableHuman(gltf.scene),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,importedRig:{bones}} as Actor;
  const present=(StreetRenderer.prototype as any).presentLocalPlayer;
  const sim=fixture(),{body,state,player}=sim,car=state.cars[0];
  const anchors=vehicleAnchors(car);
  const seat=carPoint(car,{...anchors.seat,z:anchors.seat.z-.035});
  const rig=new FirstPersonBody(new T.Scene());
  const renderer={simulation:sim,bodyRig:rig,pavement:{reset:()=>0,update:()=>0},
    landscape:{setLanaRider(){}},vehicleView:'chase',eyeView:false,cameraInsidePlayer:false,royalePickupTimes:new WeakMap(),
    vehicleTransfer:sampleVehicleTransfer(sim)};
  // Keep the fixture's camera switches, but exercise the real local avatar
  // hooks (including the no-private-head path) without constructing WebGL.
  Object.setPrototypeOf(renderer,StreetRenderer.prototype);
  const at=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3());
  const frame=(time:number)=>{
    state.elapsed=time;
    renderer.vehicleTransfer=sampleVehicleTransfer(sim);
    present.call(renderer,actor,state,'local',1/60);
    return at('hips');
  };
  try{
    const door=carPoint(car,anchors.doors[0]);
    player.x=door.x;player.z=door.z;player.carId=null;
    body.y=door.y;
    body.action={kind:'entering',side:0,start:0,duration:1.1,targetId:car.id};
    body.interaction='entering';
    const seated=new T.Vector3().copy(seat);
    let previous=frame(0);
    expect(previous.distanceTo(seated)).toBeGreaterThan(.9);
    const original=structuredClone({player,body,car});
    for(let i=1;i<=66;i++){
      const current=frame(i/60);
      expect(current.distanceTo(previous)).toBeLessThan(.09);
      if(i===33){
        expect(current.distanceTo(seated)).toBeGreaterThan(.3);
        expect(current.distanceTo(seated)).toBeLessThan(.9);
        expect(at('rightfoot').y-at('leftfoot').y).toBeGreaterThan(.035);
      }
      for(const name of ['lefthand','righthand','leftfoot','rightfoot'])
        expect(at(name).toArray().every(Number.isFinite)).toBe(true);
      previous=current;
    }
    expect(previous.distanceTo(seated)).toBeLessThan(.001);
    expect({player,body,car}).toEqual(original);
    renderer.eyeView=true;
    expect(frame(.85).distanceTo(seated)).toBeGreaterThan(.95);
    renderer.eyeView=false;
    Object.assign(player,{x:car.x,z:car.z,carId:car.id});
    state.mode='free';
    body.interaction='exiting';
    body.action={kind:'exiting',start:2,duration:.7,targetId:car.id};
    sim.world.clearance=p=>p.z<car.z;
    expect(frame(2).distanceTo(seated)).toBeLessThan(.001);
    const middle=frame(2.35);
    expect(middle.distanceTo(seated)).toBeGreaterThan(.6);
    const outside=frame(2.69),exit=renderer.vehicleTransfer!.exit!;
    expect(Math.hypot(outside.x-exit.x,outside.z-exit.z)).toBeLessThan(.15);
    expect(player.carId).toBe(car.id);
    renderer.vehicleView='cockpit';
    expect(frame(2.69).distanceTo(seated)).toBeLessThan(.001);
  }finally{rig.dispose();}
});

test('each road actor resolves its own steering wheel only once, even when missing',()=>{
  const render=Object.create(StreetRenderer.prototype);
  const car=fixture().state.cars[0];
  const actor={group:new T.Group()},replacement={group:new T.Group()};
  const absent=vi.spyOn(actor.group,'getObjectByName');
  render.presentVehicle(actor,car,true,false);
  expect(absent).not.toHaveBeenCalled();
  render.presentVehicle(actor,car,true,true);
  render.presentVehicle(actor,car,true,true);
  expect(absent).toHaveBeenCalledTimes(1);
  const wheel=new T.Group();
  wheel.name='InteriorSteeringCylinder';
  wheel.rotation.z=.3;
  replacement.group.add(wheel);
  const lookup=vi.spyOn(replacement.group,'getObjectByName');
  for(const steering of [1,-1,.6,0]){
    car.steering=steering;
    render.presentVehicle(replacement,car,true,true);
    expect(wheel.rotation.z).toBeCloseTo(.3-steering*.55,6);
  }
  expect(lookup).toHaveBeenCalledTimes(1);
});
