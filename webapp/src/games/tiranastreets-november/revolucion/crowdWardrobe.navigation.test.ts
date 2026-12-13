// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { disposeWeaponResources as releaseModels } from '../weaponModelResources';
import { crowdWardrobe } from './crowdWardrobe';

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
  it('switches shared protection on pooled actors and keeps scarves if the optional GLB is missing',()=>{
    const owned:T.Object3D[]=[];
    const {head,wrist,outfit}=marcher(crowdWardrobe(undefined,owned));
    outfit.assign(3,false);
    const full=head.children[0] as T.Mesh;
    expect(full.name).toBe('Marcher · mask + goggles + helmet');
    const original=full.geometry;
    const dispose=vi.spyOn(original,'dispose');
    outfit.assign(0,false);
    expect(head.children.length).toBe(0);
    outfit.assign(3,true);
    expect(head.children[0].name).toContain('shami e kuqe');
    expect(wrist.children[0].name).toContain('lidhëse');
    outfit.assign(11,false);
    expect(wrist.children.length).toBe(0);
    expect(full.geometry===original).toBe(true);
    outfit.clear();
    releaseModels(owned);
    expect(dispose).toHaveBeenCalledOnce();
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
