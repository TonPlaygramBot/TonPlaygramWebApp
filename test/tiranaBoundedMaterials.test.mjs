import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {stripTypeScriptTypes} from 'node:module';
const data=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const moduleFolder=new URL('../webapp/src/games/tirana-environment/',import.meta.url);
const textureFixture=data(`
export const RepeatWrapping=1,SRGBColorSpace='display';
export class Texture {
 repeat={x:1,y:1,setScalar(n){this.x=this.y=n;return this;}};
 constructor(){this.source={data:undefined};this.disposals=0;globalThis.__surface.textures.push(this);}
 get image(){return this.source.data;}
 set image(x){this.source.data=x;}
 dispose(){this.disposals++;}
}
export class TextureLoader {
 load(url,on,_,err){const tex=new Texture();globalThis.__surface.loaders.set(url,{tex,on,err});return tex;}
}
export class MeshStandardMaterial {
 constructor(){this.userData={};this.normalScale={set(){}};this.map=null;this.normalMap=null;this.roughnessMap=null;this.disposals=0;this.updates=0;}
 set needsUpdate(v){if(v)this.updates++;}
 dispose(){this.disposals++;}
}
`);
const core=new URL('deferredSurfaceFinish.mjs',moduleFolder);
const timedFixture=data(`
import {deferredSurfaceFinish as source} from '${core.href}';
export const deferredSurfaceFinish=(n,commit,complete)=>source(n,commit,complete,{
 schedule(fn){const key=Symbol();globalThis.__surface.timers.set(key,fn);return key;},
 unschedule(key){globalThis.__surface.timers.delete(key);}
});
`);
const orig=(await readFile(new URL('EnvironmentMaterials.ts',moduleFolder),'utf8'))
 .replace("'./grassSurface'", JSON.stringify(data('export function grassSurface(){}')))
 .replace("'./deferredSurfaceFinish.mjs'",JSON.stringify(timedFixture))
 .replace("'three'",JSON.stringify(textureFixture));
const {EnvironmentMaterials}=await import(data(stripTypeScriptTypes(orig,{mode:'transform'})));
function start(){
 const f=globalThis.__surface={loaders:new Map(),textures:[],timers:new Map()};
 const name=(asset,suffix)=>'/assets/tirana-streets/environment/'+asset+'-'+suffix+'.jpg';
 const loader=(asset,slot)=>f.loaders.get(name(asset,slot));
 const loaded=(asset,slot)=>{const s=loader(asset,slot);s.tex.image={decoded:true};s.on();};
 const failed=(asset,slot)=>loader(asset,slot).err();
 const tick=()=>{for(const [id,fn] of [...f.timers]){f.timers.delete(id);fn();}};
 return {...f,loader,loaded,failed,tick};
}
test('original class waits for a real decode; stalled normal cannot hold decoded albedo',()=>{
 const f=start(), e=new EnvironmentMaterials(true,true),m=e.create('audited-building','base');
 assert.equal(m.map,null);assert.equal(m.normalMap,null);
 f.loaded('audited-building','diff');
 assert.equal(m.map,null);assert.equal(m.normalMap,null);
 const initial=m.updates;
 assert.ok(f.textures.every(t=>t.repeat.x===1&&t.repeat.y===1));
 f.tick();assert.ok(m.map?.image?.decoded, "decoded albedo must bind despite the pending normal callback");assert.equal(m.normalMap,null);assert.equal(m.updates,initial+1);
 f.loaded('audited-building','nor_gl');f.failed('audited-building','rough');
 assert.ok(m.normalMap.image.decoded);assert.equal(m.roughnessMap,null);
 assert.equal(m.updates,initial+2);
 e.dispose();
 assert.ok(f.textures.every(t=>t.disposals===1));
});
test('stale reapplication and repeated disposal never bind or dispose late textures twice',()=>{
 const f=start(),e=new EnvironmentMaterials(true,true),m=e.create('first-await','base');
 f.loaded('first-await','diff');
 assert.equal(f.timers.size,1);
 e.apply(m,'second-await');assert.equal(f.timers.size,0);f.tick();
 assert.equal(m.map,null);
 f.loaded('second-await','diff');assert.equal(f.timers.size,1);
 e.dispose();e.dispose();assert.equal(f.timers.size,0);
 for(const asset of ['first-await','second-await'])for(const s of ['nor_gl','rough'])f.loaded(asset,s);
 assert.equal(m.map,null);assert.equal(m.normalMap,null);
 assert.ok(f.textures.every(t=>t.disposals===1));assert.equal(m.disposals,1);
});
