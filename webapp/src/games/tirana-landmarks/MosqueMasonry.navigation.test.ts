// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import {mosqueMasonryTile,mosqueMasonryUV} from './MosqueMasonry';
import {buildNativeModel} from './nativeModels.mjs';

const sites=[{id:'mosque',x:13,z:-11,groundY:1.2,yaw:1.4},{id:'clock',x:9,z:-4,groundY:1.4,yaw:.2}] as any;
const meshes=(layer:NativeLandmarkLayer,id:string)=>layer.lods.find(l=>l.name==='Tirana:'+id)!.levels.map(level=>
  level.object.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]);
it('projects exactly the four existing wall planes and leaves trim neutral',()=>{
  for(const detail of ['near','far'] as const){
    const wall=buildNativeModel('mosque',detail).meshes.find(m=>m.material==='pale')!;
    const uv=mosqueMasonryUV(wall);
    expect(uv.count).toBe(wall.positions.length/3);
    const active=Array.from({length:uv.count},(_,i)=>i).filter(i=>uv.getY(i)>.03);
    expect(active).toHaveLength(24);
    for(const i of active){
      expect(Math.max(Math.abs(wall.positions[3*i]),Math.abs(wall.positions[3*i+2]))).toBe(7);
      expect(uv.getX(i)).toBeGreaterThan(0);
      expect(uv.getX(i)).toBeLessThan(1);
    }
  }
});
it('uses a deterministic bounded original stone map with a white guard strip',()=>{
  const a=mosqueMasonryTile(),b=mosqueMasonryTile();
  expect(a.image.data).toEqual(b.image.data);
  expect(a.image.width).toBe(512);
  expect(a.image.height).toBe(512);
  expect(a.image.data.subarray(0,512*16*4).every((v:number)=>v===255)).toBe(true);
  expect(Math.min(...a.image.data.subarray(512*16*4,512*20*4))).toBeGreaterThan(150);
  a.dispose();b.dispose();
});
it('leaves original placements, topology, trim colours and adjacent tower material unchanged',()=>{
  const base=new NativeLandmarkLayer(sites);
  const next=new NativeLandmarkLayer(sites,{mosqueMasonry:true});
  expect(next.lods.map(l=>l.position.toArray())).toEqual(base.lods.map(l=>l.position.toArray()));
  expect(next.lods.map(l=>l.rotation.toArray())).toEqual(base.lods.map(l=>l.rotation.toArray()));
  const old=meshes(base,'mosque'),fresh=meshes(next,'mosque');
  for(let l=0;l<old.length;l++)for(let m=0;m<old[l].length;m++){
    const a=old[l][m],b=fresh[l][m];
    expect(a.name).toBe(b.name);
    expect(a.geometry.attributes.position.array).toEqual(b.geometry.attributes.position.array);
    expect(a.geometry.attributes.normal.array).toEqual(b.geometry.attributes.normal.array);
    expect(a.material.color.getHex()).toBe(b.material.color.getHex());
    expect(b.material.map?.name??null).toBe(b.name.endsWith(':pale')?'Tirana:mosque:exterior-stone':a.material.map?.name??null);
  }
  expect(meshes(next,'clock').flat().map(m=>m.material.map?.name)).toEqual(meshes(base,'clock').flat().map(m=>m.material.map?.name));
  const tiles=fresh.flatMap(m=>m.filter(v=>v.name.endsWith(':pale')).map(v=>v.material.map!));
  expect(tiles[0]).toBe(tiles[1]);
  const cleanup=vi.spyOn(tiles[0],'dispose');
  base.dispose();next.dispose();next.dispose();
  expect(cleanup).toHaveBeenCalledOnce();
});

it('uses independent masonry maps when both landmarks opt in', () => {
  const combined = new NativeLandmarkLayer(sites, { weatheredClock: true, mosqueMasonry: true });
  const old = new NativeLandmarkLayer(sites);
  const clock = meshes(combined, 'clock')[0].find(mesh => mesh.name.endsWith(':stone'))!.material;
  const oldClock = meshes(old, 'clock')[0].find(mesh => mesh.name.endsWith(':stone'))!.material;
  const mosque = meshes(combined, 'mosque')[0].find(mesh => mesh.name.endsWith(':pale'))!.material;
  expect(clock.color.getHex()).toBe(0xded0bc);
  expect(clock.map!.image.data).not.toEqual(oldClock.map!.image.data);
  expect(mosque.map!.name).toBe('Tirana:mosque:exterior-stone');
  expect(mosque.map).not.toBe(clock.map);
  combined.dispose();
  old.dispose();
});
