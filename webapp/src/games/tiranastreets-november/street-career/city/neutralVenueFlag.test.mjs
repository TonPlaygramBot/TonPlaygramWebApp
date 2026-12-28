import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createNeutralFlagGeometry,updateNeutralFlagGeometry,createNeutralVenueFlag,FLAG_COLS as C,FLAG_ROWS as R,FLAG_WIDTH as W,FLAG_HEIGHT as H,FLAG_ART,VENUE_FLAG_PROFILES} from './neutralVenueFlag.mjs';
const publicPath=new URL('../../../../../public/',import.meta.url);
test('bounded neutral cloth: official artwork, pinned hoist, 600 smooth samples and calm pose',async()=>{
 const svg=await readFile(new URL('.'+FLAG_ART,publicPath));
 assert.equal(createHash('sha256').update(svg).digest('hex'),'9e00bfa393c4bd5f04b118b981692d998f3c5c4b817f309e03a35b9b4bb4b9ad');
 assert.equal(W/H,1.4);assert.equal(Object.keys(VENUE_FLAG_PROFILES).length,2);
 for(const side of [-1,1]){
  const g=createNeutralFlagGeometry();assert.equal(g.attributes.position.count,425);assert.equal(g.index.count/3,768);
  let prior;
  for(let f=0;f<600;f++){
   updateNeutralFlagGeometry(g,f/60,side,.011,false);
   const a=g.attributes.position.array;
   assert.ok(a.every(Number.isFinite));
   for(let r=0;r<=R;r++)for(let c=0;c<=C;c++){
    const i=(r*(C+1)+c)*3;
    if(c===0){assert.ok(Math.abs(a[i]-side*.011)<1e-7);assert.equal(a[i+2],0);}
    if(c){const p=i-3;assert.ok(Math.hypot(a[i]-a[p],a[i+1]-a[p+1],a[i+2]-a[p+2])/(W/C)<1.012);}
    if(r){const p=i-(C+1)*3;const l=Math.hypot(a[i]-a[p],a[i+1]-a[p+1],a[i+2]-a[p+2])/(H/R);assert.ok(l>.97&&l<1.04);}
    if(prior)assert.ok(60*Math.hypot(a[i]-prior[i],a[i+1]-prior[i+1],a[i+2]-prior[i+2])<.55);
   }
   prior=a.slice();
  }
  updateNeutralFlagGeometry(g,2,side,.011,true);const paused=g.attributes.position.array.slice();updateNeutralFlagGeometry(g,20,side,.011,true);assert.deepEqual(g.attributes.position.array,paused);g.dispose();
 }
});
function radialTriangleDistance(a,b,c,p){
 let min=Infinity,sgn=[];
 for(const [q,r] of [[a,b],[b,c],[c,a]]){
  const x=q.x-p.x,z=q.z-p.z,dx=r.x-q.x,dz=r.z-q.z;
  sgn.push(x*(r.z-p.z)-z*(r.x-p.x));
  const t=T.MathUtils.clamp(-(x*dx+z*dz)/Math.max(1e-20,dx*dx+dz*dz),0,1);
  min=Math.min(min,Math.hypot(x+t*dx,z+t*dz));
 }
 return sgn.every(v=>v>1e-9)||sgn.every(v=>v< -1e-9)?0:min;
}
test('two actual named-source meshes: fitted relaxed hand contact, no shaft penetration, disposal',async()=>{
 // The real pinned GLTFLoader decodes geometry and skin. In Node only raster
 // bitmap dimensions are stubbed; this is not a GPU/browser texture test.
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());assert.equal(b[0],137);const d=new DataView(b.buffer);return {width:d.getUint32(16),height:d.getUint32(20),close(){}};};
 for(const url of Object.keys(VENUE_FLAG_PROFILES)){
  const bytes=await readFile(new URL('.'+url,publicPath));
  const model=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  const group=new T.Group(),normalizer=new T.Group();group.add(normalizer);normalizer.add(model);
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),scale=1.76/size.y;
  normalizer.scale.setScalar(scale);normalizer.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);group.updateMatrixWorld(true);
  const flag=createNeutralVenueFlag(model,group,url,new T.Texture());assert.ok(flag);
  const mesh=model.getObjectByProperty('isSkinnedMesh',true),idx=mesh.geometry.index.array;
  const chest=flag.bones.get('spine1'),chestRest=chest.quaternion.clone();
  for(let f=0;f<90;f++){
   chest.quaternion.copy(chestRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.012*Math.sin(f/60*1.7)));
   assert.ok(flag.update(f/60));group.updateMatrixWorld(true);mesh.skeleton.update();
   const a=flag.hand.getWorldPosition(new T.Vector3()),b=flag.lower.getWorldPosition(new T.Vector3());
   const tangent=a.clone().sub(b).normalize(),axis=new T.Vector3(0,1,0).applyQuaternion(flag.hand.getWorldQuaternion(new T.Quaternion()));
   assert.ok(tangent.angleTo(axis)*180/Math.PI<13);
   if(f%15)continue;
   const p=flag.group.position,vertices=Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld));
   let min=Infinity;
   for(let i=0;i<idx.length;i+=3){
    const a=vertices[idx[i]],b=vertices[idx[i+1]],c=vertices[idx[i+2]];
    if(Math.min(a.y,b.y,c.y)>p.y+1.44||Math.max(a.y,b.y,c.y)<p.y-1.05)continue;
    min=Math.min(min,radialTriangleDistance(a,b,c,p));
   }
   assert.ok(min>=flag.radius,'shaft must not penetrate a body triangle');
   assert.ok(min-flag.radius<.0007,'calibrated hand contact gap must be <=0.7mm');
  }
  assert.equal(createNeutralVenueFlag(model,group,'/other.glb',new T.Texture()),null);
  flag.dispose();assert.equal(group.children.length,1);
 }
});
