import * as T from 'three';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {humanoidBones} from '../humanoidRig.mjs';
import {mountNeutralGuestAccessories} from './neutralGuestAccessories.mjs';
import {mountNeutralIrisWardrobe} from './neutralIrisWardrobe.mjs';
globalThis.self=globalThis;globalThis.createImageBitmap=async b=>{const a=new Uint8Array(await b.arrayBuffer()),d=new DataView(a.buffer);return {width:d.getUint32(16),height:d.getUint32(20),close(){}};};
const src=process.argv[2]||'public/assets/tirana-streets/population/venue-guests/iris.glb';
const bin=await readFile(src);assert.equal(createHash('sha256').update(bin).digest('hex'),'2f4cbaadc70a04e922cb3555880dca330330295ea9f206575d5288c2f06a59cf');
if(process.argv[3]){
 const old=await readFile(process.argv[3]);
 const parse=b=>{const n=b.readUInt32LE(12);return {json:JSON.parse(b.subarray(20,20+n)),data:b.subarray(28+n)};};
 const a=parse(old),b=parse(bin);
 for(const key of ['nodes','skins','meshes','accessors','materials'])assert.deepEqual(a.json[key],b.json[key],key);
 const tex=a.json.images[1].bufferView;
 for(let i=0;i<a.json.bufferViews.length;i++){if(i===tex)continue;const x=a.json.bufferViews[i],y=b.json.bufferViews[i];assert.deepEqual(a.data.subarray(x.byteOffset||0,(x.byteOffset||0)+x.byteLength),b.data.subarray(y.byteOffset||0,(y.byteOffset||0)+y.byteLength));}
}
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bin).buffer,'');
let body;scene.traverse(o=>{if(o.isSkinnedMesh)body=o;});assert.ok(body&&body.skeleton.bones.length===22);
const bones=humanoidBones(scene);const chest=bones.get('spine1'),head=bones.get('head'),chestRest=chest.quaternion.clone(),headRest=head.quaternion.clone();
assert.equal(mountNeutralIrisWardrobe(scene,'venue-guest-3'),null);
const props=mountNeutralGuestAccessories(scene,'venue-guest-7');assert.ok(props);
const wardrobe=mountNeutralIrisWardrobe(scene,'venue-guest-7');assert.ok(wardrobe&&wardrobe.sleeve.skeleton===body.skeleton);
const sleeve=wardrobe.sleeve;const ws=sleeve.geometry.attributes.skinWeight.array;
for(let i=0;i<ws.length;i+=4)assert.ok(Math.abs(ws[i]+ws[i+1]+ws[i+2]+ws[i+3]-1)<.001);
const v=new T.Vector3(),dir=new T.Vector3(.59011,.41201,.69212).normalize(),ray=new T.Raycaster();
const wardrobeMeshes=new Set([sleeve]);wardrobe.glasses.traverse(o=>{if(o.isMesh)wardrobeMeshes.add(o);});
const report=[];let sampleTotal=0,insideTotal=0,deepTotal=0,wardrobeInside=0,wardrobeDeep=0;
for(const phase of [0,.6,1.6,2.4,3.6,4.8]){
 chest.quaternion.copy(chestRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.012*Math.sin(phase*1.7)));
 head.quaternion.copy(headRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.035*Math.sin(phase)));
 props.update(phase,false);scene.updateMatrixWorld(true);
 const pos=new Float32Array(body.geometry.attributes.position.count*3);
 for(let j=0;j<body.geometry.attributes.position.count;j++)body.getVertexPosition(j,v).applyMatrix4(body.matrixWorld).toArray(pos,j*3);
 const bg=new T.BufferGeometry();bg.setAttribute('position',new T.BufferAttribute(pos,3));bg.setIndex(body.geometry.index.clone());bg.computeBoundingSphere();
 const staticBody=new T.Mesh(bg,new T.MeshBasicMaterial({side:T.DoubleSide}));const dump=[];
 let probes=0,inside=0,deep=0,maxDepth=0;
 scene.traverse(o=>{if(!o.isMesh||o===body)return;
  const a=o.geometry.attributes.position,points=[];let hitsInside=0,hitsDeep=0;
  for(let j=0;j<a.count;j++){
   const q=(o.isSkinnedMesh?o.getVertexPosition(j,v):v.fromBufferAttribute(a,j)).applyMatrix4(o.matrixWorld);points.push(...q.toArray());assert.ok(q.toArray().every(Number.isFinite));
   if(j%Math.max(1,Math.floor(a.count/100)))continue;
   ray.set(q,dir);const hits=ray.intersectObject(staticBody,false).filter(h=>h.distance>1e-6),unique=hits.filter((h,ix)=>ix===0||h.distance-hits[ix-1].distance>1e-4);probes++;
   if(unique.length%2){inside++;hitsInside++;ray.set(q,dir.clone().negate());const inv=ray.intersectObject(staticBody,false).filter(h=>h.distance>1e-6)[0]?.distance??Infinity;const dep=Math.min(unique[0].distance,inv);maxDepth=Math.max(maxDepth,dep);if(dep>.003){hitsDeep++;deep++;}}
  }
  if(wardrobeMeshes.has(o)){wardrobeInside+=hitsInside;wardrobeDeep+=hitsDeep;}
  if(hitsInside)console.log('OVERLAP',phase,o.name,hitsInside,hitsDeep);
  dump.push({name:o.name,positions:points,indices:o.geometry.index?Array.from(o.geometry.index.array):null,color:o.material.color.toArray(),vertexColor:o.geometry.attributes.color?Array.from(o.geometry.attributes.color.array):null,roughness:o.material.roughness,metalness:o.material.metalness,opacity:o.material.opacity});
 });
 bg.dispose();staticBody.material.dispose();
 sampleTotal+=probes;insideTotal+=inside;deepTotal+=deep;report.push({phase,probes,inside,deep,maxDepth});
 if(phase===.6&&process.env.PREVIEW_DIR)await writeFile(process.env.PREVIEW_DIR+'/iris-pose.json',JSON.stringify({body:{positions:Array.from(pos),indices:Array.from(body.geometry.index.array),uv:Array.from(body.geometry.attributes.uv.array)},props:dump}));
}
wardrobe.dispose();wardrobe.dispose();props.dispose();assert.ok(!sleeve.parent&&!wardrobe.glasses.parent);
console.log(JSON.stringify({sleeveTriangles:sleeve.geometry.index.count/3,sampleTotal,insideTotal,deepTotal,wardrobeInside,wardrobeDeep,report},null,2));
assert.equal(wardrobeInside,0,'no tested wardrobe overlap');
