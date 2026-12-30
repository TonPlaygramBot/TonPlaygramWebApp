import * as T from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {humanoidBones} from '../humanoidRig.mjs';
import {mountNeutralGuestPlacard,NEUTRAL_PLACARD_TEXT} from './neutralGuestPlacard.mjs';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());const d=new DataView(b.buffer);return {width:d.getUint32(16),height:d.getUint32(20),close(){}};};
const source=process.argv[2]||new URL('../../../../../public/assets/tirana-streets/population/venue-guests/hekuran.glb',import.meta.url);
const bin=await readFile(source);assert.equal(createHash('sha256').update(bin).digest('hex'),'a69cd733ffd2ed74bc1170d9394da73324ea0034516d1680ec2ce34e1e09ff79');
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bin).buffer,'');
const bones=humanoidBones(scene);let body;scene.traverse(o=>{if(o.isSkinnedMesh)body=o;});
assert.ok(body);assert.equal(body.skeleton.bones.length,22);
const drawn=[];globalThis.document={createElement(name){assert.equal(name,'canvas');return {width:0,height:0,getContext(){return {fillRect(){},fillText(text){drawn.push(text);}};}};}};
assert.equal(NEUTRAL_PLACARD_TEXT,'MIRATONI LIGJIN');
assert.equal(mountNeutralGuestPlacard(scene,'venue-guest-3'),null);
const actor=new T.Group();
actor.position.set(15,2,-7);actor.rotation.y=1.2;actor.scale.setScalar(.93);actor.add(scene);
const placard=mountNeutralGuestPlacard(scene,'venue-guest-8');
actor.updateMatrixWorld(true);
const relative=scene.matrixWorld.clone().invert().multiply(placard.group.matrixWorld);
const identity=new T.Matrix4();
assert.ok(relative.elements.every((x,i)=>Math.abs(x-identity.elements[i])<1e-6),'preserve authored pose under transformed parent');
actor.remove(scene);
scene.updateMatrixWorld(true);
assert.ok(placard&&placard.group.parent===bones.get('spine1'));
assert.deepEqual(drawn,['MIRATONI','LIGJIN']);
const chest=bones.get('spine1'),head=bones.get('head'),chestRest=chest.quaternion.clone(),headRest=head.quaternion.clone();
const v=new T.Vector3(),ray=new T.Raycaster(),dir=new T.Vector3(.59011,.41201,.69212).normalize();
let samples=0,inside=0,maxDepth=0,meshCount=0,triangles=0;
placard.group.traverse(o=>{if(o.isMesh){meshCount++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
assert.ok(meshCount<=4 && triangles<=1700);
const panel=placard.group.getObjectByName('Placard suspended from top edge');
const printed=panel.getObjectByName('Printed green '+NEUTRAL_PLACARD_TEXT);
assert.ok(printed.material.map.isCanvasTexture);
const {position,normal,uv}=printed.geometry.attributes;
printed.geometry.computeBoundingBox();
const box=printed.geometry.boundingBox;
const textArea=new T.Box2();
for(let i=0;i<position.count;i++){
 if(normal.getZ(i)>.999)textArea.expandByPoint(new T.Vector2().fromBufferAttribute(uv,i));
 else assert.equal(uv.getX(i)+uv.getY(i),0,'back and edges remain blank');
}
assert.ok(textArea.min.length()<1e-5&&textArea.max.distanceTo(new T.Vector2(1,1))<1e-5);
const report=[];
const posed=new Float32Array(body.geometry.attributes.position.count*3);
const bg=new T.BufferGeometry();bg.setAttribute('position',new T.BufferAttribute(posed,3));bg.setIndex(body.geometry.index.clone());
const staticBody=new T.Mesh(bg,new T.MeshBasicMaterial({side:T.DoubleSide}));
staticBody.raycast=acceleratedRaycast;
const back=dir.clone().negate();
function crossings(q,direction){
 ray.set(q,direction);
 return ray.intersectObject(staticBody,false).filter((hit,i,hits)=>i===0||hit.distance-hits[i-1].distance>1e-7);
}
for(const phase of [0,.6,1.6,2.4,3.6,4.8,5,6,7]){
 const march=phase>=5;
 chest.quaternion.copy(chestRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),march?[.07,.24,.34][phase-5]:.012*Math.sin(phase*1.7)));
 head.quaternion.copy(headRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),(march?.16:.035)*Math.sin(phase)));
 placard.update(phase,phase===7);scene.updateMatrixWorld(true);
 if(phase>=6)assert.ok(panel.rotation.x<-.05,'lean clearance');
 const toBoard=printed.matrixWorld.clone().invert();
 for(let j=0;j<body.geometry.attributes.position.count;j++)body.getVertexPosition(j,v).applyMatrix4(body.matrixWorld).toArray(posed,j*3);
 // The board's silhouette alone misses the centre of its large flat faces.
 let clearance=Infinity;
 for(let j=0;j<posed.length;j+=3){
  v.fromArray(posed,j).applyMatrix4(toBoard);
  if(v.x>=box.min.x&&v.x<=box.max.x&&v.y>=box.min.y&&v.y<=box.max.y)clearance=Math.min(clearance,box.min.z-v.z);
 }
 assert.ok(clearance>.002,'shirt clears the whole board in phase '+phase+' by '+clearance);
 if(bg.boundsTree)bg.boundsTree.refit();else bg.boundsTree=new MeshBVH(bg,{indirect:true});
 const dump=[];
 let phaseInside=0;
 placard.group.traverse(o=>{
  if(!o.isMesh)return;
  const a=o.geometry.attributes.position,points=[];let localInside=0;
  // A triangle test covers the gaps between individual vertex probes.
  o.geometry.boundsTree??=new MeshBVH(o.geometry,{indirect:true});
  assert.equal(bg.boundsTree.intersectsGeometry(o.geometry,o.matrixWorld),false,o.name+' intersects the skin at phase '+phase);
  for(let j=0;j<a.count;j++){
   const q=v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);points.push(...q.toArray());assert.ok(q.toArray().every(Number.isFinite));
   // Both directions have odd parity inside a closed surface. At a seam,
   // one direction alone can mistake a pair of nearly coincident triangles.
   samples++;
   const forward=crossings(q,dir);
   if(forward.length%2===0)continue;
   const reverse=crossings(q,back);
   if(reverse.length%2===1){
    inside++;phaseInside++;localInside++;
    maxDepth=Math.max(maxDepth,Math.min(forward[0].distance,reverse[0].distance));
   }
  }
  if(localInside)console.log('INTERSECT',phase,o.name,localInside);
  dump.push({name:o.name,positions:points,indices:o.geometry.index?Array.from(o.geometry.index.array):null,uv:o.geometry.attributes.uv?Array.from(o.geometry.attributes.uv.array):null,color:o.material.color.toArray(),roughness:o.material.roughness,metalness:o.material.metalness});
 });
 report.push({phase,inside:phaseInside,clearanceMm:Math.round(clearance*1000)});
 if(phase===.6&&process.env.PREVIEW_DIR)await writeFile(process.env.PREVIEW_DIR+'/hekuran-placard.json',JSON.stringify({body:{positions:Array.from(posed),indices:Array.from(body.geometry.index.array),uv:Array.from(body.geometry.attributes.uv.array)},props:dump}));
}
bg.dispose();staticBody.material.dispose();
chest.quaternion.copy(chestRest);
placard.update(100,true);assert.equal(panel.rotation.x,0);
placard.update(.6,false);assert.ok(panel.rotation.x>0);
placard.update(NaN,false);assert.equal(panel.rotation.x,0);
let disposed=0,textureDisposed=false;placard.group.traverse(o=>{if(o.isMesh){o.geometry.addEventListener('dispose',()=>disposed++);if(o.material.map)o.material.map.addEventListener('dispose',()=>textureDisposed=true);}});
placard.dispose();placard.dispose();assert.equal(disposed,meshCount);assert.ok(textureDisposed&&!placard.group.parent);
console.log(JSON.stringify({meshCount,triangles,samples,inside,maxDepth,report},null,2));
assert.equal(inside,0,'placard must remain outside the skin');
