import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {EnvironmentMaterials} from './EnvironmentMaterials';

afterEach(()=>vi.restoreAllMocks());

function delayedImages() {
  const requests: {url:string;finish:()=>void;fail:()=>void}[]=[];
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((url,loaded,_,error)=>{
    const texture=new T.Texture<HTMLImageElement>();
    requests.push({url,finish(){
      texture.image=new Image(2,2);
      loaded?.(texture);
    },fail(){error?.(new Error(url));}});
    return texture;
  });
  return requests;
}

it('shares decoded imagery while each terrain layer owns its transforms and texture lifetime',()=>{
  const queue=delayedImages(),a=new EnvironmentMaterials(),b=new EnvironmentMaterials();
  const roof=a.create('roof'),second=a.create('roof'),street=b.create('roof');
  expect(queue).toHaveLength(3);
  expect(second.map).toBe(roof.map);
  expect(street.map).not.toBe(roof.map);
  expect(street.map?.source).toBe(roof.map?.source);
  roof.map!.repeat.set(4,7);
  expect(street.map?.repeat.toArray()).toEqual([1,1]);
  expect(street.map?.colorSpace).toBe(T.SRGBColorSpace);
  expect(street.normalMap?.colorSpace).toBe(T.NoColorSpace);
  expect(street.roughnessMap?.colorSpace).toBe(T.NoColorSpace);
  const disposed=vi.fn();
  roof.map!.addEventListener('dispose',disposed);
  a.dispose();a.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(street.map?.version).toBe(0);
  queue.forEach(req=>req.finish());
  expect(street.map?.version).toBe(1);
  expect(roof.map?.version).toBe(0);
  const c=new EnvironmentMaterials();
  expect(c.create('roof').map?.version).toBe(1);
  expect(queue).toHaveLength(3);
  b.dispose();c.dispose();
  const d=new EnvironmentMaterials();
  d.create('roof');
  expect(queue).toHaveLength(6);
  d.dispose();
});

it('retries only a failed channel and ignores late completions after disposal',()=>{
  const queue=delayedImages(),a=new EnvironmentMaterials(),b=new EnvironmentMaterials(),c=new EnvironmentMaterials();
  const first=a.create('street'),second=a.create('street');
  queue[0].fail();
  expect(first.userData.textureError).toBe(queue[0].url);
  expect(second.userData.textureError).toBe(queue[0].url);
  const replacement=b.create('street');
  expect(queue).toHaveLength(4);
  expect(queue[3].url).toBe(queue[0].url);
  expect(replacement.map?.source).not.toBe(first.map?.source);
  a.dispose();
  expect(c.create('street').map?.source).toBe(replacement.map?.source);
  expect(queue).toHaveLength(4);
  b.dispose();c.dispose();
  queue[3].finish();
  expect(replacement.map?.version).toBe(0);
});


it('keeps an opaque roof on its original tint until all optional channels settle',()=>{
 const queue=delayedImages(),roofs=new EnvironmentMaterials(true,true),legacy=new EnvironmentMaterials();
 const roof=roofs.create('rough_concrete',0xa5a396);
 const original=legacy.create('rough_concrete',0xa5a396);
 expect(queue).toHaveLength(3);
 expect(roof.map).toBeNull();expect(roof.normalMap).toBeNull();expect(roof.roughnessMap).toBeNull();
 expect(roof.color.getHex()).toBe(0xa5a396);
 queue[1].finish();queue[0].finish();
 expect(roof.map).toBeNull();expect(roof.normalMap).toBeNull();
 queue[2].fail();
 expect(roof.map?.source).toBe(original.map?.source);
 expect(roof.normalMap?.source).toBe(original.normalMap?.source);
 expect(roof.map?.colorSpace).toBe(T.SRGBColorSpace);
 const warm=roofs.create('rough_concrete');
 expect(queue).toHaveLength(3);expect(warm.map).toBe(roof.map);
 expect(roof.roughnessMap).toBeNull();
 expect(roof.userData.textureError).toBe(queue[2].url);
 roofs.dispose();legacy.dispose();
});

it('does not attach an older or disposed texture after deferred rebind',()=>{
 const queue=delayedImages(),roofs=new EnvironmentMaterials(true,true);
 const roof=roofs.create('old-roof');
 roofs.apply(roof,'new-roof');
 queue.slice(0,3).forEach(x=>x.finish());
 expect(roof.map).toBeNull();expect(roof.normalMap).toBeNull();
 queue[3].finish();queue[4].finish();
 expect(roof.map).toBeNull();
 roofs.dispose();
 queue[5].finish();
 expect(roof.map).toBeNull();expect(roof.normalMap).toBeNull();
});

it('keeps earth and paving visible on the first frame and shares the final maps across city layers',()=>{
  const queue=delayedImages(),outside=new EnvironmentMaterials(true, true),park=new EnvironmentMaterials(true, true);
  const turf=outside.create('grass_path_2',0xb2bc9e,true);
  const lawn=park.create('grass_path_2',0xb2bc9e,true);
  const sidewalk=new T.MeshStandardMaterial({color:0xb5afa3});
  outside.apply(sidewalk,'concrete_pavement');
  expect(queue).toHaveLength(6);
  expect(turf.color.getHex()).toBe(0x718c51);
  expect(sidewalk.color.getHex()).toBe(0xb5afa3);
  for(const id of [0,2,3,4])queue[id].finish();
  for(const material of [turf,lawn,sidewalk]){
    expect([material.map,material.normalMap,material.roughnessMap]).toEqual([null,null,null]);
  }
  queue[1].finish();
  expect(turf.map?.image).toBeInstanceOf(Image);
  expect(lawn.map?.source).toBe(turf.map?.source);
  expect(sidewalk.map).toBeNull();
  queue[5].finish();
  expect(sidewalk.map?.image).toBeInstanceOf(Image);
  expect(sidewalk.normalMap?.image).toBeInstanceOf(Image);
  outside.dispose();
  expect(lawn.normalMap?.image).toBeInstanceOf(Image);
  park.dispose();sidewalk.dispose();
});

