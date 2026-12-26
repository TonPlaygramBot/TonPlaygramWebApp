import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {createCityAssetByteCache} from '../webapp/src/games/tiranastreets/cityAssetBytes.mjs';

const core='https://local.invalid/assets/tirana-streets/city.glb';
const other='https://local.invalid/assets/civilian-model.glb';
const loader=readFileSync(new URL('../webapp/src/games/tiranastreets-november/CityAssetLoader.ts',import.meta.url),'utf8');
const start=loader.indexOf('  override async loadAsync(');
const end=loader.indexOf('  dispose()',start);
const host=stripTypeScriptTypes('({'+loader.slice(start,end).replace('override async loadAsync','async loadAsync')+'})');
const oldHost=host.replace(/    try \{\s*return await this\.parseAsync[^]*?throw error;\s*\}/, "    return this.parseAsync(bytes,this.resourcePath||new URL('.',resolved).href);");
assert.notEqual(host,oldHost);
function glb(json){
  const raw=Buffer.from(json), length=(raw.length+3)&~3, b=Buffer.alloc(20+length,0x20);
  b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);
  b.writeUInt32LE(length,12);b.writeUInt32LE(0x4e4f534a,16);raw.copy(b,20);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const broken=glb('{"asset"'), valid=glb('{"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{}]}');
function fixture(flaky=false){
  const requests=[];
  const cache=createCityAssetByteCache({fetcher:async(url, opts)=>{
    requests.push([url,opts.cache]);
    if(flaky && opts.cache==='reload' && requests.filter(([x,y])=>x===core&&y==='reload').length===1)throw Error('network fixture');
    return {ok:true,arrayBuffer:async()=>url===core&&opts.cache==='default'?broken:valid};
  }});
  const parse=(...args)=>new GLTFLoader().parseAsync(...args);
  const build=(src,owner,parseAsync=parse)=>{
    const load=new Function('cityAssetBytes','loadCityAssetBytes','window','return '+src+'.loadAsync;')(cache,cache.load,undefined);
    return url=>load.call({owner,path:'',parseAsync},url);
  };
  return {cache,build,requests};
}
test('original actual loader repeats poisoned ready bytes on explicit retry',async()=>{
  const f=fixture();
  try {
    await assert.rejects(f.build(oldHost)(core),SyntaxError);
    await assert.rejects(f.build(oldHost)(core),SyntaxError);
    assert.deepEqual(f.requests,[[core,'default']]);
  } finally {f.cache.clear();}
});
test('actual GLTF JSON parse rejection evicts only exact core bytes; next user attempts coalesce and recover',async()=>{
  const f=fixture();
  try {
    await f.cache.load(other);
    await assert.rejects(f.build(host)(core),SyntaxError);
    assert.equal(f.cache.size,1);
    await assert.rejects(f.cache.load(core),/explicit retry/);
    const [a,b]=await Promise.all([f.build(host)(core),f.build(host)(core)]);
    assert.equal(a.scene.children.length,1);
    assert.equal(b.scene.children.length,1);
    await f.build(host)(core);
    assert.deepEqual(f.requests,[[other,'default'],[core,'default'],[core,'reload']]);
    assert.equal(f.cache.size,2);
  } finally {f.cache.clear();}
});
test('transport failure retains the explicit retry flag, does not auto-download',async()=>{
  const f=fixture(true);
  try{
    await assert.rejects(f.build(host)(core),SyntaxError);
    await assert.rejects(f.build(host)(core),/network fixture/);
    await assert.rejects(f.cache.load(core),/explicit retry/);
    await f.build(host)(core);
    assert.deepEqual(f.requests,[[core,'default'],[core,'reload'],[core,'reload']]);
  } finally {f.cache.clear();}
});
test('non-syntax decode errors and scene cancellation never invalidate bytes',async()=>{
  const f=fixture(),c=new AbortController();
  try{
    await assert.rejects(f.build(host,undefined,async()=>{throw Error('transient decoder failure');})(core),/transient/);
    assert.equal(f.cache.size,1);
    await assert.rejects(f.build(host,c.signal,async()=>{c.abort();throw new SyntaxError('after close');})(core),SyntaxError);
    assert.equal(f.cache.size,1);
    assert.deepEqual(f.requests,[[core,'default']]);
  } finally {f.cache.clear();}
});
test('late invalidation cannot purge a replaced entry; noncore model parse failure does not evict',async()=>{
  const f=fixture();
  try{
    const stale=await f.cache.load(core);
    const fresh=await f.cache.load(core,{reload:true});
    assert.notEqual(stale,fresh);
    assert.equal(f.cache.rejectParsedBytes(core,stale),false);
    assert.equal(await f.cache.load(core),fresh);
    await assert.rejects(f.build(host,undefined,async()=>{throw new SyntaxError('noncore');})(other),SyntaxError);
    assert.equal(await f.cache.load(other),valid);
    assert.deepEqual(f.requests,[[core,'default'],[core,'reload'],[other,'default']]);
  } finally {f.cache.clear();}
});
