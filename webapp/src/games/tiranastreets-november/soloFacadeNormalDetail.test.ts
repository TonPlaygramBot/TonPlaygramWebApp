import {it} from 'vitest';
import assert from 'node:assert/strict';
import * as T from 'three';
import {requestSoloFacadeNormalDetail,retireSoloFacadeNormalDetail} from './soloFacadeNormalDetail';
import {loadSoloFacadeTextures} from './soloFacadeTextures';
function context(){const color=new T.Texture(),worldTextures=new Set<T.Texture>([color]);color.repeat.setScalar(5/2.09);color.wrapS=color.wrapT=T.RepeatWrapping;const materials=[new T.MeshStandardMaterial({map:color}),new T.MeshStandardMaterial({map:color}),new T.MeshStandardMaterial()];materials[0].normalScale.set(.7,.9);return{color,materials,worldTextures,maxAnisotropy:8,enabled:()=>true,isDisposed:()=>false};}
const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
function source(w=512,h=512){const t=new T.Texture({width:w,height:h});let retired=0;t.addEventListener('dispose',()=>retired++);return{t,count:()=>retired};}
it('the optional matching scan stays linear, shares the exact photo UVs and retires cleanly',async()=>{const o=context(),s=source();assert.equal(await requestSoloFacadeNormalDetail({...o,load:async()=>s.t}),true);assert.equal(o.worldTextures.size,2);assert.equal(o.materials[0].normalMap,s.t);assert.equal(o.materials[1].normalMap,s.t);assert.equal(o.materials[2].normalMap,null);assert.equal(s.t.colorSpace,T.NoColorSpace);assert.deepEqual(s.t.repeat.toArray(),o.color.repeat.toArray());retireSoloFacadeNormalDetail(o.materials,o.worldTextures);assert.deepEqual(o.materials[0].normalScale.toArray(),[.7,.9]);assert.equal(s.count(),1);assert.equal(o.worldTextures.size,1);});
it('unsupported, incorrect image size or a changed color never hide the existing materials',async()=>{
 const no=context();let calls=0;assert.equal(await requestSoloFacadeNormalDetail({...no,enabled:()=>false,load:async()=>{calls++;return source().t}}),false);assert.equal(calls,0);
 const bad=context(),s=source(256,256);assert.equal(await requestSoloFacadeNormalDetail({...bad,load:async()=>s.t}),false);assert.equal(s.count(),1);assert.equal(bad.worldTextures.size,1);
 const changed=context(),late=source();assert.equal(await requestSoloFacadeNormalDetail({...changed,load:async()=>{changed.materials.forEach(m=>m.map=null);return late.t}}),false);assert.equal(late.count(),1);
});
it('abort disposes a late result without attaching it',async()=>{const o=context(),s=source(),ctrl=new AbortController();let done!:(value:T.Texture)=>void;const p=requestSoloFacadeNormalDetail({...o,signal:ctrl.signal,load:()=>new Promise(resolve=>done=resolve)});await wait();ctrl.abort();assert.equal(await p,false);done(s.t);await wait();assert.equal(s.count(),1);assert.equal(o.worldTextures.size,1);assert.ok(o.materials.every(m=>m.normalMap===null));});
it('the ordinary photo slot alone receives the matching normal without delaying opening',async()=>{const materials=Array.from({length:8},()=>new T.MeshStandardMaterial());materials[6].userData.tiranaSoloFacadeOwner=true;const textures=new Set<T.Texture>();let finish!:(value:T.Texture)=>void;const s=source();await loadSoloFacadeTextures({materials,worldTextures:textures,maxAnisotropy:4,isDisposed:()=>false,load:async()=>new T.Texture(),normalDetail:{enabled:()=>true,load:()=>new Promise(resolve=>finish=resolve)}});assert.equal(textures.size,4);assert.ok(materials.every(m=>m.normalMap===null));finish(s.t);await wait();assert.equal(textures.size,5);assert.equal(materials[6].normalMap,s.t);assert.equal(materials[1].normalMap,null);});


