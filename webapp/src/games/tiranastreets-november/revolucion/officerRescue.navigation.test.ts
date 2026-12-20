// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { loadCrowd } from './cast';
import { loadPolice } from './police';
import { createDynamicCast } from './dynamicCast';
import { preset, startSession } from './session.mjs';
import { kits, pose } from './arcade.mjs';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

// Decode the production GLBs and animation tracks. Only replace the
// image and canvas APIs required by the browser's texture loader.
async function actors() {
  vi.stubGlobal('window',{location:{href:'https://example.test/'}});
  vi.stubGlobal('Image',class {async decode(){}});
  const context=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  vi.stubGlobal('fetch',async (href:string)=>{
    const {pathname}=new URL(href,window.location.href);
    return new Response(readFileSync(new URL('../../../../public'+pathname,import.meta.url)));
  });
  const parse=GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(function(this:GLTFLoader,bytes,path){
    this.register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
  });
  const police=await loadPolice(), crowd=await loadCrowd(new AbortController().signal);
  const officers=[0,1,2].map(i=>police.officer(i));
  const people=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',i,true));
  const scene=new T.Group(), camera=new T.PerspectiveCamera(61,.65,.01,260);
  scene.rotation.y=.84;
  scene.position.set(150,.3,-80);
  scene.add(...officers.map(a=>a.group),...people.map(a=>a.group));
  const cast=createDynamicCast(scene,people,officers);
  const session=startSession(preset('free'));
  const march={session,elapsed:1,player:{x:0,z:0,vx:0,vz:0}};
  session.crowd.agents.forEach((a,i)=>Object.assign(a,{
    visible:i<3,x:[0,-.78,.78][i]??0,z:-3,yaw:Math.PI,duel:{...pose(0),panelDown:true}
  }));
  const draw=(far=false,calm=false)=>{
    camera.position.set(0,far?22:1.6,2);
    cast.draw(march,camera,0,0,calm);
  };
  const rig=(index:number)=>officers.find(({group:g})=>g.visible && g.position.x===session.crowd.agents[index].x)!.group;
  const dispose=()=>{cast.dispose();police.dispose();crowd.dispose();};
  return {agents:session.crowd.agents,officers,scene,draw,rig,dispose};
}
const pos=(group:T.Group,name:string)=>group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
const props=(g:T.Group)=>['FNSH shield','FNSH · belt baton','Police · rubber baton'].map(n=>g.getObjectByName(n)!.visible);

it('keeps one baton per FNSH and releases the shield and both sockets across the atlas, cuts and pooled reuse',async()=>{
  const {agents,officers,scene,draw,rig,dispose}=await actors();
  try {
    const [patient]=agents;
    expect(props(officers[0].group)).toEqual([true,true,false]);
    draw();
    expect(props(rig(0))).toEqual([true,false,true]);
    Object.assign(patient.duel!,{action:{...kits.pad,kind:'pad',variant:'jab',age:.21}});
    draw();
    expect(props(rig(0))).toEqual([true,false,true]);
    const tip=rig(0).getObjectByName('Police · rubber baton')!.localToWorld(new T.Vector3(0,.506,0));
    expect(rig(0).worldToLocal(tip).y).toBeGreaterThan(2);
    Object.assign(patient.duel!,{action:null,reach:1});
    draw();
    expect(props(rig(0))).toEqual([true,true,false]);
    Object.assign(patient.duel!,{panelDown:false,reach:0});
    draw();
    expect(props(rig(0))).toEqual([true,false,true]);
    Object.assign(patient.duel!,{guard:1});
    draw();
    expect(props(rig(0))).toEqual([true,true,false]);
    Object.assign(patient,{knockedOut:4,equipmentDropped:true});
    Object.assign(patient.duel!,{guard:0,fall:.82,panelDown:true});
    draw();
    const borrowed=rig(0);
    expect(props(borrowed)).toEqual([false,false,false]);
    draw(true);
    const counts=()=>['shields','batons'].map(n=>(scene.getObjectByName('FNSH · distant '+n) as T.InstancedMesh).count);
    expect(counts()).toEqual([2,2]);
    Object.assign(patient,{visible:false});
    draw();
    expect(borrowed.visible).toBe(true);
    expect(props(borrowed)).toEqual([true,false,true]);
    Object.assign(patient,{visible:true,knockedOut:0});
    Object.assign(patient.duel!,{fall:0});
    draw(false,true);
    expect(props(rig(0))).toEqual([false,false,false]);
    Object.assign(patient,{equipmentDropped:false});
    draw();
    expect(props(rig(0))).toEqual([true,false,true]);
    draw(true);
    expect(counts()).toEqual([3,3]);
  } finally { dispose(); }
},30_000);

