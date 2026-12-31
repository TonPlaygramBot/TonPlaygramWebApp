// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyForceLOD,createForceLOD} from './forceLOD';
import {alignOfficerEyes,careerOfficerIdentity,officerBuild} from './careerOfficerIdentity';
import {disposeWeaponResources} from './weaponModelResources';

it('varies full uniform dimensions by ID without drift across detail changes',()=>{
  const near=new T.Group(),far=new T.Vector3();
  const actor=careerOfficerIdentity(near,false);
  const builds=new Set<string>(),faces=new Set<number>();
  for(let id=0;id<128;id++){
    faces.add(officerBuild(far,id));
    actor.assign(id);
    expect(near.scale.equals(far)).toBe(true);
    expect(far.x).toBe(far.z);
    expect(far.x).toBeGreaterThan(.95);
    expect(far.x).toBeLessThan(1.05);
    expect(far.y).toBeGreaterThan(.96);
    expect(far.y).toBeLessThan(1.04);
    builds.add(far.toArray().join());
  }
  expect(builds.size).toBeGreaterThan(100);
  expect(faces.size).toBe(4);
  actor.assign('npc-traffic-2');
  const original=near.scale.clone();
  actor.assign('npc-traffic-1');
  expect(original.equals(near.scale)).toBe(false);
  actor.assign('npc-traffic-2');
  expect(original.equals(near.scale)).toBe(true);
});

it('keeps the actual officer skin, glove colour, LOD indices and textures on reassignment',async()=>{
  const dir='public/assets/tirana-streets/albanian-forces/';
  const data=readFileSync(dir+'glb/fnsh_officer.glb');
  const loader=new GLTFLoader();
  loader.register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(Uint8Array.from(data).buffer,'');
  const root=gltf.scene;
  const head=root.getObjectByName('Anatomical_head_and_hands') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const base=head.geometry,skin=head.material;
  const lod=createForceLOD(gltf,JSON.parse(readFileSync(dir+'lod/fnsh_officer.json','utf8')));
  const eyes=root.getObjectByName('Eyeballs') as T.SkinnedMesh;
  const {uv,position}=eyes.geometry.attributes;
  const before=uv.array.slice();
  alignOfficerEyes(root);
  // The two forwardmost points in the shipped 1,076-vertex eye mesh
  // should sample the black pupil cores on the brown_eye JPEG.
  for(const [i,u,v] of [[230,.705,.298],[764,.29,.71]]){
    expect(Math.abs(uv.getX(i)-u)).toBeLessThan(.02);
    expect(Math.abs(uv.getY(i)-v)).toBeLessThan(.002);
    expect(before[2*i]).not.toBeCloseTo(uv.getX(i),3);
  }
  expect(lod.get(eyes.geometry)!.attributes.uv).toBe(uv);
  expect(eyes.geometry.attributes.position).toBe(position);
  const actor=careerOfficerIdentity(root,true);
  const ids:number[]=[];
  for(let i=0;i<128;i++)ids[officerBuild(new T.Vector3(),i)]=i;
  const release=vi.fn();
  try{
    actor.assign(ids[2]);
    const tinted=head.geometry;
    expect(tinted).not.toBe(base);
    expect(head.material.map).toBe(skin.map);
    expect(tinted.index).toBe(base.index);
    for(const [attr,value] of Object.entries(base.attributes)){
      if(attr!=='position')expect(tinted.attributes[attr]).toBe(value);
    }
    tinted.addEventListener('dispose',release);
    const p=base.attributes.position;
    const rgb=tinted.attributes.color;
    const shape=tinted.attributes.position;
    let jaw=0,leaks=0,displaced=0,maxMove=0;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),x=Math.abs(p.getX(i));
      const distance=Math.hypot(shape.getX(i)-p.getX(i),shape.getY(i)-y,shape.getZ(i)-p.getZ(i));
      if(distance>0){
        displaced++;
        maxMove=Math.max(maxMove,distance);
        if(y<1.607||y>1.719||x>.074||x<.025&&y<1.685||shape.getY(i)!==y)leaks++;
      }
      if(rgb.getX(i)===1)continue;
      if(x>.076||y<1.607||y>1.71||x<.02&&y>1.655&&y<1.669)leaks++;
      jaw++;
    }
    expect(leaks).toBe(0);
    expect(jaw).toBeGreaterThan(100);
    expect(displaced).toBeGreaterThan(100);
    expect(maxMove).toBeGreaterThan(.002);
    expect(maxMove).toBeLessThan(.004);
    const jawX=shape.getX(8284);
    actor.assign(ids[1]);
    expect(head.geometry.attributes.position.getX(8284)).toBeLessThan(jawX-.003);
    actor.assign(ids[0]);
    expect(head.geometry).toBe(base);
    expect(head.material).toBe(skin);
    actor.assign(ids[2]);
    expect(head.geometry).toBe(tinted);
    actor.clear();
    applyForceLOD(root,lod,true);
    const simple=lod.get(base)!;
    expect(head.geometry).toBe(simple);
    const gloves=new Uint8Array(p.count*3).fill(255);
    const hand=p.array.findIndex((_,i)=>i%3===0&&p.getY(i/3)<1.32);
    expect(hand).toBeGreaterThanOrEqual(0);
    gloves.set([7,15,34],hand);
    simple.setAttribute('color',new T.BufferAttribute(gloves,3,true));
    skin.vertexColors=true;
    actor.assign(ids[2]);
    expect(head.geometry.attributes.position).toBe(shape);
    actor.assign(ids[3]);
    expect(head.geometry.index).toBe(simple.index);
    expect(head.material).toBe(skin);
    expect(head.geometry.attributes.color.array.slice(hand,hand+3)).toEqual(new Uint8Array([7,15,34]));
    actor.clear();
    applyForceLOD(root,lod,false);
    expect(head.geometry).toBe(base);
    careerOfficerIdentity(root,false).assign(ids[2]);
    expect(head.geometry).toBe(base);
  }finally{
    actor.clear();
    lod.forEach(g=>g.dispose());
    disposeWeaponResources([root]);
  }
  expect(release).toHaveBeenCalledOnce();
},20000);
