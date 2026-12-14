import {readFileSync} from 'node:fs';
import {Box3,Mesh,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {expect,it} from 'vitest';
import {fitMarketCounter} from './ShopCounters';

it('grounds all four displays in the actual market kit and keeps its door, handle, trim and signs clear',async()=>{
  const file=readFileSync('public/assets/tirana-streets/neighbourhood/market.glb');
  // The exterior plaster textures are unrelated to these position buffers.
  const end=20+file.readUInt32LE(12);
  const json=JSON.parse(file.toString('utf8',20,end));
  json.materials=json.materials.map(({name}:{name:string})=>({name}));
  file.fill(32,20,end);file.write(JSON.stringify(json),20);
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'');
  scene.updateMatrixWorld(true);
  const base=new Set<number>(),goods=new Box3(),wood=new Box3();
  const v=new Vector3();
  scene.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return;
    const g=mesh.geometry.applyMatrix4(mesh.matrixWorld);
    const positions=g.getAttribute('position');
    const before=positions.clone();
    fitMarketCounter(g,mesh.material.name);
    for(let i=0;i<before.count;i++){
      v.fromBufferAttribute(positions,i);
      if(mesh.material.name==='Timber slats'){
        wood.expandByPoint(v);
        if(v.y===0)base.add(Math.round((v.x+1.7)/.49-.5));
      }else if(before.getZ(i)>.5)goods.expandByPoint(v);
      else expect(v.toArray()).toEqual([before.getX(i),before.getY(i),before.getZ(i)]);
    }
    mesh.geometry.dispose();mesh.material.dispose();
  });
  expect(base.size).toBe(4);
  expect(wood.min.x).toBeGreaterThan(-1.745);
  expect(wood.max.x).toBeLessThan(.305);
  expect(wood.min.z).toBeGreaterThan(.12);
  expect(wood.max.z).toBeLessThan(.47);
  expect(goods.min.y).toBeCloseTo(.84);
  expect(goods.max.y).toBeGreaterThan(wood.max.y);
  expect(goods.min.x).toBeGreaterThan(wood.min.x);
  expect(goods.max.x).toBeLessThan(wood.max.x);
});

it('keeps the separately rendered bread shelf and all five loaves inside the same display bay',async()=>{
  const {buildStreetModel}=await import('../tirana-street-life/streetModels.mjs');
  for(const width of [2.4,4,5]){
    const model=buildStreetModel({width,kind:'bakery',name:'Alna'},'store-detail');
    expect(model.parts).toHaveLength(6);
    for(const part of model.parts){
      expect(part.p[0]-part.s[0]/2).toBeGreaterThan(-1.745*width/4);
      expect(part.p[0]+part.s[0]/2).toBeLessThan(.305*width/4);
      expect(part.p[2]+part.s[2]/2).toBeLessThanOrEqual(.47);
    }
    const shelf=model.parts[0];
    for(const loaf of model.parts.slice(1)){
      expect(loaf.p[1]-loaf.s[1]/2).toBeCloseTo(shelf.p[1]+shelf.s[1]/2);
    }
  }
});
