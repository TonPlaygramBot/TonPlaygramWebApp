import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {NeutralVenueVisit} from './NeutralVenueGuest.ts';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {guestVisit,guestAnchors,GUEST_ANCHORS,GUEST_PAIRS} from './venueGuestPolicy.mjs';
globalThis.self=globalThis;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const pairIndex=Number(process.env.PAIR??0);
const assets=GUEST_PAIRS[pairIndex];
const seed=VENUE_GUESTS.findIndex(a=>a.id===assets[0].id);
const partnerSeed=VENUE_GUESTS.findIndex(a=>a.id===assets[1].id);
assert.ok(seed>=0&&partnerSeed>=0);
const expectedTris=assets.reduce((sum,a)=>sum+a.triangles,0);
const requests=[];
let gateB;
let releaseB;
let shouldFail=false;
function holdB(){gateB=new Promise(resolve=>releaseB=resolve);}
const files=new Map(await Promise.all(assets.map(async a=>[a.url,await readFile('public'+a.url)])));
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(url,{signal}={})=>{
 if(typeof url!=="string"||!url.startsWith("/assets/"))return nativeFetch(url,{signal});
 requests.push(url);
 if(url===assets[1].url&&gateB)await Promise.race([gateB,new Promise((_,reject)=>signal?.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))]);
 if(shouldFail&&url===assets[1].url)return new Response(null,{status:404});
 const b=files.get(url);
 assert.ok(b);
 return new Response(b,{headers:{'content-length':b.byteLength}});
};
globalThis.createImageBitmap=async blob=>{
 const b=new Uint8Array(await blob.arrayBuffer());
 assert.equal(b[0],137);
 const d=new DataView(b.buffer);
 return {width:d.getUint32(16),height:d.getUint32(20),close(){}};
};
assert.equal(guestVisit(seed).length,2);
assert.equal(guestVisit(partnerSeed).length,2);
assert.equal(guestVisit(2).length,1);
assert.ok(expectedTris<=44000);
assert.ok(assets.reduce((sum,a)=>sum+a.textureMiB,0)<32);
const world={surface:()=>0,clearance:()=>true};
const anchors=guestAnchors(world,()=>0,2);
assert.equal(anchors.length,2);
assert.equal(guestAnchors(world,()=>0,2,a=>a.x===GUEST_ANCHORS[0].x),null);
assert.equal(guestAnchors(world,()=>0,2,a=>a.x===GUEST_ANCHORS[1].x),null);
assert.equal(guestAnchors({...world,clearance:a=>a.x===GUEST_ANCHORS[0].x},()=>0,2),null);
assert.equal(guestAnchors(world,()=>NaN,2),null);
function at(t=0){visit.update(true,anchors,t,false);}
let visit=new NeutralVenueVisit(seed),scene=new T.Scene();scene.add(visit.group);holdB();
visit.update(true,[anchors[0]],0,false);assert.equal(requests.length,0);
visit.update(false,anchors,0,false);assert.equal(requests.length,0);
at();assert.deepEqual(requests,[assets[0].url]);

for(let i=0;i<500&&requests.length<2;i++){
 await sleep(10);at();assert.equal(visit.group.visible,false);
}
assert.deepEqual(requests,assets.map(a=>a.url));
assert.equal(visit.group.children[0].getObjectByProperty('isSkinnedMesh',true).isSkinnedMesh,true);
assert.equal(visit.group.children[1].getObjectByProperty('isSkinnedMesh',true),undefined);
assert.equal(visit.group.visible,false);
releaseB();
for(let i=0;i<500&&!visit.group.visible;i++){await sleep(10);at();}
assert.ok(visit.group.visible);
assert.equal(visit.group.children.length,2);
assert.equal(visit.group.children[0].rotation.y,Math.atan2(anchors[1].x-anchors[0].x,anchors[1].z-anchors[0].z));
assert.equal(visit.group.children[1].rotation.y,Math.atan2(anchors[0].x-anchors[1].x,anchors[0].z-anchors[1].z));
const meshes=visit.group.children.map(g=>g.getObjectByProperty('isSkinnedMesh',true));
assert.notEqual(meshes[0].skeleton,meshes[1].skeleton);
for(const m of meshes){
 assert.equal(m.skeleton.bones.length,22);
 assert.equal(m.material.map.image.width,1536);
 assert.equal(m.material.map.image.height,1536);
 assert.equal(m.material.normalMap.image.width,512);
 assert.equal(m.material.roughnessMap.image.width,512);
 assert.equal(m.material.metalnessMap.image.width,512);
 const w=m.geometry.attributes.skinWeight.array;
 for(let i=0;i<w.length;i+=4)assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<.002);
}
assert.equal(meshes.reduce((sum,m)=>sum+m.geometry.index.count/3,0),expectedTris);
let minGap=Infinity;
for(let i=0;i<120;i++){
 at(i/60);visit.group.updateMatrixWorld(true);
 const boxes=meshes.map(m=>{const box=new T.Box3();for(let j=0;j<m.geometry.attributes.position.count;j++)box.expandByPoint(m.getVertexPosition(j,new T.Vector3()).applyMatrix4(m.matrixWorld));return box;});
 minGap=Math.min(minGap,boxes[0].min.x-boxes[1].max.x);
}
assert.ok(minGap>.9);
visit.update(true,[anchors[0]],0,false);assert.equal(visit.group.visible,false);
at();assert.equal(visit.group.visible,true);
visit.update(false,anchors,0,false);assert.equal(visit.group.visible,false);
visit.dispose();assert.equal(scene.children.length,0);
requests.length=0;shouldFail=true;gateB=undefined;
visit=new NeutralVenueVisit(partnerSeed);scene.add(visit.group);at();
for(let i=0;i<150;i++){await sleep(10);at();assert.equal(visit.group.visible,false);}
assert.deepEqual(requests,assets.map(a=>a.url));
visit.dispose();assert.equal(scene.children.length,0);
console.log(JSON.stringify({triangles:expectedTris,requests,sequence:'A checked before B',failedBHidden:true,minimumActualSkinnedPairGapM:minGap,poses:120,scope:'pinned Three loader with PNG size stub; no GPU or host scene'},null,2));