it('shares scan data while retaining the authored square colour, its repeat and independent disposal',()=>{
  const queue=delayedImages(),world=new EnvironmentMaterials(),local=new EnvironmentMaterials(true,true);
  const bridge=world.create('rough_concrete');
  const map=new T.Texture(),stone=new T.MeshStandardMaterial({map});
  local.applyGrain(stone,'rough_concrete',3);
  expect(queue).toHaveLength(3);
  expect(stone.normalMap).toBeNull();
  for(const request of queue)request.finish();
  expect(stone.map).toBe(map);
  expect(stone.normalMap?.source).toBe(bridge.normalMap?.source);
  expect(stone.roughnessMap?.source).toBe(bridge.roughnessMap?.source);
  expect(stone.normalMap?.repeat.toArray()).toEqual([3,3]);
  expect(bridge.normalMap?.repeat.toArray()).toEqual([1,1]);
  local.dispose();
  expect(bridge.normalMap?.image).toBeInstanceOf(Image);
  world.dispose();stone.dispose();map.dispose();
});

it('shares cold and warm asphalt scans between the race ribbon and the streamed city',()=>{
  const queue=delayedImages(),track=new EnvironmentMaterials(),city=new EnvironmentMaterials();
  const ribbon=new T.MeshStandardMaterial(),road=new T.MeshStandardMaterial();
  const samples:T.Texture[]=[],loaded:string[]=[];
  track.bindAsphalt((key,t,i)=>{samples[i]=t;ribbon[key]=t;},8);
  city.bindAsphalt((key,t,_i,ready)=>{road[key]=t;if(ready)loaded.push(key);});
  expect(queue).toHaveLength(3);
  const second=vi.fn();
  city.bindAsphalt(second);
  expect(samples).toHaveLength(3);
  const temporary=[...samples];
  const freed=vi.fn();
  for(const pixel of temporary){
    expect(pixel).toBeInstanceOf(T.DataTexture);
    pixel.addEventListener('dispose',freed);
  }
  expect(road.map?.image).toMatchObject({width:1});
  expect(road.normalMap?.image).toMatchObject({width:1});
  expect(road.roughnessMap?.image).toMatchObject({width:1});
  expect(loaded).toEqual([]);
  for(const i of [2,0,1])queue[i].finish();
  expect(loaded).toEqual(['roughnessMap','map','normalMap']);
  const keys=['map','normalMap','roughnessMap'] as const;
  keys.forEach((key,i)=>{
    expect(second).toHaveBeenCalledWith(key,road[key],i,true);
    expect(samples[i]).toBe(ribbon[key]);
    expect(samples[i]).not.toBe(temporary[i]);
    expect(temporary[i].image).toMatchObject({width:1});
    expect(road[key]).not.toBe(samples[i]);
    expect(road[key]?.source).toBe(samples[i].source);
    expect(road[key]?.image).toMatchObject({width:2});
    expect(road[key]?.anisotropy).toBe([8,4,2][i]);
    expect(samples[i].anisotropy).toBe(8);
    expect(samples[i].colorSpace).toBe(i===0?T.SRGBColorSpace:T.NoColorSpace);
  });
  expect(road.version).toBe(0);
  expect(ribbon.version).toBe(0);
  city.dispose();
  const next=new EnvironmentMaterials(),warm=vi.fn();
  next.bindAsphalt(warm);
  expect(warm).toHaveBeenCalledTimes(3);
  expect(warm.mock.calls.every(([,t,i,ready])=>ready&&t.source===samples[i].source)).toBe(true);
  expect(queue).toHaveLength(3);
  track.dispose();track.dispose();next.dispose();
  expect(freed).toHaveBeenCalledTimes(3);
  ribbon.dispose();road.dispose();
});

it('recovers one failed scan on the track and drops pending callbacks on scene exit',()=>{
  const queue=delayedImages(),track=new EnvironmentMaterials(),city=new EnvironmentMaterials();
  const update=vi.fn(),street=vi.fn();
  track.bindAsphalt(update,2);
  city.bindAsphalt(street);
  queue[1].fail();
  expect(queue).toHaveLength(4);
  expect(queue[3].url).toBe('/assets/kart-royale/asphalt-nor_gl.jpg');
  expect(update).toHaveBeenCalledTimes(3);
  city.dispose();
  queue[3].finish();
  expect(update).toHaveBeenLastCalledWith('normalMap',expect.objectContaining({anisotropy:2}),1,true);
  queue[0].finish();
  track.dispose();
  queue[2].fail();
  expect(queue).toHaveLength(4);
  expect(update).toHaveBeenCalledTimes(5);
  expect(street).toHaveBeenCalledTimes(3);
  const untextured=new EnvironmentMaterials(false);
  untextured.bindAsphalt(street);
  expect(street).toHaveBeenCalledTimes(3);
  untextured.dispose();
});
