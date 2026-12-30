// @vitest-environment node
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {CollectionVehicleVisuals, type CollectionCar} from './CollectionVehicleVisuals';
import {COLLECTION_BY_ID, COLLECTION_DRIVER_URL} from './shared/vehicleCollection.mjs';
import {loadCityAssetBytes} from './cityAssetBytes.mjs';

// Use the live November selector, queues, GLB identifiers and actor lifecycle.
// Only bytes, model contents and environment-dependent rendering are replaced.
vi.mock('./cityAssetBytes.mjs', () => ({loadCityAssetBytes:vi.fn()}));
vi.mock('../tirana-east/terrainCore.mjs', () => ({groundHeight:()=>0}));
vi.mock('../tirana-east/terrainTransforms', () => ({alignVehicle:()=>{}}));
vi.mock('./CivilianVehicleAppearance', () => ({
  applyCivilianAppearance:()=>({showPlates:()=>{},dispose:()=>{}})
}));
vi.mock('./NpcVehicleDriver', () => ({
  createNpcVehicleDriver:()=>Object.assign(new T.Group(),{name:'driver-probe'})
}));

const load=vi.mocked(loadCityAssetBytes);
const origin={x:0,z:0};
const url=(model:string)=>COLLECTION_BY_ID.get(model)!.url;
const car=(model:string,x:number,options:Partial<CollectionCar>={}):CollectionCar=>
  ({id:model,collectionVehicle:model,x,z:0,heading:0,npcDriver:false,...options});
