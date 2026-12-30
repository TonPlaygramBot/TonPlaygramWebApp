// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { loadTuri } from './turi';
import { loadCrowd } from './cast';
import { loadPolice } from './police';
import { startContact } from './contact.mjs';
import { createFoot } from './patrolFoot.mjs';
import { createPatrolCast } from './patrolCast';
import { sprayTiming } from './sprayTiming.mjs';
import { districts } from './districtLocations.mjs';
import { createDynamicCast } from './dynamicCast';
import { preset, startSession } from './session.mjs';
import { kits, pose } from './arcade.mjs';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

// Decode the production GLBs and animation tracks. Only replace the
// image and canvas APIs required by the browser's texture loader.
async function actors(player=false,career=false) {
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
    this.register(()=>({name:player?'EXT_texture_webp':'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
  });
  const police=await loadPolice(), crowd=await loadCrowd(new AbortController().signal);
  const officers=[0,1,2].map(i=>police.officer(i));
  const people=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',i,true));
  const scene=new T.Group(), camera=new T.PerspectiveCamera(61,.65,.01,260);
  scene.rotation.y=.84;
  scene.position.set(150,.3,-80);
  scene.add(...officers.map(a=>a.group),...people.map(a=>a.group));
  if (player) vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  const turi=player ? await loadTuri() : null;
  if (turi) scene.add(turi.group);
  const cast=createDynamicCast(scene,people,officers,turi?.rescue.sockets);
  const session=startSession(career ? {...preset('free'),count:100,career} : preset('free'));
  const march={session,elapsed:1,player:{x:0,z:0,vx:0,vz:0}};
  session.crowd.agents.forEach((a,i)=>Object.assign(a,{
    visible:i<3,x:[0,-.78,.78][i]??0,z:-3,yaw:Math.PI,duel:{...pose(0),panelDown:true}
  }));
  const draw=(far=false,calm=false)=>{
    camera.position.set(0,far?22:1.6,2);
    cast.draw(march,camera,0,0,calm);
  };
  const rig=(index:number)=>officers.find(({group:g})=>g.visible && g.position.x===session.crowd.agents[index].x)!.group;
  const dispose=()=>{cast.dispose();turi?.dispose();police.dispose();crowd.dispose();};
  return {agents:session.crowd.agents,officers,scene,turi,people,draw,rig,dispose,police,march,cast,camera};
}
const pos=(group:T.Group,name:string)=>group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
const props=(g:T.Group)=>['FNSH shield','FNSH · belt baton','Police · rubber baton'].map(n=>g.getObjectByName(n)!.visible);
const spray=(g:T.Group)=>g.getObjectByName('FNSH · belt spray')!;

it('keeps a broken FNSH visor and a lost shield on their Career owners across rig reuse',async()=>{
  const {agents,officers,scene,draw,rig,dispose,cast}=await actors(false,true);
  const screen=(g:T.Group)=>g.getObjectByName('Clear face screen') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const released=vi.fn();
  try {
    draw();
    const borrowed=rig(0), original=screen(borrowed).material, lens=screen(borrowed).geometry;
    Object.assign(agents[0],{helmetBroken:true,shieldLost:true});
    draw();
    const damaged=screen(borrowed).material;
    expect(damaged).not.toBe(original);
    expect(damaged.map).toBeInstanceOf(T.CanvasTexture);
    damaged.map!.addEventListener('dispose',released);
    expect(screen(borrowed).geometry).toBe(lens);
    expect(screen(rig(1)).material).toBe(original);
    expect(props(borrowed)[0]).toBe(false);
    Object.assign(agents[1],{helmetBroken:true});
    draw(false,true);
    expect(screen(rig(1)).material).toBe(damaged);
    expect(props(rig(1))[0]).toBe(true);
    draw(true);
    expect((scene.getObjectByName('FNSH · distant shields') as T.InstancedMesh).count).toBe(2);
    expect((scene.getObjectByName('FNSH · distant batons') as T.InstancedMesh).count).toBe(3);
    expect(officers.every(o=>screen(o.group).material===original)).toBe(true);
    Object.assign(agents[0],{visible:false});
    Object.assign(agents[1],{helmetBroken:false});
    draw();
    expect(borrowed.visible).toBe(true);
    expect(screen(borrowed).material).toBe(original);
    expect(props(borrowed)[0]).toBe(true);
    Object.assign(agents[0],{visible:true});
    draw();
    expect(screen(rig(0)).material).toBe(damaged);
    cast.reset();
    expect(officers.every(o=>screen(o.group).material===original)).toBe(true);
  } finally { dispose(); }
  expect(released).toHaveBeenCalledOnce();
},15000);

it('keeps one baton per FNSH and releases the shield and both sockets across the atlas, cuts and pooled reuse',async()=>{
  const {agents,officers,scene,draw,rig,dispose}=await actors();
  try {
    const [patient]=agents;
    expect(spray(officers[0].group).visible).toBe(true);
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
    expect(spray(borrowed).visible).toBe(false);
    draw(true);
    const counts=()=>['shields','batons'].map(n=>(scene.getObjectByName('FNSH · distant '+n) as T.InstancedMesh).count);
    expect(counts()).toEqual([2,2]);
    const belts=scene.getObjectByName('FNSH · distant batons') as T.InstancedMesh;
    const colors=belts.geometry.getAttribute('color');
    expect(Array.from({length:colors.count},(_,i)=>colors.getX(i)).some(r=>r>.8)).toBe(true);
    Object.assign(patient,{boarding:1.35,boardRise:.12,duck:.4});
    draw(false,true);
    expect(props(rig(0))).toEqual([false,false,false]);
    expect(spray(rig(0)).visible).toBe(false);
    draw(true,true);
    expect(counts()).toEqual([2,2]);
    Object.assign(patient,{boarding:0,boardRise:0,duck:0});
    Object.assign(patient,{visible:false});
    draw();
    expect(borrowed.visible).toBe(true);
    expect(props(borrowed)).toEqual([true,false,true]);
    expect(spray(borrowed).visible).toBe(true);
    Object.assign(patient,{visible:true,knockedOut:0});
    Object.assign(patient.duel!,{fall:0});
    draw(false,true);
    expect(props(rig(0))).toEqual([false,false,false]);
    Object.assign(patient,{equipmentDropped:false});
    draw();
    expect(props(rig(0))).toEqual([true,false,true]);
    expect(spray(rig(0)).visible).toBe(true);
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
    expect(props(rig(0))).toEqual([false,false,false]);
    expect(spray(rig(0)).visible).toBe(false);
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

it('hops on the sound leg, keeps the other knee folded and releases the cloth mark with the rig',async()=>{
  const {agents,draw,rig,dispose}=await actors();
  try {
    draw();
    const patient=agents[0], cloth=(g:T.Group)=>(g.getObjectByName('Batch_Woven_navy_uniform') as T.Mesh).material;
    const clean=cloth(rig(0));
    Object.assign(patient,{limping:true,supportGrip:1,careTime:2,extraction:4});
    for (const side of [-1,1]) {
      const i=side===1 ? 1 : 2, bad=side===1 ? 'R':'L', good=side===1 ? 'L':'R';
      const helper=agents[i];
      Object.assign(agents[3-i],{visible:false,evac:null});
      Object.assign(helper,{visible:true,evac:{patient:0,wing:-side,grip:1}});
      Object.assign(patient,{crew:[i],legHit:{side,height:.48,angle:.08}});
      const frame=(distance:number,calm=false)=>{
        Object.assign(patient.motion!,{limpDistance:distance,stride:1,cycle:distance*1.7});
        draw(false,calm);
        const p=rig(0),h=rig(i);
        const joint=(name:string)=>p.worldToLocal(pos(p,name));
        const foot=joint('foot'+bad),knee=joint('lowerleg01'+bad);
        expect(foot.y).toBeGreaterThan(.29);
        expect(foot.z-knee.z).toBeGreaterThan(.31);
        expect(pos(p,'wrist'+bad).distanceTo(pos(h,'upperarm01'+good))).toBeLessThan(.21);
        expect(pos(h,'wrist'+good).distanceTo(pos(p,'upperarm01'+bad))).toBeLessThan(.30);
        expect(cloth(p)).not.toBe(clean);
        expect(cloth(h)).toBe(clean);
        return joint('foot'+good);
      };
      const loaded=frame(0),push=frame(.12),flight=frame(.28);
      expect(loaded.y).toBeLessThan(.12);
      expect(push.z-loaded.z).toBeCloseTo(.12,3);
      expect(push.y).toBeCloseTo(loaded.y,4);
      expect(flight.y).toBeGreaterThan(loaded.y+.075);
      draw(true);
      expect(rig(0).worldToLocal(pos(rig(0),'foot'+good)).distanceTo(flight)).toBeLessThan(1e-5);
      expect(rig(i).visible).toBe(true);
      expect(frame(.28).distanceTo(flight)).toBeLessThan(1e-5);
      expect(frame(.28,true).y).toBeCloseTo(loaded.y,4);
    }
    Object.assign(patient,{limping:false,legHit:null,crew:[],supportGrip:0});
    Object.assign(patient.motion!,{stride:0});
    draw();
    expect(cloth(rig(0))).toBe(clean);
    for (const foot of ['footR','footL']) expect(rig(0).worldToLocal(pos(rig(0),foot)).y).toBeLessThan(.12);
  } finally { dispose(); }
},30_000);

it('maintains the custody grip on Turi and a marcher through a single sweep, a camera cut and release',async()=>{
  const {agents,draw,rig,turi,people,dispose}=await actors(true);
  try {
    const officer=agents[0], civilian=agents.find(a=>a.faction==='marcher'&&!a.helper)!;
    const escort={role:'escort' as const,peerId:-1,step:0,stride:1,grip:1,strike:0,impact:0,duck:0,rise:0};
    const detainee={...escort,role:'detainee' as const,peerId:0};
    const yaw=.82;
    Object.assign(officer,{x:.63*Math.cos(yaw)+.19*Math.sin(yaw),z:-3+.19*Math.cos(yaw)-.63*Math.sin(yaw),yaw,custodyPose:escort});
    Object.assign(civilian,{x:0,z:-3,yaw});
    turi!.group.rotation.y=yaw;
    for (const player of [true,false]) {
      Object.assign(civilian,{visible:!player,custodyPose:player?null:detainee});
      escort.peerId=player?-1:civilian.id;
      const frame=(phase:number,calm=false)=>{
        escort.strike=detainee.strike=phase;
        escort.step=detainee.step=phase*.65;
        detainee.impact=phase===.56 ? .55 : 0;
        if (player) {
          turi!.group.position.set(0,detainee.rise,-3);
          turi!.animate(0,0,false);
          turi!.arcade({},calm,0,undefined,detainee);
        }
        draw(phase===.56,calm);
        const g=rig(0);
        const peer=player?turi!.rescue.sockets:people.find(a=>a.group.visible)!.rescue.sockets;
        const {upper,lower}=peer.arms[1];
        const sleeve=upper.getWorldPosition(new T.Vector3()).lerp(lower.getWorldPosition(new T.Vector3()),.56);
        const tip=g.getObjectByName('Police · rubber baton')!.localToWorld(new T.Vector3(0,.506,0));
        const local=(p:T.Vector3)=>peer.group.worldToLocal(p);
        expect(g.getObjectByName('FNSH shield')!.position.z).toBeGreaterThan(.23);
        expect(g.getObjectByName('Police · rubber baton')!.visible).toBe(true);
        expect(g.getObjectByName('FNSH · belt baton')!.visible).toBe(false);
        if (escort.grip) {
          expect(pos(g,'finger3-2L').distanceTo(sleeve)).toBeLessThan(.115);
          for (const arm of peer.arms) {
            const wrist=local(arm.hand.getWorldPosition(new T.Vector3()));
            expect(Math.abs(wrist.x)).toBeLessThan(.15);
            expect(wrist.z).toBeGreaterThan(.06);
          }
        }
        return {tip:local(tip),shoulder:local(upper.getWorldPosition(new T.Vector3())),
          wrist:local(peer.arms[1].hand.getWorldPosition(new T.Vector3())),group:peer.group};
      };
      escort.grip=detainee.grip=0;
      expect(frame(0).wrist.z).toBeLessThan(-.10);
      escort.grip=detainee.grip=1;
      const rest=frame(0), wind=frame(.28), strike=frame(.56);
      expect(wind.tip.y).toBeGreaterThan(rest.tip.y+.35);
      expect(strike.tip.x).toBeLessThan(.28);
      expect(strike.tip.distanceTo(strike.shoulder)).toBeLessThan(.29);
      expect(frame(.56).tip.distanceTo(strike.tip)).toBeLessThan(1e-5);
      expect(frame(1).tip.distanceTo(rest.tip)).toBeLessThan(.035);
      expect(frame(.56,true).tip.distanceTo(rest.tip)).toBeLessThan(.035);
      escort.grip=detainee.grip=0;
      detainee.duck=1;
      detainee.rise=.41;
      const door=frame(0);
      expect(door.group.position.y).toBeCloseTo(.41);
      expect(door.shoulder.y).toBeLessThan(rest.shoulder.y-.09);
      detainee.duck=detainee.rise=0;
      escort.grip=detainee.grip=1;
    }
    officer.custodyPose=civilian.custodyPose=null;
    draw();
    expect(rig(0).getObjectByName('FNSH shield')!.position.z).toBeLessThan(0);
    expect(people.find(a=>a.group.visible)!.group.position.y).toBe(0);
  } finally { dispose(); }
},60_000);

const handSpray=(g:T.Group)=>g.getObjectByName('Police · hand spray')!;
const jet=(g:T.Group)=>g.getObjectByName('Police · brown spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;
const jetEnd=(g:T.Group)=>jet(g).localToWorld(jet(g).material.uniforms.travel.value.clone());

it('aims the single wrist can from its nozzle at the player even when the FPS lens fades the body',async()=>{
  const {march,agents,draw,scene,rig,dispose}=await actors();
  const contact=startContact(0,{z:0});
  Object.assign(march,{contact});
  march.session.camera.kind='first';
  Object.assign(agents[0],{x:.18,z:-.8,yaw:1.78});
  const cue=contact.pepper;
  Object.assign(cue,{ownerId:0,range:Math.hypot(.18,.8),age:-.12});
  let released;
  try {
    draw();
    const group=rig(0), can=handSpray(group);
    expect(can.parent?.name).toBe('wristR');
    expect(can.visible).toBe(true);
    expect(spray(group).visible).toBe(false);
    expect(handSpray(rig(1)).visible).toBe(false);
    expect(jet(group)).toBeUndefined();
    const wrist=pos(group,'wristR');
    cue.age=0;
    draw();
    const stream=jet(group);
    expect(stream.visible).toBe(true);
    expect(stream.parent).toBe(can);
    expect(stream.position.toArray()).toEqual([0,.097,-.039]);
    expect(stream.geometry.instanceCount).toBeLessThan(200);
    const nozzle=group.worldToLocal(stream.getWorldPosition(new T.Vector3()));
    const halfWidth=(cue.range+nozzle.z)*Math.tan(44*Math.PI/180)*360/800;
    expect(Math.abs(nozzle.x)).toBeLessThan(.8*halfWidth);
    expect(pos(group,'wristR').distanceTo(wrist)).toBeGreaterThan(.04);
    expect(scene.worldToLocal(jetEnd(group)).distanceTo(new T.Vector3(0,1.59,0))).toBeLessThan(.001);
    released=vi.spyOn(stream.geometry,'dispose');
    cue.age=.15;
    draw();
    const phase=stream.material.uniforms.phase.value;
    expect(phase).toBeGreaterThan(0);
    draw();
    expect(stream.material.uniforms.phase.value).toBe(phase);
    draw(false,true);
    expect(stream.material.uniforms.phase.value).toBe(0);
    expect(stream.material.uniforms.strength.value).toBeGreaterThan(0);
    cue.age=sprayTiming.emit;
    draw();
    expect(stream.visible).toBe(false);
    expect(can.visible).toBe(true);
    cue.age=sprayTiming.emit+sprayTiming.lower;
    draw();
    expect(can.visible).toBe(false);
    expect(spray(group).visible).toBe(true);
    cue.age=.1;
    Object.assign(agents[0].duel!,{action:{...kits.pad,kind:'pad',variant:'jab',age:.21}});
    draw();
    expect(props(group)).toEqual([true,false,true]); // jab draws the baton, never the can
    expect(can.visible).toBe(false);
    expect(stream.visible).toBe(false);
    Object.assign(agents[0].duel!,{action:null});
    Object.assign(agents[0],{equipmentDropped:true});
    draw();
    expect(can.visible || spray(group).visible).toBe(false);
  } finally { dispose(); }
  expect(released).toHaveBeenCalledOnce();
},30_000);

it('shares spray geometry across independent pad and street-patrol clocks without spraying from a car seat',async()=>{
  const {police,march,scene,dispose}=await actors();
  const patrol=createPatrolCast(police);
  scene.add(patrol.group);
  const crew=createFoot(), contact=startContact(0,{z:0});
  const state={...march,contact,tour:{walking:true,traffic:{crew,car:{kind:'van',phase:'pursuit'}}}} as unknown as Parameters<typeof patrol.update>[0];
  const draw=()=>patrol.update(state,0,false);
  try {
    const [a,b]=crew;
    Object.assign(a,{visible:true,exit:1,x:.34,z:-.94});
    Object.assign(b,{visible:true,exit:1,x:2,z:-1});
    Object.assign(contact.pepper,{ownerId:a.id,age:.2,range:Math.hypot(a.x,a.z)});
    const action={...kits.pad,kind:'pad',variant:'mist',age:kits.pad.wind+.05};
    Object.assign(b.duel,{action});
    draw();
    const left=patrol.group.getObjectByName(a.unit) as T.Group;
    const right=patrol.group.getObjectByName(b.unit) as T.Group;
    expect(scene.worldToLocal(jetEnd(left)).distanceTo(new T.Vector3(0,1.59,0))).toBeLessThan(.001);
    expect(jet(left).visible && jet(right).visible).toBe(true);
    expect(jet(left).geometry).toBe(jet(right).geometry);
    expect(jet(left).material).not.toBe(jet(right).material);
    expect(jet(left).material.uniforms.phase.value).not.toBe(jet(right).material.uniforms.phase.value);
    action.age=kits.pad.wind+kits.pad.active+.03;
    draw();
    expect(jet(left).visible).toBe(true);
    expect(jet(right).visible).toBe(false);
    a.exit=.4;
    draw();
    expect(handSpray(left).visible || jet(left).visible).toBe(false);
  } finally { patrol.dispose();dispose(); }
},30_000);


it('uses the real officer rig on the cot and frees its gear and shadow even at maximum Career size',async()=>{
  const {agents,officers,draw,dispose,scene,march,cast,camera}=await actors(false,true);
  try {
    expect(agents.length).toBe(104);
    const p=agents[0], ambulance=march.session.field!.ambulance;
    for (const a of agents) a.visible=a===p;
    ambulance.patient=p.id;
    Object.assign(ambulance.cot,{carrying:true,x:1.1,y:.72,z:-5,yaw:Math.PI/2});
    Object.assign(p,{rescue:'loading',injury:1});
    p.duel!.fall=.82;
    const local=(g:T.Group,name:string)=>scene.worldToLocal(pos(g,name));
    for(const calm of [false,true]) {
      draw(false,calm);
      const rig=officers.find(o=>o.group.visible)!.group;
      const head=local(rig,'head'), wrist=local(rig,'wristL');
      expect(head.x).toBeLessThan(ambulance.cot.x-.4);
      expect(head.y).toBeGreaterThan(ambulance.cot.y);
      expect(head.y).toBeLessThan(ambulance.cot.y+.36);
      expect(local(rig,'footR').x).toBeGreaterThan(ambulance.cot.x+.55);
      expect(Math.abs(wrist.z-ambulance.cot.z)).toBeLessThan(.33);
      expect(props(rig)).toEqual([false,false,false]);
    }
    Object.assign(p,{hidden:true,withdrawn:true,rescue:''});
    ambulance.cot.carrying=false;
    draw();
    expect(officers.some(o=>o.group.visible)).toBe(false);
    expect(cast.shadows.length).toBe(0);
    agents[1].visible=true;
    draw();
    expect(props(officers.find(o=>o.group.visible)!.group)[0]).toBe(true);
    const walker={...districts[0],speed:0,age:0,arrived:true,pose:{...agents[1],shield:1}};
    agents[1].visible=false;
    cast.draw({...march,tour:{district:0}},camera,0,0,false,undefined,[],false,[walker]);
    const shields=scene.getObjectByName('FNSH · distant shields') as T.InstancedMesh;
    expect(shields.count).toBe(1);
    const matrix=new T.Matrix4();
    shields.getMatrixAt(0,matrix);
    expect(matrix.elements[13]).toBeCloseTo(1.115);
  } finally { dispose(); }
},60_000);

it('moves the hands with the struck panel before release and respects reduced motion',async()=>{
  const {agents,draw,rig,dispose}=await actors(false,true);
  try {
    const v=agents[0].duel!;
    Object.assign(v,{guard:1,panelDown:false});
    const sample=(shock:number,calm:boolean)=>{
      Object.assign(v,{shieldShock:shock});
      draw(false,calm);
      const g=rig(0);
      return ['FNSH shield','wristL','wristR'].map(name=>pos(g,name));
    };
    for (const calm of [false,true]) {
      const steady=sample(0,calm), hit=sample(.194,calm);
      for (let i=0;i<steady.length;i++) {
        const shift=steady[i].distanceTo(hit[i]);
        if (calm) expect(shift).toBeLessThan(1e-5);
        else {
          expect(shift).toBeGreaterThan(.001);
          expect(shift).toBeLessThan(.1);
        }
      }
    }
    Object.assign(agents[0],{shieldLost:true});
    Object.assign(v,{guard:0,shieldLost:true,shieldShock:0});
    draw();
    expect(props(rig(0))[0]).toBe(false);
  } finally { dispose(); }
},15000);
