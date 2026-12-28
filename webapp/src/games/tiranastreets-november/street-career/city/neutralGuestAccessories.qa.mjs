import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {mountNeutralGuestAccessories} from './neutralGuestAccessories.mjs';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());const d=new DataView(b.buffer);return {width:d.getUint32(16),height:d.getUint32(20),close(){}};};
const cases=[[2,'arben'],[4,'bora'],[6,'iris']];
const report=[];
for(const [i,name] of cases){
 const asset=VENUE_GUESTS[i],bin=await readFile('public'+asset.url);
 assert.equal(createHash('sha256').update(bin).digest('hex'),asset.sha256);
 const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bin).buffer,'');
 let body;scene.traverse(o=>{if(o.isSkinnedMesh)body=o;});
 assert.ok(body);scene.updateMatrixWorld(true);
 const old=[];scene.traverse(o=>{if(o.isBone)old.push([o,o.quaternion.clone()]);});
 assert.equal(mountNeutralGuestAccessories(scene,'not-a-guest'),null);
 const props=mountNeutralGuestAccessories(scene,asset.id);assert.ok(props);
 const posed=new Float32Array(body.geometry.attributes.position.count*3),v=new T.Vector3();
 // Evaluate actual weighted positions, not the rest shape or a bounding box.
 for(let j=0;j<body.geometry.attributes.position.count;j++)body.getVertexPosition(j,v).applyMatrix4(body.matrixWorld).toArray(posed,j*3);
 const bodyGeo=new T.BufferGeometry();bodyGeo.setAttribute('position',new T.BufferAttribute(posed,3));bodyGeo.setIndex(body.geometry.index.clone());
 bodyGeo.computeBoundingSphere();const bodyStatic=new T.Mesh(bodyGeo,new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster(),dir=new T.Vector3(.59011,.41201,.69212).normalize();
 const dump=[];
 for(let k=0;k<61;k++)props.update(k/60,false);scene.updateMatrixWorld(true);
 let meshCount=0,triangles=0,skinInside=0,skinPenetrating=0,maxDepth=0,probeCount=0;
 for(const group of props.groups)group.traverse(o=>{
  if(!o.isMesh)return;meshCount++;
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  const a=o.geometry.attributes.position,points=[];const beforeInside=skinInside,beforePen=skinPenetrating;
  for(let j=0;j<a.count;j++){
   const q=v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);points.push(...q.toArray());
   if(j%Math.max(1,Math.floor(a.count/96)))continue;
   assert.ok(q.toArray().every(Number.isFinite));
   ray.set(q,dir);const hits=ray.intersectObject(bodyStatic,false).filter(h=>h.distance>1e-6);
   const unique=hits.filter((h,ix)=>ix===0||h.distance-hits[ix-1].distance>1e-4);
   probeCount++;
   if(unique.length%2===1){
    skinInside++;const front=unique[0].distance;
    ray.set(q,dir.clone().negate());const reverse=ray.intersectObject(bodyStatic,false).filter(h=>h.distance>1e-6)[0]?.distance??Infinity;
    const depth=Math.min(front,reverse);maxDepth=Math.max(maxDepth,depth);
    if(depth>.004)skinPenetrating++;
   }
  }
  if(skinInside>beforeInside)console.log('INTERSECT',name,o.name,skinInside-beforeInside,skinPenetrating-beforePen);
  dump.push({name:o.name,positions:points,indices:o.geometry.index?Array.from(o.geometry.index.array):null,color:o.material.color.toArray(),roughness:o.material.roughness,metalness:o.material.metalness});
 });
 assert.ok(meshCount<=12&&triangles<=2500);
 assert.equal(skinInside,0,name+' accessory skin-penetration probe');
 const oldPose=[];
 scene.traverse(o=>{if(o.isMesh&&o.name==='Folded red scarf tail'){const p=o.geometry.attributes.position.array;oldPose.push(Array.from(p));}});
 props.update(1,true);
 let q=0;scene.traverse(o=>{if(o.isMesh&&o.name==='Folded red scarf tail'){assert.notDeepEqual(Array.from(o.geometry.attributes.position.array),oldPose[q++]);}});
 assert.equal(q,name==='iris'?2:0);
 if(process.env.PREVIEW_DIR)await writeFile(process.env.PREVIEW_DIR+'/'+name+'-pose.json',JSON.stringify({body:{positions:Array.from(posed),indices:Array.from(body.geometry.index.array),uv:Array.from(body.geometry.attributes.uv.array)},props:dump}));
 let disposed=0;for(const group of props.groups)group.traverse(o=>{if(o.isMesh)o.geometry.addEventListener('dispose',()=>disposed++);});
 props.dispose();props.dispose();assert.equal(disposed,meshCount);
 for(const [bone,rot] of old)assert.ok(bone.quaternion.angleTo(rot)<.002);
 assert.ok(props.groups.every(group=>!group.parent));
 report.push({name,meshCount,triangles,probeCount,skinInside,skinPenetrating,maxDepth});
}
console.log(JSON.stringify(report,null,2));