it('steps up, ducks through the Sprinter door and frees the rig only inside the van',async()=>{
  const {agents,officers,draw,rig,dispose}=await actors();
  try {
    const [p]=agents;
    draw();
    const shoulder=()=>rig(0).worldToLocal(pos(rig(0),'upperarm01L')).y;
    const standing=shoulder();
    Object.assign(p,{boarding:1.7,boardRise:.205,duck:1});
    for (const calm of [false,true]) {
      draw(false,calm);
      expect(rig(0).position.y).toBeCloseTo(.205);
      expect(shoulder()).toBeLessThan(standing-.08);
      expect(rig(0).getObjectByName('FNSH shield')!.position.z).toBeGreaterThan(0);
      const before=pos(rig(0),'wristL');
      draw(false,calm);
      expect(pos(rig(0),'wristL').distanceTo(before)).toBeLessThan(1e-5);
    }
    Object.assign(p,{boarded:true,hidden:true,boardRise:.41});
    draw();
    expect(officers.filter(o=>o.group.visible)).toHaveLength(2);
    Object.assign(p,{boarded:false,hidden:false,boarding:0,duck:0,boardRise:0});
    draw();
    expect(rig(0).position.y).toBe(0);
    expect(shoulder()).toBeCloseTo(standing,2);
  } finally { dispose(); }
},30_000);

it('puts both helpers on opposite arms and mirrors an assisted limp without drifting during a pause',async()=>{
  const {agents,draw,rig,dispose}=await actors();
  try {
    const [patient,left,right]=agents;
    Object.assign(patient,{knockedOut:4,equipmentDropped:true,crew:[1,2]});
    Object.assign(patient.duel!,{fall:.82});
    for(const a of [left,right]) Object.assign(a,{z:-3.24,evac:{patient:0,wing:Math.sign(a.x),grip:1}});
    draw();
    for(const i of [1,2]) {
      expect(props(rig(i))).toEqual([true,true,false]);
      const suffix=i===1?'R':'L';
      const start=pos(rig(0),'upperarm01'+suffix), end=pos(rig(0),'lowerarm01'+suffix);
      for(const [wrist,t] of [['L',.86],['R',.29]] as const) {
        const target=start.clone().lerp(end,t);
        // The hand wraps around the sleeve. Its middle knuckle should
        // meet the upper arm, keeping a palm's width for the glove.
        expect(pos(rig(i),'finger3-2'+wrist).distanceTo(target)).toBeLessThan(.12);
      }
    }
    Object.assign(patient,{knockedOut:0,equipmentDropped:false,limping:true,supportGrip:1});
    Object.assign(patient.duel!,{fall:0});
    for(const i of [1,2]) {
      const helper=agents[i],suffix=i===1?'R':'L',other=i===1?'L':'R';
      patient.crew=[i];
      Object.assign(helper,{z:-3,visible:true});
      Object.assign(agents[3-i],{visible:false});
      for(const cycle of [.15,.44,.83]){
        for(const a of [patient,helper]) Object.assign(a.motion!,{stride:.9,cycle});
        draw();
        const p=rig(0),h=rig(i);
        expect(props(p)).toEqual([true,true,false]);
        expect(props(h)).toEqual([true,true,false]);
        const wrist=pos(p,'wrist'+suffix);
        expect(wrist.distanceTo(pos(h,'upperarm01'+other))).toBeLessThan(.26);
        expect(pos(p,'lowerarm01'+suffix).y).toBeGreaterThan(pos(p,'upperarm01'+suffix).y+.09);
        expect(pos(h,'wrist'+other).distanceTo(pos(p,'upperarm01'+suffix))).toBeLessThan(.30);
        draw();
        expect(wrist.distanceTo(pos(p,'wrist'+suffix))).toBeLessThan(1e-5);
      }
    }
  } finally { dispose(); }
},30_000);
