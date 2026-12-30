// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { disposeWeaponResources as releaseModels } from '../weaponModelResources';
import { crowdWardrobe } from './crowdWardrobe';
import { frontRowPalette } from './marchPalette.mjs';
import { createGearModels } from './gearModels';
import { loadCrowd } from './cast';
import { loadPolice } from './police';
import { careerCastCapacity, createDynamicCast } from './dynamicCast';
import { sampleStreetPose, streetPose } from './ensemblePose.mjs';
import { seats as quadSeats } from './quadSeats.mjs';
import { pose } from './arcade.mjs';
import { setupPyramidOpening } from '../street-career/city/pyramidOpening.mjs';
import { preset, startSession } from './session.mjs';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

async function athlete() {
  const b = readFileSync(new URL('../../../../public/assets/table-tennis/athlete-female.glb',import.meta.url));
  const loader = new GLTFLoader();
  loader.register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer,'')).scene;
}
function marcher(create:ReturnType<typeof crowdWardrobe>) {
  const group=new T.Group(), frame=new T.Group();
  const head=new T.Bone(), wrist=new T.Bone();
  group.add(frame);
  frame.add(head,wrist);
  return {group,frame,head,wrist, outfit:create(group,frame,new Map([['head',head],['righthand',wrist]]))};
}

function mockLocalModels() {
  vi.stubGlobal('window',{location:{href:'https://example.test/'}});
  vi.stubGlobal('Image',class {async decode(){}});
  const context=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  vi.stubGlobal('fetch',async (href:string)=>{
    const file=new URL(href,window.location.href).pathname;
    const data=readFileSync(new URL('../../../../public'+file,import.meta.url));
    return new Response(data);
  });
  const parse=GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(function(this:GLTFLoader,bytes,path){
    this.register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
  });
}

