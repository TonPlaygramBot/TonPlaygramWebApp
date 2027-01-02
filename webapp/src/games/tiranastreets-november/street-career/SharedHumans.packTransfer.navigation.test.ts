// @vitest-environment node
import {beforeAll,afterAll,beforeEach,afterEach,expect,it,vi} from 'vitest';
import {SharedHumans} from './SharedHumans';
// JS app entrypoint already installs this real interceptor before any game.
import {installGamePackFetchInterceptor} from '../../../pwa/gamePackFetchInterceptor.js';
vi.mock('../livingVisuals',()=>({LivingVisuals:class{dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(actor:unknown)=>actor}));
const asset={id:'tirana-citizen-2',url:'/assets/tirana-streets/population/citizen-2.glb',
 label:'Citizen 3',roles:['civilian'],sourceId:'test',licence:'test',height:1.76};
let layer:SharedHumans;
let names:Promise<string[]>,resolveNames:(names:string[])=>void,rejectNames:(reason:unknown)=>void;
let stream:ReadableStreamDefaultController<Uint8Array>;
const transfers:AbortSignal[]=[];
const nativeFetch=vi.fn(async(_input:unknown,init:{signal:AbortSignal})=>{
 const signal=init.signal;transfers.push(signal);
 if(signal.aborted)throw signal.reason;
 return new Response(new ReadableStream<Uint8Array>({
   start(controller){stream=controller;signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true});}
 }));
});
const cacheMatch=vi.fn(async(_request:unknown):Promise<Response|undefined>=>undefined);
beforeAll(()=>{
 const fakeWindow={location:{href:'http://localhost/',origin:'http://localhost'},fetch:nativeFetch};
 vi.stubGlobal('window',fakeWindow);
 vi.stubGlobal('caches',{keys:()=>names,open:async()=>({match:cacheMatch})});
 expect(installGamePackFetchInterceptor()).toBe(true);
 vi.stubGlobal('fetch',fakeWindow.fetch);
});
afterAll(()=>vi.unstubAllGlobals());
beforeEach(()=>{
 vi.useFakeTimers();transfers.length=0;nativeFetch.mockClear();cacheMatch.mockReset();
 names=new Promise((resolve,reject)=>{resolveNames=resolve;rejectNames=reject;});
 layer=new SharedHumans([asset]);layer.update([],{x:0,z:0},0,0);
});
afterEach(()=>{layer.dispose();vi.useRealTimers();});
const tick=(ms:number)=>vi.advanceTimersByTimeAsync(ms);
it('starts real native idle timer only after delayed cache lookup; keeps same uncanceled signal',async()=>{
 layer.venueCitizen(2);await tick(23426);expect(nativeFetch).not.toHaveBeenCalled();
 resolveNames([]);await tick(0);expect(transfers).toHaveLength(1);expect(transfers[0].aborted).toBe(false);
 await tick(9999);expect(transfers[0].aborted).toBe(false);
 await tick(1);expect(transfers[0].aborted).toBe(true);
});
it('keeps 45s absolute cap even with late lookup and genuine body progress',async()=>{
 layer.venueCitizen(2);await tick(40000);resolveNames([]);await tick(0);
 expect(transfers).toHaveLength(1);await tick(4000);stream.enqueue(new Uint8Array([1]));await tick(999);
 expect(transfers[0].aborted).toBe(false);await tick(1);expect(transfers[0].aborted).toBe(true);
});
it('hard-cap pending lookup without dispatching stale request after lookup finally resolves',async()=>{
 layer.venueCitizen(2);await tick(45000);expect(layer.errors).toHaveLength(1);
 resolveNames([]);await tick(0);expect(nativeFetch).not.toHaveBeenCalled();
});
it('disposal promptly aborts pending lookup, prevents late network and retry',async()=>{
 layer.venueCitizen(2);await tick(20);layer.dispose();await tick(0);
 resolveNames([]);await tick(0);layer.venueCitizen(2);expect(nativeFetch).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
});
it('serves completed offline cache without a native transfer, even after delayed lookup',async()=>{
 const cached=new Response(new Uint8Array([0])); // deliberately invalid GLB verifies path + cleanup without claiming parse.
 cacheMatch.mockResolvedValueOnce(new Response('{}')).mockResolvedValueOnce(cached);
 layer.venueCitizen(2);await tick(23426);resolveNames(['tonplaygram-pack-example']);await tick(0);
 expect(cacheMatch).toHaveBeenCalledTimes(2);expect(cached.bodyUsed).toBe(true);
 expect(nativeFetch).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
});
it('keeps original ten-second fixed deadline outside local Career citizen scope',async()=>{
 layer.update([],{x:0,z:0},0,0,false,undefined,false,false);layer.venueCitizen(2);await tick(10000);
 resolveNames([]);await tick(0);expect(transfers).toHaveLength(1);expect(transfers[0].aborted).toBe(true);
});
it('does not consume a cached body arriving after disposal',async()=>{
 const cached=new Response(new Uint8Array([0]));
 cacheMatch.mockResolvedValueOnce(new Response('{}')).mockResolvedValueOnce(cached);
 layer.venueCitizen(2);await tick(20);layer.dispose();await tick(0);
 resolveNames(['tonplaygram-pack-example']);await tick(0);
 expect(nativeFetch).not.toHaveBeenCalled();expect(cached.bodyUsed).toBe(false);
 expect(vi.getTimerCount()).toBe(0);
});
it('a timed-out lookup releases its lane and permits one fresh demanded retry',async()=>{
 layer.venueCitizen(2);await tick(45000);await tick(2000);
 const previous=resolveNames;
 names=new Promise((resolve,reject)=>{resolveNames=resolve;rejectNames=reject;});
 layer.venueCitizen(2);layer.venueCitizen(2);
 resolveNames([]);await tick(0);
 expect(transfers).toHaveLength(1);expect(transfers[0].aborted).toBe(false);
 previous([]);await tick(0);expect(transfers).toHaveLength(1);
 await tick(10000);expect(transfers[0].aborted).toBe(true);
 await tick(2000);layer.venueCitizen(2);expect(transfers).toHaveLength(1);
});

it('consumes delayed cache storage rejection after disposal without an unhandled rejection or network request',async()=>{
 layer.venueCitizen(2);await tick(1);layer.dispose();await tick(0);
 rejectNames(Error('late CacheStorage failure'));await tick(0);
 expect(nativeFetch).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
});
it('uses ordinary native fallback after legitimate cache lookup rejection',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{
   layer.venueCitizen(2);await tick(20000);rejectNames(Error('CacheStorage unavailable'));await tick(0);
   expect(transfers).toHaveLength(1);expect(transfers[0].aborted).toBe(false);
   expect(warn).toHaveBeenCalledTimes(1);
 } finally {warn.mockRestore();}
});
it('bounds real native response-header stall at ten seconds from dispatch',async()=>{
 nativeFetch.mockImplementationOnce(async(_input,init)=>{
   transfers.push(init.signal);
   return new Promise<Response>((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}));
 });
 layer.venueCitizen(2);await tick(23000);resolveNames([]);await tick(0);
 expect(transfers).toHaveLength(1);expect(transfers[0].aborted).toBe(false);
 await tick(9999);expect(transfers[0].aborted).toBe(false);
 await tick(1);expect(transfers[0].aborted).toBe(true);
});
