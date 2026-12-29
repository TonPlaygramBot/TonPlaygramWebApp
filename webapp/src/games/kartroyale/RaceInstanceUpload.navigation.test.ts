// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js';
import {KartGround,fittedAxles} from './KartGround';
import {RaceItemEffects} from './RaceItemEffects';
import {RaceEffects} from './raceEffects';
import type {KartMotion} from './KartMotion';
import type {Racer,Track} from './simulation.mjs';

// Run Three's real allocation, version and subrange logic. Only WebGL's
// destination buffers are emulated so we can inspect every submitted float.
function uploads(){
  let bound:{data:Float32Array};
  const sizes:number[]=[];
  const attributes=new WebGLAttributes({
    createBuffer:()=>({}),
    bindBuffer:(_:number,buffer:typeof bound)=>{bound=buffer;},
    bufferData:(_:number,source:Float32Array)=>{bound.data=source.slice();sizes.push(source.byteLength);},
    bufferSubData:(_:number,offset:number,source:Float32Array,start=0,count=source.length)=>{
      bound.data.set(source.subarray(start,start+count),offset/4);
      sizes.push(count*4);
    }
  } as unknown as WebGL2RenderingContext);
  return (mesh:T.InstancedMesh)=>{
    sizes.length=0;
    if(mesh.visible)for(const attr of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.getAttribute('color')]){
      if(!(attr instanceof T.InstancedBufferAttribute))continue;
      attributes.update(attr,0x8892);
      const length=mesh.count*attr.itemSize;
      expect(bound.data.subarray(0,length)).toEqual(attr.array.subarray(0,length));
    }
    return sizes.slice();
  };
}

const kart={id:'local',x:0,z:0,yaw:0,velocityYaw:.5,speed:17,drifting:true,groundY:0,
  impact:.65,impactMaterial:'metal',impactNx:1,impactNz:0} as Racer;

it('sends the current shadow and brake prefixes and keeps every skid slot through skipped draws and wrap',()=>{
  const send=uploads(),ground=new KartGround('night'),axles=fittedAxles([]),visual=new T.Group();
  const motion={lift:0,tumble:0,wheelTravel:[0,0,0,0],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
  const spill=ground.brakeSpill!;
  const frame=(i:number,commit=true,low=false)=>{
    visual.position.set(0,.13,i*.15);
    ground.begin();
    ground.add({...kart,braking:true},visual,axles,motion,commit,low,true,{halfSpan:.46,z:-.8});
    ground.end();
  };
  try{
    frame(0);
    expect(send(ground.rubber)).toEqual([]);
    expect(send(ground.shade)).toEqual([5120,1280]); // initial allocation
    expect(send(spill)).toEqual([2048]);
    frame(1);
    expect(send(ground.shade)).toEqual([320,80]);
    expect(send(spill)).toEqual([128]);
    expect(send(ground.rubber)).toEqual([32768]);
    frame(2,true,true);
    expect(send(ground.shade)).toEqual([64,16]);
    expect(send(spill)).toEqual([]);
    expect(send(ground.rubber)).toEqual([128]);
    for(let i=3;i<=255;i++)frame(i);
    expect(send(ground.shade)).toEqual([320,80]);
    expect(send(spill)).toEqual([128]);
    expect(send(ground.rubber)).toEqual([506*64]);
    frame(256);
    frame(257);
    frame(258,false);
    expect(send(ground.rubber)).toEqual([128,256]);
    frame(259,false);
    expect(send(ground.rubber)).toEqual([128]); // same two live strips
    for(let i=260;i<=525;i++)frame(i);
    expect(send(ground.rubber)).toEqual([32768]);
    expect(send(ground.rubber)).toEqual([]);
  }finally{
    for(const mesh of [ground.shade,ground.rubber,spill]){
      mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
  }
});

it('uploads only the active transform and RGB prefixes for bumper and item sparks',()=>{
  const send=uploads(),fx=new RaceEffects(new T.PerspectiveCamera()),items=new RaceItemEffects();
  const track={length:400,points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]} as Track;
  const me={...kart,itemImpact:{id:3,at:1,x:2,y:.65,z:7,yaw:Math.PI/2}};
  const debris=fx.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
  const sparks=items.group.getObjectByName('Rocket contact sparks') as T.InstancedMesh;
  const tick=(time:number)=>{
    fx.update(.02,[me],new Map(),me.id,false);
    items.update([me],me,track,time);
  };
  try{
    fx.crash(me);
    tick(1.02);
    expect(send(debris)).toEqual([192*64,192*12]);
    expect(send(sparks)).toEqual([336*64,336*12]);
    tick(1.04);
    tick(1.06);
    expect(send(debris)).toEqual([8*64,8*12]);
    expect(send(sparks)).toEqual([14*64,14*12]);
    tick(1.6);
    expect(send(sparks)).toEqual([]);
    tick(1.04);
    expect(send(sparks)).toEqual([14*64,14*12]);
  }finally{
    fx.dispose();items.dispose();
  }
});