it('white stucco shares one distinct matching map across only owned slots, with tile retirement unchanged',async()=>{
 const materials=Array.from({length:8},()=>new T.MeshStandardMaterial());
 for(const i of [0,1,2,3,5,6,7])materials[i].userData.tiranaSoloFacadeOwner=true;
 const textures=new Set<T.Texture>();const tile=source(),stucco=source(),urls:string[]=[];
 await loadSoloFacadeTextures({materials,worldTextures:textures,maxAnisotropy:4,isDisposed:()=>false,load:async()=>new T.Texture(),normalDetail:{enabled:()=>true,load:async(url)=>{urls.push(url);return url.includes('stucco')?stucco.t:tile.t}}});
 await wait();
 assert.deepEqual(urls.sort(),['/assets/tirana-streets/environment/solo-concrete-tile-normal-512.webp','/assets/tirana-streets/environment/solo-white-stucco-normal-512.webp']);
 assert.equal(textures.size,6);
 for(const i of [0,1,2,4,5])assert.equal(materials[i].normalMap,null);
 assert.equal(materials[6].normalMap,tile.t);
 for(const i of [3,7]){assert.equal(materials[i].normalMap,stucco.t);assert.deepEqual(stucco.t.repeat.toArray(),materials[i].map!.repeat.toArray());}
 retireSoloFacadeNormalDetail(materials,textures);
 assert.equal(textures.size,4);assert.equal(stucco.count(),1);assert.equal(tile.count(),1);
 assert.ok(materials.every(m=>m.normalMap===null));
});
it('the white stucco request rejects a late changed preference or a nonmatching owner',async()=>{
 const o=context(),t=source();let enabled=true;let resolve!:(map:T.Texture)=>void;
 const ready=requestSoloFacadeNormalDetail({...o,surface:'stucco',enabled:()=>enabled,load:()=>new Promise(done=>resolve=done)});
 await wait();enabled=false;resolve(t.t);assert.equal(await ready,false);assert.equal(t.count(),1);assert.equal(o.worldTextures.size,1);
});

it('matching Preconcrete scan is confined to the existing owned slot 2 and retains the generic central-relief owner',async()=>{
 const materials=Array.from({length:8},()=>new T.MeshStandardMaterial()),textures=new Set<T.Texture>();
 for(const i of [0,2,5]){materials[i].userData.tiranaSoloFacadeOwner=true;materials[i].userData.centralRelief=true;}
 materials[2].normalScale.set(.62,.71);const scan=source(),urls:string[]=[];
 await loadSoloFacadeTextures({materials,worldTextures:textures,maxAnisotropy:4,isDisposed:()=>false,load:async()=>new T.Texture(),normalDetail:{enabled:()=>true,load:async url=>{urls.push(url);return scan.t}}});
 await wait();assert.deepEqual(urls,['/assets/tirana-streets/environment/solo-preconcrete-wall-001-normal-512.webp']);
 assert.equal(textures.size,5);assert.equal(materials[2].normalMap,scan.t);
 for(const i of [0,1,3,4,5,6,7])assert.equal(materials[i].normalMap,null);
 assert.equal(materials[2].map,materials[0].map);assert.equal(materials[2].map,materials[5].map);
 assert.deepEqual(scan.t.repeat.toArray(),[5/4,5/4]);assert.equal(scan.t.colorSpace,T.NoColorSpace);
 assert.deepEqual(materials[2].normalScale.toArray(),[.2,.2]);
 assert.equal(materials[2].userData.centralRelief,true);
 retireSoloFacadeNormalDetail(materials,textures);assert.equal(scan.count(),1);assert.equal(textures.size,4);
 assert.deepEqual(materials[2].normalScale.toArray(),[.62,.71]);assert.ok(materials.every(m=>m.normalMap===null));
});
it('Preconcrete scan is not requested for a missing real owner, missing generic shader, or disabled High gate',async()=>{
 for(const [owned,marked,enabled] of [[false,true,true],[true,false,true],[true,true,false]]){
 const materials=Array.from({length:8},()=>new T.MeshStandardMaterial()),textures=new Set<T.Texture>();
 materials[2].userData.tiranaSoloFacadeOwner=owned;materials[2].userData.centralRelief=marked;let calls=0;
 await loadSoloFacadeTextures({materials,worldTextures:textures,maxAnisotropy:4,isDisposed:()=>false,load:async()=>new T.Texture(),normalDetail:{enabled:()=>enabled,load:async()=>{calls++;return source().t}}});
 await wait();assert.equal(calls,0);assert.equal(textures.size,4);assert.ok(materials.every(m=>m.normalMap===null));
 }
});
