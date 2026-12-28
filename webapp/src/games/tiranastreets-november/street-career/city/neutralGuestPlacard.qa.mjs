import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {humanoidBones} from '../humanoidRig.mjs';
import {mountNeutralGuestPlacard,NEUTRAL_PLACARD_TEXT} from './neutralGuestPlacard.mjs';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());const d=new DataView(b.buffer);return {width:d.getUint32(16),height:d.getUint32(20),close(){}};};
const source=process.argv[2]||'public/assets/tirana-streets/population/venue-guests/hekuran.glb';
const bin=await readFile(source);assert.equal(createHash('sha256').update(bin).digest('hex'),'a69cd733ffd2ed74bc1170d9394da73324ea0034516d1680ec2ce34e1e09ff79');
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bin).buffer,'');
const bones=humanoidBones(scene);let body;scene.traverse(o=>{if(o.isSkinnedMesh)body=o;});
assert.ok(body);assert.equal(body.skeleton.bones.length,22);
const drawn=[];globalThis.document={createElement(name){assert.equal(name,'canvas');return {width:0,height:0,getContext(){return {fillRect(){},fillText(text){drawn.push(text);}};}};}};
assert.equal(NEUTRAL_PLACARD_TEXT,'MIRATONI LIGJIN');
assert.equal(mountNeutralGuestPlacard(scene,'venue-guest-3'),null);
const placard=mountNeutralGuestPlacard(scene,'venue-guest-8');
assert.ok(placard&&placard.group.parent===bones.get('spine1'));
assert.deepEqual(drawn,['MIRATONI','LIGJIN']);
const chest=bones.get('spine1'),head=bones.get('head'),chestRest=chest.quaternion.clone(),headRest=head.quaternion.clone();
const v=new T.Vector3(),ray=new T.Raycaster(),dir=new T.Vector3(.59011,.41201,.69212).normalize();
let samples=0,inside=0,maxDepth=0,meshCount=0,triangles=0;
placard.group.traverse(o=>{if(o.isMesh){meshCount++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
const report=[];
for(const phase of [0,.6,1.6,2.4,3.6,4.8]){
 chest.quaternion.copy(chestRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.012*Math.sin(phase*1.7)));
 head.quaternion.copy(headRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.035*Math.sin(phase)));
 placard.update(phase,false);scene.updateMatrixWorld(true);
 const posed=new Float32Array(body.geometry.attributes.position.count*3);
 for(let j=0;j<body.geometry.attributes.position.count;j++)body.getVertexPosition(j,v).applyMatrix4(body.matrixWorld).toArray(posed,j*3);
 const bg=new T.BufferGeometry();bg.setAttribute('position',new T.BufferAttribute(posed,3));bg.setIndex(body.geometry.index.clone());bg.computeBoundingSphere();
 const staticBody=new T.Mesh(bg,new T.MeshBasicMaterial({side:T.DoubleSide}));const dump=[];
 let phaseInside=0;
 placard.group.traverse(o=>{
  if(!o.isMesh)return;
  const a=o.geometry.attributes.position,points=[];let localInside=0;
  for(let j=0;j<a.count;j++){
   const q=v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);points.push(...q.toArray());assert.ok(q.toArray().every(Number.isFinite));
   if(j%Math.max(1,Math.floor(a.count/128)))continue;
   ray.set(q,dir);const hits=ray.intersectObject(staticBody,false).filter(h=>h.distance>1e-6),unique=hits.filter((h,ix)=>ix===0||h.distance-hits[ix-1].distance>1e-4);samples++;
   if(unique.length%2===1){
    inside++;phaseInside++;localInside++;
    ray.set(q,dir.clone().negate());const reverse=ray.intersectObject(staticBody,false).filter(h=>h.distance>1e-6)[0]?.distance??Infinity;
    maxDepth=Math.max(maxDepth,Math.min(unique[0].distance,reverse));
   }
  }
  if(localInside)console.log('INTERSECT',phase,o.name,localInside);
  dump.push({name:o.name,positions:points,indices:o.geometry.index?Array.from(o.geometry.index.array):null,uv:o.geometry.attributes.uv?Array.from(o.geometry.attributes.uv.array):null,color:o.material.color.toArray(),roughness:o.material.roughness,metalness:o.material.metalness});
 });
 report.push({phase,inside:phaseInside});
 if(phase===.6&&process.env.PREVIEW_DIR)await writeFile(process.env.PREVIEW_DIR+'/hekuran-placard.json',JSON.stringify({body:{positions:Array.from(posed),indices:Array.from(body.geometry.index.array),uv:Array.from(body.geometry.attributes.uv.array)},props:dump}));
 bg.dispose();staticBody.material.dispose();
}
placard.update(100,true);const panel=placard.group.getObjectByName('Placard suspended from top edge');assert.equal(panel.rotation.x,0);
let disposed=0,textureDisposed=false;placard.group.traverse(o=>{if(o.isMesh){o.geometry.addEventListener('dispose',()=>disposed++);if(o.material.map)o.material.map.addEventListener('dispose',()=>textureDisposed=true);}});
placard.dispose();placard.dispose();assert.equal(disposed,meshCount);assert.ok(textureDisposed&&!placard.group.parent);
console.log(JSON.stringify({meshCount,triangles,samples,inside,maxDepth,report},null,2));
assert.equal(inside,0,'placard must remain outside the skin');
