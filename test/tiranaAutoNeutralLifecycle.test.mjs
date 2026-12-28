import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import {finishCitizenSurfaces} from '../webapp/src/games/shared/tableHumanSurfaces.mjs';
import {correctCasualWomanDepth} from '../webapp/src/games/shared/casualWomanMaterialDepth.mjs';
const require=createRequire(import.meta.url);
const esbuild=require('../webapp/node_modules/esbuild');
import {NeutralDetailReservation,neutralDetailProfileForUrl} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import {VERIFIED_AUTO_IDENTITY} from '../webapp/src/games/tiranastreets-november/street-career/autoNeutralHostPolicy.mjs';
const source=fs.readFileSync(new URL('../webapp/src/games/tiranastreets-november/street-career/SharedHumans.ts',import.meta.url),'utf8');
const body=source.slice(source.indexOf('  private invalidateNeutralSource('),source.indexOf('  /** The user explicitly opted'));
const loading=source.slice(source.indexOf('  private request(asset:'),source.indexOf('  private async loadCatalogAsset('));
let releases=[];
class Box3 {setFromObject(){return {min:{y:0},max:{y:1}}}}
class SkinnedMesh{}
const T={Box3,SkinnedMesh};
const disposeResources=scene=>releases.push(scene);
const prepareHumanMaterials=()=>()=>{};
const verifyNeutralDetailRig=()=>true;
const code=esbuild.transformSync('class Host {\n'+body+loading+'\n}',{loader:'ts'}).code;
const dependencies = {
  NeutralDetailReservation, neutralDetailProfileForUrl, VERIFIED_AUTO_IDENTITY,
  T, disposeResources, prepareHumanMaterials, verifyNeutralDetailRig,
  correctCasualWomanDepth, finishCitizenSurfaces
};
const Host = new Function(...Object.keys(dependencies), code+'\nreturn Host;')(...Object.values(dependencies));
const make=()=>{
 const h=new Host;
 Object.assign(h,{neutralDetailReservation:new NeutralDetailReservation(),autoPrimary:false,autoPrimaryRetiring:false,autoPrimaryPreference:null,neutralSourceEpoch:new Map,neutralQueueEpoch:new WeakMap,neutralInFlight:new Set,neutralSourceAbort:new Map,queue:[],requested:new Set,loading:0,dead:false,neutralDetailOwner:new Map,actors:new Map,sources:new Map,sourceMaterials:new Map,failed:new Set,errors:[],neutralSoloScope:true,ordinaryTextureSources:{share(){}},ordinaryTextureTokens:new WeakMap,detailTextureSources:{share(){}},detailTextureTokens:new WeakMap});
 h.neutralReservations=[h.neutralDetailReservation];h.pending=[];h.loadCatalogAsset=asset=>new Promise((resolve,reject)=>h.pending.push({asset,resolve,reject}));return h;
};
const scene=()=>({traverse(fn){fn(new SkinnedMesh)}});
const flush=()=>new Promise(r=>setImmediate(r));
const setup=h=>{h.syncAutoPrimary('admitted',false);const p=h.neutralDetailReservation.selectProfile(true,1);assert.equal(p.identity,VERIFIED_AUTO_IDENTITY);return p.asset;};
test('retired pending request invalidates late success and serializes exact URL',async()=>{
 releases=[];const h=make(),asset=setup(h);h.request(asset);assert.equal(h.pending.length,1);const controller=new AbortController;h.neutralSourceAbort.set(asset.url,controller);
 h.syncAutoPrimary('retired',false);h.finishAutoPrimaryRetirement();assert(controller.signal.aborted);
 h.neutralDetailReservation.setPreferred(VERIFIED_AUTO_IDENTITY);h.neutralDetailReservation.selectProfile(true,1);h.request(asset);assert.equal(h.pending.length,1);
 const late=scene();h.pending[0].resolve({scene:late});await flush();assert.deepEqual(releases,[late]);assert(!h.sources.has(asset.url));
 h.request(asset);assert.equal(h.pending.length,2);const current=scene();h.pending[1].resolve({scene:current});await flush();assert.deepEqual(h.errors,[]);assert.equal(h.sources.get(asset.url).scene,current);assert.equal(releases.length,1);
});
test('retirement preserves visible actor until normal removal; closes source once',async()=>{
 releases=[];const h=make(),asset=setup(h),r=h.neutralDetailReservation;h.request(asset);const current=scene();h.pending[0].resolve({scene:current});await flush();assert.deepEqual(h.errors,[]);
 h.neutralDetailOwner.set('x',r);h.actors.set('x',{neutralDetail:{}});h.syncAutoPrimary('retired',false);h.finishAutoPrimaryRetirement();assert(h.sources.has(asset.url));assert(!releases.length);
 const n={kind:'civilian',id:'x',health:100,speed:0,motion:'idle',anim:'idle'};assert.equal(r.choose(n,{id:'tirana-citizen-1'},true,true,1,false),false);
 h.actors.delete('x');h.finishAutoPrimaryRetirement();h.finishAutoPrimaryRetirement();assert.deepEqual(releases,[current]);assert(!h.sources.has(asset.url));assert.equal(h.neutralDetailOwner.size,0);
});
test('suspended pending owner remains; manual High transfers without reload',()=>{
 const h=make(),asset=setup(h),r=h.neutralDetailReservation;h.request(asset);h.syncAutoPrimary('suspended',false);assert.equal(h.neutralDetailReservation,r);assert(h.autoPrimary&&!h.autoPrimaryRetiring);
 h.syncAutoPrimary('off',true);assert.equal(h.neutralDetailReservation,r);assert(!h.autoPrimary&&!h.autoPrimaryRetiring);h.request(asset);assert.equal(h.pending.length,1);
});
test('late stale failure cannot poison new generation',async()=>{
 const h=make(),asset=setup(h);h.request(asset);h.syncAutoPrimary('retired',false);h.finishAutoPrimaryRetirement();h.pending[0].reject(Error('late'));await flush();assert(!h.failed.has(asset.url));assert.equal(h.errors.length,0);assert(!h.neutralInFlight.has(asset.url));
});