describe('Marcher wardrobe and aid poses',()=>{
  it('keeps the step across borrowed bodies and blends into the bundled run clip',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal);
    try {
      const a=crowd.createPerson('marcher',1);
      const b=crowd.createPerson('marcher',7);
      const sample=(actor:typeof a,time:number,run:number)=>{
        actor.animate(time,1,0,-1,0,true,0,0,0,.2,run);
        // Compare in the frame before the individual height/width scales.
        return ['FootL','FootR'].map(name=>actor.group.children[0].worldToLocal(
          actor.group.getObjectByName(name)!.getWorldPosition(new T.Vector3())));
      };
      const walk=sample(a,1,0);
      const sprint=sample(a,8,1);
      const borrowed=sample(b,36,1);
      expect(sprint[0].y).toBeLessThan(.04);
      expect(sprint[1].y-walk[1].y).toBeGreaterThan(.2);
      for (const i of [0,1]) expect(sprint[i].distanceTo(borrowed[i])).toBeLessThan(1e-5);
      const resumed=sample(a,91,0);
      for (const i of [0,1]) expect(walk[i].distanceTo(resumed[i])).toBeLessThan(1e-5);
    } finally {
      crowd.dispose();
    }
  });

  it('keeps dark fabrics and jointed raincoats on protesters across rig swaps and resets',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal);
    const actors=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',8+i,true));
    const skin=(actor:typeof actors[number])=>actor.group.getObjectByName('Marcher') as T.SkinnedMesh;
    const coat=(actor:typeof actors[number])=>actor.group.getObjectByName('Marcher · raincoat') as T.SkinnedMesh;
    function rgb(actor:typeof actors[number],slot:number) {
      const texture=(skin(actor).material as T.MeshPhongMaterial).map as T.DataTexture;
      const offset=4*(16*8+slot);
      return [...texture.image.data!.slice(offset,offset+3)];
    }
    const passer=crowd.createPerson('marcher',8);
    expect(coat(passer)).toBeUndefined();
    expect(rgb(passer,1)).toEqual([255,236,209]);
    expect(rgb(passer,0)).toEqual(rgb(actors[0],0));
    expect(actors[0].helperPalette===skin(crowd.createPerson('marcher',1)).material).toBe(true);
    expect(rgb(crowd.createPerson('reporter',8,true),1)).toEqual([23,104,159]);
    for(const actor of actors) {
      for(const slot of [1,2,4,5,7]) expect(Math.max(...rgb(actor,slot))).toBeLessThan(110);
    }
    expect(actors.filter(coat).length).toBe(2);
    const navy=coat(actors[0]), green=coat(actors[3]);
    expect(navy.geometry===green.geometry).toBe(true);
    expect(navy.material===green.material).toBe(false);
    expect(navy.skeleton===skin(actors[0]).skeleton).toBe(true);
    const release=vi.spyOn(navy.geometry,'dispose');
    const finish=vi.spyOn(navy.material as T.Material,'dispose');
    const {position,skinWeight:w}=navy.geometry.attributes;
    const hem=new Map<number,number>();
    for(let i=0;i<position.count;i++){
      if(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)>.0001) throw Error('Loose raincoat vertex');
      if(position.getY(i)<.75 && Math.abs(position.getX(i))>.13) hem.set(Math.sign(position.getX(i)),i);
    }
    expect(hem.size).toBe(2);
    function stride(phase:number) {
      actors[0].animate(1,1,0,-1,0,true,0,0,0,phase,1);
      actors[0].group.updateMatrixWorld(true);
      const depth=(side:number)=>navy.getVertexPosition(hem.get(side)!,new T.Vector3()).z;
      return depth(-1)-depth(1);
    }
    const strideDepth=Array.from({length:8},(_,i)=>stride(i/8));
    expect(Math.max(...strideDepth)).toBeGreaterThan(.12);
    expect(Math.min(...strideDepth)).toBeLessThan(-.12);
    const outfit=actors[2].outfit!;
    outfit.assign(0,false);
    const borrowed=coat(actors[2]);
    expect(borrowed.material===navy.material).toBe(true);
    expect(borrowed.skeleton===skin(actors[2]).skeleton).toBe(true);
    outfit.assign(4,false);
    expect(coat(actors[2])===borrowed && borrowed.material===green.material).toBe(true);
    outfit.assign(0,false,1);
    expect(borrowed.parent).toBeNull();
    expect(actors[2].group.getObjectByName('Marcher · black zip jacket')).toBeDefined();
    outfit.assign(0,true);
    expect(coat(actors[2])).toBeUndefined();
    expect(outfit.volunteer).toBeDefined();
    actors[0].outfit!.assign(4,false);
    actors[0].outfit!.clear(true);
    expect(coat(actors[0])===navy).toBe(true);
    expect(navy.material===green.material).toBe(false);
    for(const actor of actors)actor.outfit!.clear();
    crowd.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenCalledOnce();
  },20_000);

  it('retains both scarves if the optional GLB is missing',()=>{
    const owned:T.Object3D[]=[];
    const {head,wrist,outfit}=marcher(crowdWardrobe(undefined,owned));
    outfit.assign(3,true);
    expect(head.children[0].name).toContain('shami e kuqe');
    expect(wrist.children[0].name).toContain('lidhëse');
    outfit.assign(0,false);
    expect(wrist.children.length).toBe(0);
    expect(head.children.length).toBe(0);
    releaseModels(owned);
  });

  it('fits the actual player gear on both hair variants, sharing graphics but not poses or ownership',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal);
    const source=createGearModels(true);
    crowd.shareHeadgear(source);
    const lens=source.goggles.getObjectByName('Skyline mirror') as T.Mesh;
    const cleanLens=vi.spyOn(lens.material as T.Material,'dispose');
    const cleanShell=vi.spyOn((source.helmet.children[0] as T.Mesh).geometry,'dispose');
    source.goggles.visible=false;
    source.goggles.position.set(10,1,0);
    for (const seed of [1,2]) {
      const {group,outfit,animate}=crowd.createPerson('marcher',seed,true);
      const body=group.getObjectByName('Marcher') as T.SkinnedMesh;
      const original=body.geometry;
      outfit!.assign(3,false,3);
      const fitted=body.geometry;
      expect(fitted!==original).toBe(true);
      expect(fitted.getAttribute('position').count).toBe(original.getAttribute('position').count);
      expect(fitted.getAttribute('skinWeight').count).toBe(original.getAttribute('skinWeight').count);
      const mounted=group.getObjectByName('Marcher · headgear')!;
      expect(mounted.parent?.name).toBe('Head');
      for(const part of [source.mask,source.goggles,source.helmet]) {
        const piece=mounted.getObjectByName(part.name)!;
        expect(piece.visible && piece!==part).toBe(true);
        expect((piece.children[0] as T.Mesh).geometry===(part.children[0] as T.Mesh).geometry).toBe(true);
      }
      animate(1,.75,0,-1,0,true);
      const mirror=mounted.getObjectByName(lens.name) as T.Mesh;
      expect(mirror.material===lens.material).toBe(false);
      expect((mirror.material as T.MeshPhongMaterial).map).not.toBe((lens.material as T.MeshPhongMaterial).map);
      expect(mirror.getWorldPosition(new T.Vector3()).distanceTo(mounted.parent!.getWorldPosition(new T.Vector3()))).toBeLessThan(.22);
      // Every former gear selection gets both mask and goggles; only
      // a black-jacketed wearer keeps the hard hat.
      for (let id=0;id<16;id++) {
        outfit!.assign(id,false);
        expect(mounted.parent?.name).toBe('Head');
        expect(mounted.getObjectByName(source.helmet.name)?.visible).toBe(false);
        expect((mounted.getObjectByName(lens.name) as T.Mesh).material).toBe(lens.material);
        expect(mounted.getObjectByName(source.mask.name)?.visible).toBe(true);
        expect(mounted.getObjectByName(source.goggles.name)?.visible).toBe(true);
        expect(body.geometry===original).toBe(true);
        outfit!.assign(id,false,id);
        expect(mounted.getObjectByName(source.helmet.name)?.visible).toBe(true);
        expect(body.geometry===fitted).toBe(true);
      }
      outfit!.clear();
      expect(mounted.parent).toBeNull();
      outfit!.clear(true);
      expect(mounted.parent?.name).toBe('Head');
      expect(mounted.getObjectByName(source.helmet.name)?.visible).toBe(false);
    }
    expect(source.goggles.position.x).toBe(10);
    expect(source.goggles.visible).toBe(false);
    crowd.dispose();
    expect(cleanLens).not.toHaveBeenCalled();
    expect(cleanShell).not.toHaveBeenCalled();
    releaseModels(Object.values(source));
    expect(cleanLens).toHaveBeenCalledOnce();
    expect(cleanShell).toHaveBeenCalledOnce();
  });

  it('fits the dark front row on recycled rigs and leaves player gear, helpers and palette ownership intact',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal);
    const source=createGearModels(true);
    crowd.shareHeadgear(source);
    const dark=frontRowPalette();
    const darkDispose=vi.spyOn(dark,'dispose');
    const player=source.helmet.children[0] as T.Mesh;
    const lens=source.goggles.getObjectByName('Skyline mirror') as T.Mesh;
    const playerMap=vi.spyOn((lens.material as T.MeshPhongMaterial).map!,'dispose');
    const originalFinish=player.material;
    const helmetGeometry=vi.spyOn(player.geometry,'dispose');
    source.helmet.visible=false;
    const actor=crowd.createPerson('marcher',1);
    const body=actor.group.getObjectByName('Marcher') as T.SkinnedMesh;
    const original=body.geometry, ordinary=body.material;
    const outfit=actor.outfit!;
    body.material=dark;
    outfit.assign(12,false,0);
    const fitted=body.geometry;
    const jacket=actor.group.getObjectByName('Marcher · black zip jacket') as T.SkinnedMesh;
    expect(jacket.skeleton===body.skeleton).toBe(true);
    const jacketRelease=vi.spyOn(jacket.geometry,'dispose');
    const cloth=jacket.geometry.attributes;
    const used=new Set<number>();
    for(let i=0;i<cloth.position.count;i++){
      const {skinWeight}=cloth;
      const weights=new T.Vector4(skinWeight.getX(i),skinWeight.getY(i),skinWeight.getZ(i),skinWeight.getW(i));
      if(Math.abs(weights.manhattanLength()-1)>.0001)throw Error('Open garment seam');
      if(weights.x>.5)used.add(cloth.skinIndex.getX(i));
      if(weights.y>.5)used.add(cloth.skinIndex.getY(i));
      if(weights.z>.5)used.add(cloth.skinIndex.getZ(i));
    }
    expect([...used].map(i=>jacket.skeleton.bones[i].name)).toEqual(
      expect.arrayContaining(['Abdomen','Torso','Chest','UpperLegL','UpperLegR']));
    const release=vi.spyOn(fitted,'dispose');
    expect(fitted!==original).toBe(true);
    expect(fitted.index!.count).toBeLessThan(original.index!.count);
    expect(fitted.getAttribute('skinWeight').count).toBe(original.getAttribute('skinWeight').count);
    const helmet=actor.group.getObjectByName(source.helmet.name)!;
    expect(actor.group.getObjectByName(source.motorbike.name)).toBeUndefined();
    expect(actor.group.getObjectByName(source.mask.name)?.visible).toBe(true);
    expect(actor.group.getObjectByName(source.goggles.name)?.visible).toBe(true);
    expect(helmet.visible).toBe(true);
    expect(helmet.parent?.parent?.name).toBe('Head');
    expect(actor.group.getObjectByName('Marcher · hoodie collar')?.parent?.name).toBe('Chest');
    const shell=helmet.getObjectByName(player.name) as T.Mesh;
    expect(shell.geometry===player.geometry).toBe(true);
    expect(shell.material===originalFinish).toBe(false);
    expect(source.helmet.visible).toBe(false);
    expect(player.material===originalFinish).toBe(true);

    outfit.assign(12,false,4,'light');
    const light=actor.group.getObjectByName('Marcher · light band')!;
    expect(light.parent).toBeTruthy();
    outfit.assign(12,false,17,'voice');
    expect(light.parent).toBeNull();
    expect(helmet.parent?.parent?.name).toBe('Head');
    expect(body.geometry===fitted).toBe(true);
    const hood=actor.group.getObjectByName('Marcher · raised hood')!;
    expect(hood.parent?.name).toBe('Head');
    const goggles=actor.group.getObjectByName('Skyline mirror') as T.Mesh;
    expect(goggles.parent!.scale.y).toBeGreaterThan(1.3);
    expect(goggles.material===(source.goggles.getObjectByName(goggles.name) as T.Mesh).material).toBe(false);
    actor.animate(2,.81,0,-1,0,true);
    expect(goggles.getWorldPosition(new T.Vector3()).distanceTo(hood.getWorldPosition(new T.Vector3()))).toBeLessThan(.25);

    body.material=ordinary;
    outfit.assign(12,true,0);
    expect(hood.parent).toBeNull();
    expect(helmet.parent?.parent).toBeNull();
    expect(outfit.volunteer).toBeDefined();
    expect(jacket.parent).toBeNull();
    expect(body.geometry===original).toBe(true);
    outfit.assign(0,false,null);
    expect(outfit.volunteer).toBeUndefined();
    expect(actor.group.getObjectByName('Marcher · hoodie collar')).toBeUndefined();
    crowd.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(jacketRelease).toHaveBeenCalledOnce();
    expect(darkDispose).not.toHaveBeenCalled();
    expect(playerMap).not.toHaveBeenCalled();
    expect(helmetGeometry).not.toHaveBeenCalled();
    releaseModels(Object.values(source));
    expect(playerMap).toHaveBeenCalledOnce();
    expect(helmetGeometry).toHaveBeenCalledOnce();
    dark.map!.dispose();
    dark.dispose();
  });

  it('keeps the ten Pyramid hoods distinct through the eight-rig handoff and restores ordinary hats',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal), police=await loadPolice();
    const gear=createGearModels(true);
    crowd.shareHeadgear(gear);
    const people=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',i+5,true));
    const scene=new T.Group(), camera=new T.PerspectiveCamera();
    const officers=[police.officer(0)];
    scene.add(...people.map(p=>p.group),officers[0].group);
    const cast=createDynamicCast(scene,people,officers);
    const session=startSession({...preset('free'),count:100,career:true,district:1,pyramidStart:true});
    setupPyramidOpening({session,tour:{district:1},trucks:[]});
    const march={session,elapsed:.35,player:{x:0,z:0,vx:0,vz:0}};
    const actors=session.crowd.agents;
    const line=actors.filter(a=>a.pyramidHood);
    const wardrobe=new Map<number,string>(), fabrics=new Set<T.Material>();
    const scales=new Map<number,T.Vector3>();
    const baked=people.find(p=>p.seed%6===3)!.group.children[0].scale.clone();
    const released=vi.fn();
    const draw=(height=1.6)=>{
      camera.position.set(0,height,2);
      cast.draw(march,camera,1/60,0,false);
    };
    const atlas=()=>scene.children.filter((m):m is T.InstancedMesh<T.BufferGeometry,T.MeshPhongMaterial>=>
      m instanceof T.InstancedMesh && m.visible && !!m.morphTexture);
    const sample=()=>{
      for(const {group} of people) {
        if(!group.visible)continue;
        const id=group.position.x+4.5;
        const hood=group.getObjectByName('Marcher · raised hood') as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>;
        const coat=group.getObjectByName('Marcher · black zip jacket') as T.SkinnedMesh<T.BufferGeometry,T.MeshLambertMaterial>;
        expect(group.getObjectByName(gear.goggles.name)?.visible).toBe(true);
        expect(group.getObjectByName(gear.helmet.name)?.visible).toBe(false);
        fabrics.add(hood.material);fabrics.add(coat.material);
        const key=hood.material.color.getHexString()+coat.material.color.getHexString();
        if(wardrobe.has(id))expect(key).toBe(wardrobe.get(id));
        wardrobe.set(id,key);
        scales.set(id,group.children[0].scale.clone());
      }
    };
    try{
      expect(careerCastCapacity).toBe(100+4*quadSeats.length);
      expect(actors).toHaveLength(careerCastCapacity);
      expect(line).toHaveLength(10);
      for(const a of actors)Object.assign(a,{visible:line.includes(a),
        x:(a.frontRow??0)-4.5,z:-4});
      draw();sample();
      expect(wardrobe.size).toBe(8);
      expect(atlas().map(m=>m.count)).toEqual([2]);
      draw(23);
      const far=atlas();
      expect(far.map(m=>m.count)).toEqual([10]);
      const matrix=new T.Matrix4();
      for(let i=0;i<far[0].count;i++){
        far[0].getMatrixAt(i,matrix);
        const expected=scales.get(matrix.elements[12]+4.5);
        if(expected){
          const actual=new T.Vector3().setFromMatrixScale(matrix).multiply(baked);
          expect(actual.distanceTo(expected)).toBeLessThan(1e-5);
        }
      }
      const pixels=(far[0].material.map as T.DataTexture).image.data!;
      expect([2,5,6,7].map(i=>pixels[i*4+3])).toEqual([255,255,0,255]); // lens, dome, brim, neck
      for(const a of line)Object.assign(a,{visible:!wardrobe.has(a.frontRow!)});
      draw();sample();
      expect(new Set(wardrobe.values()).size).toBe(10);
      expect(fabrics.size).toBe(4);
      for(const material of fabrics)material.addEventListener('dispose',released);
      for(const a of line)Object.assign(a,{visible:true});
      draw();sample();
      for(const a of line)Object.assign(a,{pyramidHood:false});
      draw();
      for(const {group} of people)expect(group.getObjectByName(gear.helmet.name)?.visible).toBe(true);
      draw(23);
      expect((atlas()[0].material.map as T.DataTexture).image.data![6*4+3]).toBe(255);
    }finally{
      cast.dispose();
      police.dispose();
      crowd.dispose();
      releaseModels(Object.values(gear));
    }
    expect(released).toHaveBeenCalledTimes(4);
  },20_000);

  it('turns a running Pyramid marcher’s head without changing stride or competing with contact',()=>{
    const session=startSession({...preset('free'),count:60,career:true,district:1});
    const agents=session.crowd.agents;
    const a=agents.find(a=>a.frontRow===0)!;
    Object.assign(a,{pyramidRunning:true,state:'disperse',phase:0,answerAt:-1});
    Object.assign(a.gait!,{stride:1,run:1,cycle:.56});
    const sample=(age:number,calm=false)=>{
      const cue=streetPose();
      sampleStreetPose(cue,a,agents,undefined,age,1/60,calm);
      return Math.abs(cue.glance);
    };
    expect(sample(.35)).toBeGreaterThan(.9);
    expect(sample(.35,true)).toBe(0);
    expect(sample(1)).toBe(0);
    expect(a.gait!.cycle).toBe(.56);
    a.duel=pose(a.yaw);
    a.duel.reaction=.3;
    expect(sample(.35)).toBe(0);
  });

  it('keeps hats on the front and face protection off volunteers across near and distant cuts',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal), police=await loadPolice();
    const gear=createGearModels(true);
    crowd.shareHeadgear(gear);
    const people=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',i,true));
    const scene=new T.Group(), camera=new T.PerspectiveCamera();
    const officers=[police.officer(0)];
    scene.add(...people.map(p=>p.group),officers[0].group);
    const cast=createDynamicCast(scene,people,officers);
    const session=startSession({...preset('free'),count:100});
    const march={session,elapsed:1,player:{x:0,z:0,vx:0,vz:0}};
    const actors=session.crowd.agents;
    const trio=[actors.find(a=>a.frontRow===0)!,actors.find(a=>a.side>0 && !a.helper && a.frontRow==null)!,
      actors.find(a=>a.helper)!];
    for (const a of actors) Object.assign(a,{visible:trio.includes(a),x:trio.indexOf(a)-1,z:-3});
    const draw=(far:boolean)=>{
      camera.position.set(0,far?22:1.6,2);
      cast.draw(march,camera,0,0,false);
    };
    const find=(i:number)=>people.find(({group:g})=>g.visible && g.position.x===i-1)!.group;
    const maps=new Map<T.Texture,ReturnType<typeof vi.spyOn>>();
    try {
      draw(false);
      expect(find(0).getObjectByName(gear.helmet.name)?.visible).toBe(true);
      expect(find(1).getObjectByName(gear.helmet.name)?.visible).toBe(false);
      expect(find(2).getObjectByName('Marcher · headgear')).toBeUndefined();
      draw(true);
      const batches=scene.children.filter((mesh):mesh is T.InstancedMesh<T.BufferGeometry,T.MeshPhongMaterial>=>
        mesh instanceof T.InstancedMesh && mesh.visible && !!mesh.morphTexture);
      expect(batches).toHaveLength(3);
      expect(new Set(batches.map(mesh=>mesh.geometry)).size).toBe(1);
      const {attributes,morphAttributes}=batches[0].geometry;
      const uv=attributes.uv;
      const lens=Array.from({length:uv.count},(_,i)=>i).find(i=>uv.getY(i)<.5 && Math.floor(uv.getX(i)*8)===2)!;
      const poses=morphAttributes.position!;
      expect(poses).toHaveLength(8);
      expect(poses.every(p=>p.getY(lens)>1.3)).toBe(true);
      expect(Math.abs(poses[0].getY(lens)-poses[1].getY(lens))).toBeGreaterThan(.002);
      for (const mesh of batches) {
        const matrix=new T.Matrix4();
        mesh.getMatrixAt(0,matrix);
        const role=matrix.elements[12]+1;
        const map=mesh.material.map as T.DataTexture;
        maps.set(map,vi.spyOn(map,'dispose'));
        expect(mesh.material.alphaTest).toBeGreaterThan(0);
        // The first row contains the mask, lenses and hat. The same
        // geometry has an opaque hard hat only on the featured batch.
        const opaque=(slot:number)=>map.image.data![slot*4+3]===255;
        expect(opaque(0)).toBe(role!==2);
        expect(opaque(2)).toBe(role!==2);
        expect(opaque(5)).toBe(role===0);
      }
      draw(false);
      expect(find(0).getObjectByName(gear.mask.name)?.visible).toBe(true);
      expect(find(1).getObjectByName(gear.goggles.name)?.visible).toBe(true);
      expect(find(2).getObjectByName('Marcher · headgear')).toBeUndefined();
    } finally {
      cast.dispose();
      police.dispose();
      crowd.dispose();
      releaseModels(Object.values(gear));
    }
    for (const release of maps.values()) expect(release).toHaveBeenCalledOnce();
  },20_000);

  it('keeps a cloth opening behind the lens and both gloves welded through motion',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal);
    const gear=createGearModels(true);
    crowd.shareHeadgear(gear);
    const fabric=frontRowPalette();
    const releases=new Set<ReturnType<typeof vi.spyOn>>();
    for(const seed of [1,2]) {
      const actor=crowd.createPerson('marcher',seed);
      const skin=actor.group.getObjectByName('Marcher') as T.SkinnedMesh;
      const ordinary=skin.material, source=skin.geometry;
      const {uv,position}=source.attributes;
      const originalUV=uv.array.slice();
      skin.material=fabric;
      actor.outfit!.assign(seed,false,seed);
      const gloved=skin.geometry;
      releases.add(vi.spyOn(gloved,'dispose'));
      const hood=actor.group.getObjectByName('Marcher · raised hood') as T.Mesh;
      const local=hood.clone();
      local.updateMatrixWorld(true);
      // The lower mask and brow overlap the goggles without covering the
      // lens opening. The back wall of the hood is behind the eye plane.
      const front=(x:number,y:number)=>new T.Raycaster(new T.Vector3(x,y,.3),new T.Vector3(0,0,-1))
        .intersectObject(local)[0]?.point.z ?? -1;
      expect(front(0,.058)).toBeGreaterThan(.135);
      for(const side of [-1,1]){
        expect(front(.052*side,.021)).toBeGreaterThan(.101);
        expect(front(.035*side,.158)).toBeGreaterThan(.115);
        expect(front(.035*side,.111)).toBeLessThan(.05);
      }
      const seams=new Map<string,Map<number,number>>();
      // The indexed city civilian reuses 462 positions per hand. Check
      // every finger segment instead of counting duplicated vertices.
      const joints=new Set<string>();
      for(let i=0;i<position.count;i++){
        const slot=Math.floor(uv.getX(i)*8);
        const x=position.getX(i);
        if(Math.abs(x)<.53) continue;
        if(slot===0){
          joints.add(skin.skeleton.bones[source.attributes.skinIndex.getX(i)].name);
          if(Math.floor(gloved.attributes.uv.getX(i)*8)!==4)throw Error('Uncovered hand');
        }
        if(Math.abs(x)>.59) continue;
        const key=[x,position.getY(i),position.getZ(i)].join(',');
        if(!seams.has(key))seams.set(key,new Map());
        seams.get(key)!.set(slot,i);
      }
      for(const side of ['L','R'])for(const digit of ['Thumb','Index','Middle','Ring','Pinky']){
        for(let joint=1;joint<=(digit==='Thumb'?3:4);joint++)expect(joints.has(digit+joint+side)).toBe(true);
      }
      const joins=[...seams.values()].filter(r=>r.has(5)&&(r.has(0)||r.has(1)));
      expect(joins.length).toBeGreaterThan(20);
      for(const [time,stride] of [[0,0],[.37,1],[.96,.75]]){
        actor.animate(time,stride,0,-1,0,true);
        actor.group.updateMatrixWorld(true);
        for(const pair of joins) {
          const a=skin.getVertexPosition(pair.get(5)!,new T.Vector3());
          const b=skin.getVertexPosition((pair.get(0)??pair.get(1))!,new T.Vector3());
          expect(a.distanceTo(b)).toBeLessThan(.0001);
        }
      }
      actor.outfit!.clear();
      skin.material=ordinary;
      expect(skin.geometry===source).toBe(true);
      expect(hood.parent).toBeNull();
      expect(uv.array.every((n,i)=>n===originalUV[i])).toBe(true);
    }
    crowd.dispose();
    for(const release of releases)expect(release).toHaveBeenCalledOnce();
    releaseModels(Object.values(gear));
    fabric.map!.dispose();
    fabric.dispose();
  });

  it('uses ordinary volunteer appearance on the first helper and retains the shared pose and pool',async()=>{
    const owned:T.Object3D[]=[];
    const make=crowdWardrobe(await athlete(),owned);
    const a=marcher(make), b=marcher(make);
    a.outfit.assign(9,true,null,'');
    b.outfit.assign(11,true);
    const {model,pose}=a.outfit.volunteer!;
    const other=b.outfit.volunteer!.model;
    for (const volunteer of [model,other]) {
      expect(volunteer.getObjectByName('Shamikuqet · kaçurrela')).toBeUndefined();
      expect(volunteer.getObjectByName('Hair_Buns')!.visible).toBe(true);
      expect(volunteer.getObjectByName('Shamikuqet · shami e kuqe')?.parent?.name).toBe('Head');
      expect(volunteer.getObjectByName('Shamikuqet · lidhëse dore')?.parent?.name).toBe('hand_r');
      expect(volunteer.scale.toArray()).toEqual([.962,.962,.962]);
    }
    const finger=model.getObjectByName('index_02_r')!, hand=model.getObjectByName('hand_r')!;
    const height=()=>hand.getWorldPosition(new T.Vector3()).y;
    const rest=finger.quaternion.clone();
    pose({aiding:1},1,0,0,0,false,true);
    const raised=height();
    expect(rest.angleTo(finger.quaternion)).toBeGreaterThan(.6);
    pose({aiding:1},1,0,0,0,false,false,true);
    expect(height()).toBeLessThan(raised-.45);
    expect(rest.angleTo(finger.quaternion)).toBeLessThan(.001);
    a.outfit.clear();
    a.outfit.assign(12,true);
    expect(a.outfit.volunteer!.model===model).toBe(true);
    expect(model.getObjectByName('Shamikuqet · kaçurrela')).toBeUndefined();
    expect(model.getObjectByName('Hair_Buns')!.visible).toBe(true);
    expect(model.scale.toArray()).toEqual([1,1,1]);
    const scarf=model.getObjectByName('Shamikuqet · shami e kuqe') as T.Mesh;
    const dispose=vi.spyOn(scarf.geometry,'dispose');
    releaseModels(owned);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('follows the patient while rinsing, stops on interruption, and places only the loaded marcher on the cot',async()=>{
    mockLocalModels();
    const crowd=await loadCrowd(new AbortController().signal), police=await loadPolice();
    const gear=createGearModels(true);
    crowd.shareHeadgear(gear);
    const people=Array.from({length:8},(_,i)=>crowd.createPerson('marcher',i,true));
    const scene=new T.Group(), camera=new T.PerspectiveCamera();
    const officers=[police.officer(0)];
    scene.add(...people.map(p=>p.group),officers[0].group);
    const cast=createDynamicCast(scene,people,officers);
    const session=startSession({...preset('free'),count:100});
    const march={session,elapsed:1,player:{x:0,z:0,vx:0,vz:0}};
    const field=session.field!, actors=session.crowd.agents;
    const h=actors[field.helpers[0]], p=actors.find(a=>a.side>0 && !a.helper && a.frontRow==null)!;
    for (const a of actors) Object.assign(a,{visible:a===p || a===h,x:0,z:-3});
    Object.assign(h,{patient:p.id,aiding:1,yaw:Math.PI});
    Object.assign(p,{z:-2,assigned:h.id,receiving:true,eyeSting:2,help:.12});
    camera.position.set(1.5,1.6,-2.5);
    const draw=(calm=false)=>cast.draw(march,camera,1/60,0,calm);
    const instance=(name:string)=>scene.getObjectByName(name) as T.InstancedMesh;
    let destroy;
    try {
      draw();
      const wash=instance('Shamikuqet · shpëlarje'), bottle=instance('Shamikuqet · serum fiziologjik');
      destroy=vi.spyOn(wash.geometry,'dispose');
      expect(bottle.count).toBe(1);
      expect(wash.visible).toBe(false);
      const body=people.find(a=>a.group.visible && a.group.position.z===-2)!.group;
      const eye=body.getObjectByName('Head')!;
      const matrix=new T.Matrix4();
      function nearest() {
        const point=eye.localToWorld(new T.Vector3(0,.111,.117));
        let distance=Infinity;
        for (let i=0;i<wash.count;i++) {
          wash.getMatrixAt(i,matrix);
          distance=Math.min(distance,new T.Vector3().setFromMatrixPosition(matrix).distanceTo(point));
        }
        return distance;
      }
      p.help=.6;
      draw();
      expect(wash.count).toBeGreaterThan(20);
      expect(nearest()).toBeLessThan(.075);
      const lens=body.getObjectByName('Tirana 27 · ice goggles')!;
      expect(lens.position.y).toBeGreaterThan(.18);
      p.x=.26;
      draw(true);
      expect(nearest()).toBeLessThan(.075);
      const fixed=wash.instanceMatrix.array.slice();
      // Hold the breathing clip still and advance the spray clock alone.
      p.help+=.2;
      draw(true);
      expect([...wash.instanceMatrix.array]).toEqual([...fixed]);
      p.assigned=-1;
      p.help=0;
      draw();
      expect(bottle.count+wash.count).toBe(0);
      expect(lens.position.y).toBeLessThan(.12);
      Object.assign(p,{rescue:'loading',injury:1,eyeSting:0,receiving:false});
      h.aiding=0;
      field.ambulance.patient=p.id;
      const cot=field.ambulance.cot;
      Object.assign(cot,{carrying:true,x:1.1,y:.72,z:-5,yaw:Math.PI/2});
      draw();
      const head=eye.getWorldPosition(new T.Vector3());
      expect(head.x).toBeLessThan(cot.x-.4);
      expect(head.y).toBeGreaterThan(cot.y);
      expect(head.y).toBeLessThan(cot.y+.34);
      expect(body.getObjectByName('FootL')!.getWorldPosition(head).x).toBeGreaterThan(cot.x+.55);
      p.rescue='';
      cot.carrying=false;
      draw();
      expect(eye.getWorldPosition(head).y).toBeGreaterThan(1.2);
    } finally {
      cast.dispose();
      police.dispose();
      crowd.dispose();
      releaseModels(Object.values(gear));
    }
    expect(destroy).toHaveBeenCalledOnce();
  },20_000);

  it('animates independent GLB helpers, fits both scarves, keeps hair aligned and reuses released rigs',async()=>{
    const owned:T.Object3D[]=[];
    const make=crowdWardrobe(await athlete(),owned);
    const a=marcher(make), b=marcher(make);
    a.outfit.assign(6,true);
    b.outfit.assign(8,true);
    const {model,pose}=a.outfit.volunteer!;
    const pos=(name:string)=>model.getObjectByName(name)!.getWorldPosition(new T.Vector3());
    expect(a.frame.visible).toBe(false);
    expect(model.getObjectByName('Shamikuqet · jelek')).toBeDefined();
    expect(model.getObjectByName('Shamikuqet · shami e kuqe')?.parent?.name).toBe('Head');
    expect(model.getObjectByName('Shamikuqet · lidhëse dore')?.parent?.name).toBe('hand_r');
    expect(model.getObjectByName('Head')===b.outfit.volunteer!.model.getObjectByName('Head')).toBe(false);
    pose({},1,0,0,0,false);
    const idleHand=pos('hand_r'), idleHead=pos('Head');
    pose({aiding:1},1.2,0,0,0,false);
    const reach=pos('hand_r');
    expect(reach.z).toBeLessThan(idleHand.z-.29);
    expect(pos('Head').y).toBeLessThan(idleHead.y-.1);
    expect(pos('Head').distanceTo(pos('Head_1'))).toBeLessThan(.002);
    pose({aiding:1},1.2,0,0,0,false);
    expect(reach.distanceTo(pos('hand_r'))).toBeLessThan(.001);
    pose({eyeSting:2},2,0,0,0,true);
    expect(pos('hand_r').y).toBeGreaterThan(idleHand.y+.36);
    pose({injury:1},3,0,0,.85,false);
    expect(pos('pelvis').y).toBeLessThan(.55);
    expect(pos('foot_l').y).toBeGreaterThan(.04);
    a.outfit.clear();
    expect(a.frame.visible).toBe(true);
    expect(model.parent).toBeNull();
    a.outfit.assign(6,true);
    expect(a.outfit.volunteer!.model===model).toBe(true);
    releaseModels(owned);
  });
});
