import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ANDREA_WEST_COURT as A,PEACEFUL_CAST,WEST_COURT_CAST,peacefulCastPreference,westCourtCastSeed,westCourtVisit,guestVisit,guestAllowed,nextPeacefulCast,guestAnchors} from './venueGuestPolicy.mjs';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {NeutralVenueVisit,NeutralVenueGuest,verifyGuestModel} from './NeutralVenueGuest.ts';
const bytes=await readFile('public'+A.url);let fetched=0;
assert.equal(bytes.length,A.bytes);assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex'),A.sha256);
assert.equal(VENUE_GUESTS.length,16);assert.equal(PEACEFUL_CAST.length,13);assert.equal(WEST_COURT_CAST.length,14);assert.ok(!VENUE_GUESTS.some(x=>x.id===A.id));assert.ok(!PEACEFUL_CAST.some(x=>x.id===A.id));
assert.equal(peacefulCastPreference(A.id),A.id);assert.equal(westCourtCastSeed(A.id,37),-1);assert.deepEqual(westCourtVisit(-1),[A]);assert.ok(!guestVisit(-1).some(x=>x.id===A.id));
for(let i=0;i<65536;i++){assert.ok(!westCourtVisit(i).some(x=>x.id===A.id));const n=nextPeacefulCast(i);assert.ok(!westCourtVisit(n.seed).some(x=>x.id===A.id));}
const good={active:true,high:true,hidden:false,solo:true,paused:false,freeRoam:true,player:{health:100,wanted:0,weapon:'punch'},nearDist:12,calm:true};assert.ok(guestAllowed(good));
for(const [k,v] of Object.entries({active:false,high:false,hidden:true,solo:false,paused:true,freeRoam:false,nearDist:24,calm:false}))assert.ok(!guestAllowed({...good,[k]:v}));
for(const player of [{health:0},{wanted:1},{weapon:'other'},{carId:'car'},{aircraftId:'plane'},{input:{fire:true}},{arrest:{}}])assert.ok(!guestAllowed({...good,player:{...good.player,...player}}));
// Actual GLTFLoader geometry/skins. Node supplies decoded size stubs, not a GPU or actual texture decode.
globalThis.self=globalThis;
function imageDim(b){const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b[0]===137&&b[1]===80)return [d.getUint32(16),d.getUint32(20)];if(b[0]===255&&b[1]===216){let i=2;while(i<b.length-10){if(b[i++]!==255)continue;const m=b[i++];const len=d.getUint16(i);if([0xc0,0xc1,0xc2,0xc3].includes(m))return [d.getUint16(i+5),d.getUint16(i+3)];i+=len;}}throw Error('Unexpected image');}
globalThis.createImageBitmap=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());const [width,height]=imageDim(b);return {width,height,close(){}};};
const origFetch=globalThis.fetch;globalThis.fetch=async (url,opts)=>{if(url===A.url){fetched++;return new Response(bytes,{headers:{'content-length':bytes.length}});}return origFetch(url,opts);};
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');assert.ok(verifyGuestModel(gltf.scene,A));assert.ok(!verifyGuestModel(gltf.scene,VENUE_GUESTS[0]));
let meshNum=0,skinNum=0,triangles=0,maxWeightError=0;gltf.scene.traverse(o=>{if(!o.isMesh)return;meshNum++;triangles+=o.geometry.index.count/3;if(o.isSkinnedMesh){skinNum++;const w=o.geometry.attributes.skinWeight.array;for(let j=0;j<w.length;j+=4)maxWeightError=Math.max(maxWeightError,Math.abs(w[j]+w[j+1]+w[j+2]+w[j+3]-1));}});assert.equal(meshNum,13);assert.equal(skinNum,5);assert.equal(triangles,A.triangles);assert.ok(maxWeightError<.002);
const initial=new T.Box3().setFromObject(gltf.scene),initialHeight=initial.max.y-initial.min.y;console.log('actual raw height',initialHeight,'bounds',initial.min.toArray(),initial.max.toArray());
const scene=new T.Scene(),visit=new NeutralVenueVisit(westCourtCastSeed(A.id,42));scene.add(visit.group);assert.deepEqual(visit.ids,[A.id]);assert.equal(visit.count,1);const anchors=guestAnchors({surface:()=>0,clearance:()=>true},()=>0,visit.count);assert.ok(anchors);visit.update(true,anchors,0,false);
const deadline=Date.now()+10000;while(!visit.group.visible&&Date.now()<deadline){await new Promise(r=>setTimeout(r,15));visit.update(true,anchors,0,false);}assert.ok(visit.group.visible,'actual West Court visit loaded');assert.equal(fetched,1);
scene.updateMatrixWorld(true);const box=new T.Box3().setFromObject(visit.group);assert.ok(Math.abs(box.min.y)<.002);assert.ok(Math.abs(box.max.y-A.height)<.002);let head;visit.group.traverse(o=>{assert.equal(o.userData.civicDialogueGuestId,undefined);assert.equal(o.userData.civicDialogueReady,undefined);if(o.isBone&&/Head$/.test(o.name))head=o;});assert.ok(head);const q=head.quaternion.clone();for(let i=0;i<60;i++)visit.update(true,anchors,i/60,false);assert.ok(q.angleTo(head.quaternion)>0);scene.updateMatrixWorld(true);let finite=true;visit.group.traverse(o=>{if(!o.isMesh)return;for(let j=0;j<o.geometry.attributes.position.count;j+=20){const v=o.getVertexPosition(j,new T.Vector3()).applyMatrix4(o.matrixWorld);finite&&=v.toArray().every(Number.isFinite);}});assert.ok(finite);visit.update(false,null,1,false);assert.ok(!visit.group.visible);visit.dispose();assert.equal(scene.children.length,0);
const denied=new NeutralVenueGuest(0,undefined,A,0,'march');denied.update(true,anchors[0],0,false);await new Promise(r=>setTimeout(r,25));assert.ok(!denied.group.visible);assert.equal(fetched,1);denied.dispose();
console.log(JSON.stringify({scope:'actual pinned Three GLTFLoader and exact NeutralVenueVisit entry, browser textures represented by size stubs; no full host/physical S25',meshNum,skinNum,triangles,maxWeightError,initialHeight,normalizedHeight:box.max.y,finite,fetches:fetched,hidden:true,disposed:true,marchRejected:true,voiceExcluded:true},null,2));
