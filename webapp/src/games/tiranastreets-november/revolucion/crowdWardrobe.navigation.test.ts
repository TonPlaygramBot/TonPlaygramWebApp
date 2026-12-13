// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { disposeWeaponResources as releaseModels } from '../weaponModelResources';
import { crowdWardrobe } from './crowdWardrobe';
import { createGearModels } from './gearModels';
import { loadCrowd } from './cast';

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

describe('Marcher wardrobe and aid poses',()=>{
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
    const crowd=await loadCrowd(new AbortController().signal);
    const source=createGearModels(true);
    crowd.shareHeadgear(source);
    const lens=source.goggles.getObjectByName('Skyline mirror') as T.Mesh;
    const cleanLens=vi.spyOn(lens.material as T.Material,'dispose');
    const cleanShell=vi.spyOn((source.helmet.children[0] as T.Mesh).geometry,'dispose');
    const cleanHair=[];
    source.goggles.visible=false;
    source.goggles.position.set(10,1,0);
    for (const seed of [1,2]) {
      const {group,outfit,animate}=crowd.createPerson('marcher',seed);
      const body=group.getObjectByName('Marcher') as T.SkinnedMesh;
      const original=body.geometry;
      outfit!.assign(3,false);
      const fitted=body.geometry;
      cleanHair.push(vi.spyOn(fitted,'dispose'));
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
      expect(mirror.material===lens.material).toBe(true);
      expect(mirror.getWorldPosition(new T.Vector3()).distanceTo(mounted.parent!.getWorldPosition(new T.Vector3()))).toBeLessThan(.22);
      outfit!.assign(1,false);
      expect(mounted.getObjectByName(source.helmet.name)?.visible).toBe(false);
      expect(body.geometry===original).toBe(true);
      outfit!.assign(0,false);
      expect(mounted.parent).toBeNull();
      outfit!.assign(11,false);
      expect(body.geometry===fitted).toBe(true);
    }
    expect(source.goggles.position.x).toBe(10);
    expect(source.goggles.visible).toBe(false);
    crowd.dispose();
    for (const dispose of cleanHair) expect(dispose).toHaveBeenCalledOnce();
    expect(cleanLens).not.toHaveBeenCalled();
    expect(cleanShell).not.toHaveBeenCalled();
    releaseModels(Object.values(source));
    expect(cleanLens).toHaveBeenCalledOnce();
    expect(cleanShell).toHaveBeenCalledOnce();
  });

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
