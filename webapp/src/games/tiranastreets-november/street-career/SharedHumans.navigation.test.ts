// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {SharedHumans,doorStepWeight} from './SharedHumans';

vi.mock('../livingVisuals',()=>({LivingVisuals:class{dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(actor:unknown)=>actor}));

const asset={id:'tirana-citizen-2',url:'/assets/tirana-streets/population/citizen-2.glb',
  label:'Citizen 3',roles:['civilian'],sourceId:'test',licence:'test',height:1.76};
let layer:SharedHumans;
const transfers:AbortSignal[]=[];
let stream:ReadableStreamDefaultController<Uint8Array>;
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('window',{location:{href:'http://localhost/'}});
  transfers.length=0;
  vi.stubGlobal('fetch',vi.fn(async(_url,{signal})=>{
    transfers.push(signal);
    return new Response(new ReadableStream<Uint8Array>({
      start(controller){
        stream=controller;
        signal.addEventListener('abort',()=>controller.error(new DOMException('abort','AbortError')),{once:true});
      }
    }));
  }));
  layer=new SharedHumans([asset]);
  layer.update([],{x:0,z:0},0,0);
});
afterEach(()=>{
  layer.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('allows real byte progress beyond ten seconds while bounding the total Career transfer',async()=>{
  layer.venueCitizen(2);
  for(let i=0;i<5;i++){
    await vi.advanceTimersByTimeAsync(8000);
    expect(transfers[0].aborted).toBe(false);
    stream.enqueue(new Uint8Array([1,2]));
  }
  await vi.advanceTimersByTimeAsync(5000);
  expect(transfers[0].aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('retries a stalled citizen once, only for renewed demand after cooldown',async()=>{
  layer.venueCitizen(2);
  await vi.advanceTimersByTimeAsync(11000);
  layer.venueCitizen(2);
  expect(transfers[0].aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(60000);
  expect(transfers).toHaveLength(1);
  layer.venueCitizen(2);
  layer.venueCitizen(2);
  expect(transfers).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(15000);
  layer.venueCitizen(2);
  expect(transfers).toHaveLength(2);
  expect(vi.getTimerCount()).toBe(0);
});

it('does not retry invalid GLB data',async()=>{
  layer.venueCitizen(2);
  await vi.advanceTimersByTimeAsync(1);
  stream.enqueue(new Uint8Array([0]));
  stream.close();
  await vi.advanceTimersByTimeAsync(30000);
  layer.venueCitizen(2);
  expect(transfers).toHaveLength(1);
  expect(transfers[0].aborted).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it('aborts on disposal with no retry or watchdog left',async()=>{
  layer.venueCitizen(2);
  await vi.advanceTimersByTimeAsync(100);
  layer.dispose();
  await vi.advanceTimersByTimeAsync(0);
  layer.venueCitizen(2);
  expect(transfers).toHaveLength(1);
  expect(transfers[0].aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('waits for an actual nearby citizen and deduplicates manual retry during the recovery',async()=>{
  const npc={id:'near',x:8,z:0,kind:'civilian',motion:'walk',heading:0,speed:1,health:100,weapon:null,downUntil:0};
  const move=(x:number)=>layer.update([npc],{x,z:0},0,1/60);
  move(0);
  expect(transfers).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(18000);
  move(400);
  expect(transfers).toHaveLength(1);
  move(0);
  expect(transfers).toHaveLength(2);
  layer.retryFailed();
  move(0);
  expect(transfers).toHaveLength(2);
});

it('preserves the original fixed deadline outside Career',async()=>{
  layer.update([],{x:0,z:0},0,0,false,undefined,false,false);
  layer.venueCitizen(2);
  await vi.advanceTimersByTimeAsync(8000);
  stream.enqueue(new Uint8Array([1]));
  await vi.advanceTimersByTimeAsync(9000);
  layer.venueCitizen(2);
  expect(transfers[0].aborted).toBe(true);
  expect(transfers).toHaveLength(1);
});

it('steps clear of the door once, independent of display refresh or late loading',()=>{
  for(const hz of [30,60,90,120]){
    let offset=doorStepWeight(7,7);
    expect(offset).toBe(1);
    for(let frame=1;frame<hz;frame++){
      const next=doorStepWeight(7,7+frame/hz);
      expect(next).toBeLessThanOrEqual(offset);
      expect(next).toBeGreaterThanOrEqual(0);
      offset=next;
    }
    expect(offset).toBe(0);
  }
  expect(doorStepWeight(7,7.14)).toBeCloseTo(.5);
  expect(doorStepWeight(7,70)).toBe(0);
});
