// @vitest-environment node
import {readFileSync} from 'node:fs';
import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {VenueMediaGroup,venueMediaRoles} from './VenueMediaGroup';

afterEach(()=>vi.unstubAllGlobals());

it('keeps both companions together on clear ground, fits the phone to a private rig and releases only owned assets',async()=>{
  const context=new Proxy({}, {get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  const loader=new GLTFLoader().register(()=>({name:'stub-image',loadTexture:async()=>new T.Texture()}));
  const models=new Map<number,T.Object3D>();
  for(const id of [0,1,3]){
    const data=readFileSync(new URL('../../../../../public/assets/tirana-streets/population/citizen-'+id+'.glb',import.meta.url));
    models.set(id,(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
  }
  const subject=new VenueMediaGroup(),anchor={x:9,y:3,z:-9};
  const source=(id:number)=>models.get(id);
  subject.update(anchor,0,true,source,()=>null);
  expect(subject.group.visible).toBe(false);
  subject.update(anchor,1,false,source,()=>3);
  expect(subject.group.visible).toBe(true);
  expect(subject.group.children.map(a=>a.name)).toEqual(['Ergi Qoku','Norest Reka']);
  const [ergi,norest]=subject.group.children;
  const top=(root:T.Object3D)=>{
    let result:T.BufferGeometry|undefined;
    root.traverse(o=>{ if(o instanceof T.SkinnedMesh && o.name.includes('Outfit_Top'))result=o.geometry; });
    return result!;
  };
  const borrowed=top(source(1)!),jacket=top(norest);
  expect(jacket).not.toBe(borrowed);
  expect(jacket.index!.count).toBeLessThan(borrowed.index!.count);
  expect(jacket.boundingBox!.min.y).toBeGreaterThan(.95);
  expect(borrowed.boundingBox!.min.y).toBeLessThan(.65);
  const release=vi.fn();jacket.addEventListener('dispose',release);
  const phone=norest.getObjectByName('Phone') as T.Mesh;
  expect(phone.parent?.name.toLowerCase()).toContain('righthand');
  expect(source(1)?.getObjectByName('Phone')).toBeUndefined();
  expect(venueMediaRoles[1].height).toBe(1.68);
  const cap=norest.getObjectsByProperty('name','Baseball cap');
  const peak=norest.getObjectByName('Peak')!;
  expect(cap).toHaveLength(1);
  expect(cap[0].parent?.name).toBe('Head');
  expect(peak.parent).toBe(cap[0].parent);
  expect(norest.getObjectByName('Jacket badge')).toBeDefined();
  // Refresh the skinned bind inverses as the renderer does after placement.
  subject.group.updateMatrixWorld(true);
  const localBox=(node:T.Object3D)=>{
    const mesh=node as T.Mesh;
    const transform=norest.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    return new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as T.BufferAttribute).applyMatrix4(transform);
  };
  const capBox=localBox(cap[0]),peakBox=localBox(peak);
  expect(capBox.max.y).toBeGreaterThan(1.68);
  expect(capBox.max.y).toBeLessThan(1.72);
  expect(peakBox.max.z-capBox.max.z).toBeGreaterThan(.055);
  expect(peakBox.min.y).toBeGreaterThan(1.58);
  const waist=(g:T.BufferGeometry)=>{
    const p=g.attributes.position;
    let girth=0;
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>1.1&&p.getY(i)<1.24&&Math.abs(p.getX(i))<.18)
        girth=Math.max(girth,p.getZ(i));
    }
    return girth;
  };
  expect(waist(jacket)).toBeGreaterThan(waist(borrowed)*1.38);
  for(const [i,person] of [ergi,norest].entries()){
    const bounds=new T.Box3().setFromObject(person,true);
    expect(bounds.min.y).toBeCloseTo(3,1);
    expect(bounds.max.y-3).toBeCloseTo(i?1.68:1.90,1);
  }
  subject.update(anchor,47,false,source,()=>3);
  expect(subject.group.children[2].name).toBe('Turi Media');
  expect(subject.group.children[2].visible).toBe(true);
  subject.update(anchor,54,true,source,(_,z)=>z>-8?null:3);
  expect(subject.group.children[2].visible).toBe(false);
  subject.update(anchor,66,false,source,()=>3);
  expect(subject.group.children[2].visible).toBe(false);
  subject.update(null,68,false,source,()=>3);
  expect(subject.group.visible).toBe(false);
  const disposed=vi.fn(),sharedDisposed=vi.fn();
  phone.geometry.addEventListener('dispose',disposed);
  source(1)!.traverse(o=>{if(o instanceof T.Mesh)o.geometry.addEventListener('dispose',sharedDisposed);});
  subject.dispose();
  expect(subject.group.children).toHaveLength(0);
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(sharedDisposed).not.toHaveBeenCalled();
},60000);

it('a reserved Norest never appears in the leisure group while the other companions remain',async()=>{
  const context=new Proxy({}, {get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  const loader=new GLTFLoader().register(()=>({name:'stub-image',loadTexture:async()=>new T.Texture()}));
  const models=new Map<number,T.Object3D>();
  for(const id of [0,1,3]){
    const data=readFileSync(new URL('../../../../../public/assets/tirana-streets/population/citizen-'+id+'.glb',import.meta.url));
    models.set(id,(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
  }
  const subject=new VenueMediaGroup(),anchor={x:9,y:3,z:-9},source=(id:number)=>models.get(id);
  const active=()=>subject.group.children.filter(a=>subject.group.visible&&a.visible).map(a=>a.name).sort();
  const claimed=new Set(['media-norest']);
  try{
    subject.update(anchor,1,false,source,()=>3,claimed);
    expect(active()).toEqual(['Ergi Qoku']);
    subject.update(anchor,47,false,source,()=>3,claimed);
    expect(active()).toEqual(['Ergi Qoku','Turi Media']);
    subject.update(anchor,48,false,source,()=>3);
    expect(active()).toEqual(['Ergi Qoku','Norest Reka','Turi Media']);
    const norest=subject.group.children.find(a=>a.name==='Norest Reka');
    expect(norest).toBeDefined();
    subject.update(anchor,49,false,source,()=>3,claimed);
    expect(active()).toEqual(['Ergi Qoku','Turi Media']);
    subject.update(anchor,50,false,source,()=>3);
    expect(subject.group.children.filter(a=>a.name==='Norest Reka')).toEqual([norest]);
    subject.update(anchor,51,false,source,()=>3,new Set(['media-ergi','media-norest','media-turi']));
    expect(active()).toEqual([]);
  }finally{subject.dispose();}
},60000);