const requested=()=>load.mock.calls.map(([path])=>path);
let fleet:CollectionVehicleVisuals;
beforeEach(()=>{
  load.mockReset().mockResolvedValue(new ArrayBuffer(32));
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async()=>({scene:new T.Group()} as GLTF));
  fleet=new CollectionVehicleVisuals({careerStreaming:true});
});
afterEach(()=>{
  fleet.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('holds back distant GLBs at the Career start while keeping the complete visible fleet',async()=>{
  // Rounded radii from createState, solo Free Roam on fb431e2d. The duplicated
  // models in the outer band must never demote an already visible car.
  const cars=[car('golf-gti',3),car('audi',79),car('benz',168),car('range',179),
    car('ferrari',259),car('landrover',262),car('jaguar',286),car('range',313,{id:'r2'}),
    car('benz',318,{id:'b2'}),car('bmw',321),car('audi',359,{id:'a2'}),car('ford',366)];
  fleet.update(cars,origin,0);
  expect(requested()).toEqual([url('golf-gti'),url('audi')]);
  await fleet.whenIdle();
  expect(requested()).toEqual(cars.slice(0,6).map(c=>url(c.id)));
  for(const expected of [2,4,5]){
    fleet.update(cars,origin,1/60);
    expect(fleet.loadedCount).toBe(expected);
  }
  expect(fleet.getRoot('landrover')).toBeUndefined();
  cars[5].x=260;
  fleet.update(cars,origin,1/60);
  expect(fleet.getRoot('landrover')?.visible).toBe(true);
  expect(requested()).toHaveLength(6);
});

it('warms only the nearest extra model at rest and releases the next one as the viewer moves',async()=>{
  const cars=[car('audi',245),car('range',262),car('fiat',267),car('audi',272,{id:'second'})];
  fleet.update(cars,origin,0);
  await fleet.whenIdle();
  expect(requested()).toEqual([url('audi'),url('range')]);
  fleet.update(cars,{x:3,z:0},1/60);
  expect(fleet.getRoot('range')?.visible).toBe(true);
  await fleet.whenIdle();
  expect(requested()).toEqual([url('audi'),url('range'),url('fiat')]);
  expect(fleet.getRoot('fiat')).toBeUndefined();
});

it('keeps other modes on their original selection and driver policy',async()=>{
  const other=new CollectionVehicleVisuals();
  try{
    other.update([car('audi',392)],origin,0);
    await other.whenIdle();
    expect(requested()).toEqual([url('audi'),COLLECTION_DRIVER_URL]);
    expect(other.loadedCount).toBe(0);
  }finally{other.dispose();}
});

it('extends prefetch for fast travel in either direction and for moving traffic without drawing it early',async()=>{
  const cars=[car('audi',310),car('benz',395),car('fiat',405)];
  fleet.update(cars,origin,0);
  expect(requested()).toEqual([]);
  cars[0].speed=-10;
  fleet.update(cars,origin,1/60);
  await fleet.whenIdle();
  expect(requested()).toEqual([url('audi')]);
  fleet.update(cars,origin,1/60,null,32);
  await fleet.whenIdle();
  expect(requested()).toEqual([url('audi'),url('benz')]);
  expect(fleet.loadedCount).toBe(0);
  fleet.update(cars,origin,1/60,'fiat');
  await fleet.whenIdle();
  fleet.update(cars,origin,1/60,'fiat');
  expect(fleet.getRoot('fiat')?.visible).toBe(true);
  expect(fleet.loadedCount).toBe(1);
});

it('allocates only occupied seats, including a civic reservation sharing the same GLB',async()=>{
  const cars=[car('benz',4),car('benz',5,{id:'civic',driver:'civic-driver:1',npcDriver:true}),
    car('benz',7,{id:'user',driver:'local',npcDriver:true}),car('audi',268,{npcDriver:true})];
  fleet.update(cars,origin,0);
  await fleet.whenIdle();
  fleet.update(cars,origin,0);
  fleet.update(cars,origin,0);
  expect(requested()).toEqual([url('benz'),COLLECTION_DRIVER_URL,url('audi')]);
  const seat=(id:string)=>fleet.getRoot(id)?.getObjectByName('driver-probe');
  expect(seat('benz')).toBeUndefined();
  expect(seat('user')).toBeUndefined();
  const civic=seat('civic');
  expect(civic?.visible).toBe(true);
  cars[1].driver='local';
  cars[2].driver=null;
  cars[2].npcDriver=undefined;
  fleet.update(cars,origin,1/60);
  expect(civic?.visible).toBe(false);
  expect(seat('user')?.visible).toBe(true);
  cars[1].driver=null;
  fleet.update(cars,origin,1/60);
  expect(seat('civic')).toBe(civic);
  expect(civic?.visible).toBe(true);
});

it('does not fetch a hidden driver even if the player takes a seat before its flags update',async()=>{
  const cars=[car('ford',4,{npcDriver:true}),car('benz',264,{npcDriver:true})];
  fleet.update(cars,origin,0,'ford');
  await fleet.whenIdle();
  fleet.update(cars,origin,0,'ford');
  expect(requested()).toEqual([url('ford'),url('benz')]);
  expect(fleet.getRoot('ford')?.visible).toBe(true);
  cars[1].x=260;
  fleet.update(cars,origin,1/60,'ford');
  await fleet.whenIdle();
  fleet.update(cars,origin,1/60,'ford');
  expect(requested()).toEqual([url('ford'),url('benz'),COLLECTION_DRIVER_URL]);
  expect(fleet.getRoot('ford')?.getObjectByName('driver-probe')).toBeUndefined();
  expect(fleet.getRoot('benz')?.getObjectByName('driver-probe')?.visible).toBe(true);
});

it('reserves the second slot during prefetch and prioritises newly visible cars',async()=>{
  let finish!: (bytes:ArrayBuffer)=>void;
  load.mockImplementationOnce(()=>new Promise<ArrayBuffer>(resolve=>{finish=resolve;}));
  const cars=[car('audi',263,{npcDriver:true}),car('benz',267,{speed:4})];
  fleet.update(cars,origin,0);
  expect(requested()).toEqual([url('audi')]);
  cars.push(car('ford',20));
  fleet.update(cars,origin,1/60);
  expect(requested()).toEqual([url('audi'),url('ford')]);
  finish(new ArrayBuffer(32));
  await fleet.whenIdle();
  expect(requested()).toEqual([url('audi'),url('ford'),url('benz')]);
  expect(fleet.errors.size).toBe(0);
});

it('retries a failed warmup only on entry and keeps normal failure recovery intact',async()=>{
  load.mockRejectedValueOnce(Error('offline')).mockRejectedValueOnce(Error('still offline'));
  const cars=[car('ford',270)];
  fleet.update(cars,origin,0);
  await fleet.whenIdle();
  fleet.update(cars,origin,1/60);
  expect(requested()).toHaveLength(1);
  expect(fleet.owns(cars[0])).toBe(true);
  cars[0].x=251;
  fleet.update(cars,origin,1/60);
  await fleet.whenIdle();
  expect(fleet.owns(cars[0])).toBe(false);
  expect(requested()).toHaveLength(2);
  fleet.retryFailed();
  await fleet.whenIdle();
  fleet.update(cars,origin,1/60);
  expect(fleet.getRoot('ford')?.visible).toBe(true);
  expect(requested()).toHaveLength(3);
});

it('aborts speculative work on exit without starting the next model',async()=>{
  const abort=vi.fn();
  load.mockImplementationOnce((_url,options)=>new Promise((_resolve,reject)=>{
    options?.signal?.addEventListener('abort',()=>{abort();reject(Error('aborted'));});
  }));
  fleet.update([car('jaguar',268),car('ford',270)],origin,0);
  const idle=fleet.whenIdle();
  fleet.dispose();
  await idle;
  expect(abort).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledOnce();
  expect(fleet.errors.size).toBe(0);
});

const deadlineError=()=>Object.assign(new DOMException('transfer deadline','AbortError'),{cityAssetTimeout:true});

it('does not start a second transfer deadline while a vehicle waits in the shared byte queue',async()=>{
  vi.useFakeTimers();
  let finish!:(bytes:ArrayBuffer)=>void;
  load.mockImplementationOnce(()=>new Promise<ArrayBuffer>(resolve=>{finish=resolve;}));
  fleet.update([car('benz',5)],origin,0);
  await vi.advanceTimersByTimeAsync(65000);
  expect(load.mock.calls[0][1]?.signal?.aborted).toBe(false);
  finish(new ArrayBuffer(32));
  await fleet.whenIdle();
  expect(fleet.errors.size).toBe(0);
});

it('restores a timed-out vehicle on renewed demand and retains the fallback until success',async()=>{
  vi.useFakeTimers();
  const cars=[car('golf-gti',3)];
  load.mockRejectedValueOnce(deadlineError());
  fleet.update(cars,origin,0);
  await fleet.whenIdle();
  expect(fleet.owns(cars[0])).toBe(false);
  await vi.advanceTimersByTimeAsync(1999);
  fleet.update(cars,origin,0);
  fleet.update([],origin,0);
  await vi.advanceTimersByTimeAsync(5000);
  fleet.update([],origin,0);
  expect(load).toHaveBeenCalledOnce();
  fleet.update(cars,origin,0);
  expect(requested()).toEqual([url('golf-gti'),url('golf-gti')]);
  expect(fleet.owns(cars[0])).toBe(false);
  await fleet.whenIdle();
  fleet.update(cars,origin,0);
  expect(fleet.getRoot('golf-gti')?.visible).toBe(true);
  expect(fleet.errors.size).toBe(0);
});

it('limits deadline retries to one and never replays generic aborts',async()=>{
  vi.useFakeTimers();
  const cars=[car('benz',8),car('golf-gti',9)];
  load.mockRejectedValueOnce(deadlineError())
    .mockRejectedValueOnce(new DOMException('cancelled','AbortError'))
    .mockRejectedValueOnce(deadlineError());
  for(let i=0;i<4;i++){
    fleet.update(cars,origin,0);
    await fleet.whenIdle();
    await vi.advanceTimersByTimeAsync(5000);
  }
  expect(requested()).toEqual([url('benz'),url('golf-gti'),url('benz')]);
  expect(fleet.errors.size).toBe(2);
});
