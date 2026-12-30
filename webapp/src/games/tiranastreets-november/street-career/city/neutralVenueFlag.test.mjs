import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createNeutralFlagGeometry,updateNeutralFlagGeometry,createNeutralVenueFlag,FLAG_COLS as C,FLAG_ROWS as R,FLAG_WIDTH as W,FLAG_HEIGHT as H,FLAG_ART,BACA_BANNER_ART,VENUE_FLAG_PROFILES,ANI_PLACARD,aniPlacardCanvas} from './neutralVenueFlag.mjs';
const publicPath=new URL('../../../../../public/',import.meta.url);
test('bounded neutral cloth: official artwork, pinned hoist, 600 smooth samples and calm pose',async()=>{
 const svg=await readFile(new URL('.'+FLAG_ART,publicPath));
 assert.equal(createHash('sha256').update(svg).digest('hex'),'9e00bfa393c4bd5f04b118b981692d998f3c5c4b817f309e03a35b9b4bb4b9ad');
 assert.equal(W/H,1.4);assert.equal(Object.keys(VENUE_FLAG_PROFILES).length,4);
 const flags=Object.entries(VENUE_FLAG_PROFILES).filter(([,p])=>p.twoHandWave);
 assert.deepEqual(flags.map(([url])=>url.split('/').pop()).sort(),['agron.glb','arben.glb','baca.glb']);
 for(const [url,p] of flags){
  assert.equal(p.side,'right');assert.equal(p.support.side,'left');
  assert.equal(p.direction,1,'front-facing artwork');
  assert.equal(p.art??FLAG_ART,url.endsWith('/baca.glb')?BACA_BANNER_ART:FLAG_ART);
  assert.equal(p.cloth.width,url.endsWith('/arben.glb')?W:2.10);
 }
 const banner=await readFile(new URL('.'+BACA_BANNER_ART,publicPath));
 assert.equal(createHash('sha256').update(banner).digest('hex'),'367fe6ea9ebcb75caedb3953395fa994f83a497277dffa1ccb3b882f48764789');
 assert.equal(banner.readUInt32BE(16),1536);assert.equal(banner.readUInt32BE(20),1024);
 for(const spec of [{width:W,height:H,top:1.44},...Object.values(VENUE_FLAG_PROFILES).filter(v=>v.cloth).map(v=>v.cloth)])for(const side of [-1,1]){
  const g=createNeutralFlagGeometry(spec);assert.equal(g.attributes.position.count,425);assert.equal(g.index.count/3,768);
  let prior;
  for(let f=0;f<600;f++){
   updateNeutralFlagGeometry(g,f/60,side,.011,false,spec);
   const a=g.attributes.position.array;
   assert.ok(a.every(Number.isFinite));
   for(let r=0;r<=R;r++)for(let c=0;c<=C;c++){
    const i=(r*(C+1)+c)*3;
    if(c===0){assert.ok(Math.abs(a[i]-side*.011)<1e-7);assert.equal(a[i+2],0);}
    if(c){const p=i-3;assert.ok(Math.hypot(a[i]-a[p],a[i+1]-a[p+1],a[i+2]-a[p+2])/(spec.width/C)<1.012);}
    if(r){const p=i-(C+1)*3;const l=Math.hypot(a[i]-a[p],a[i+1]-a[p+1],a[i+2]-a[p+2])/(spec.height/R);assert.ok(l>.97&&l<1.04);}
    if(prior)assert.ok(60*Math.hypot(a[i]-prior[i],a[i+1]-prior[i+1],a[i+2]-prior[i+2])<.72);
   }
   prior=a.slice();
  }
  updateNeutralFlagGeometry(g,2,side,.011,true,spec);const paused=g.attributes.position.array.slice();updateNeutralFlagGeometry(g,20,side,.011,true,spec);assert.deepEqual(g.attributes.position.array,paused);g.dispose();
 }
});
test('both loose folds and full extension retain the authored edge length and repeat across frame rates',()=>{
 for(const {cloth:spec,radius} of Object.values(VENUE_FLAG_PROFILES).filter(p=>p.twoHandWave)){
  const g=createNeutralFlagGeometry(spec),a=g.attributes.position.array;
  const ends=[];
  for(const fps of [30,60,120]){
   for(let frame=0;frame<=fps*8;frame++){
    updateNeutralFlagGeometry(g,frame/fps,1,radius,false,spec);
    if(frame===0)assert.ok(a[3*C]>.95*spec.width);
    if(frame%fps)continue;
    let length=0;
    for(let i=3;i<=C*3;i+=3)length+=Math.hypot(a[i]-a[i-3],a[i+1]-a[i-2],a[i+2]-a[i-1]);
    assert.ok(Math.abs(length-spec.width)<.00001);
    for(let i=0;i<a.length;i+=3)assert.ok(g.boundingSphere.containsPoint(new T.Vector3().fromArray(a,i)));
   }
   assert.ok(a[3*C]<.45*spec.width && a[1]-a[3*C+1]>.3*spec.width);
   ends.push(a.slice());
  }
  assert.deepEqual(ends[0],ends[1]);assert.deepEqual(ends[1],ends[2]);
  updateNeutralFlagGeometry(g,15,1,radius,false,spec);
  assert.ok(a[3*C]>.90*spec.width);
  g.dispose();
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
test('two vertical sign columns are exact, legible and separate',()=>{
 const calls=[],ctx={fillRect(){},fillText(letter,x,y,w){calls.push({letter,x,y,w});}};
 const canvas={getContext:()=>ctx};assert.equal(aniPlacardCanvas(canvas),canvas);
 assert.deepEqual(ANI_PLACARD.text,['DORËHIQU','RESIGN']);
 assert.equal(canvas.width,512);assert.equal(canvas.height,1280);
 assert.equal(calls.filter(c=>c.x===128).map(c=>c.letter).join(''),'DORËHIQU');
 assert.equal(calls.filter(c=>c.x===384).map(c=>c.letter).join(''),'RESIGN');
});
test('four exact guest meshes: reachable coupled hand contact, no shaft/board penetration, motion and disposal',async()=>{
 // The real pinned GLTFLoader decodes geometry and skin. Node raster bitmap
 // dimensions are stubbed; these are isolated mesh tests, not actual browser FPS.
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
  const skinWeight=mesh.geometry.attributes.skinWeight.array,skinIndex=mesh.geometry.attributes.skinIndex.array;
  const skinIDs=[mesh.skeleton.bones.indexOf(flag.hand),flag.support?mesh.skeleton.bones.indexOf(flag.support.hand):-1];
  const owns=(i,k)=>[0,1,2,3].reduce((sum,j)=>sum+(skinIndex[4*i+j]===k?skinWeight[4*i+j]:0),0)>.3;
  let yMin=Infinity,yMax=-Infinity,tilt=0;
  const grips=[new T.Box3(),new T.Box3()],tipRange=new T.Box3(),contactLimit=flag.radius+.0007;
  const vertices=Array.from({length:mesh.geometry.attributes.position.count},()=>new T.Vector3());
  for(let f=0;f<180;f++){
   const time=f/15;
   const marching=flag.profile.twoHandWave&&f>=90;
   if(marching){
    group.position.set(12+time,.1,-29);group.rotation.y=time;
    flag.release();
   }
   const lean=marching?.07:.012*Math.sin(time*1.7);
   chest.quaternion.copy(chestRest).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),lean));
   assert.ok(flag.update(time),url+' reachable frame '+f);group.updateMatrixWorld(true);mesh.skeleton.update();
   if(flag.profile.twoHandWave){
    const upper=flag.hand.localToWorld(flag.profileGrip.clone());
    const lower=flag.support.hand.localToWorld(flag.support.grip.clone());
    grips[0].expandByPoint(group.worldToLocal(upper));grips[1].expandByPoint(group.worldToLocal(lower));
    assert.ok(Math.abs(upper.distanceTo(lower)-.18*scale)<.001,url+' fixed palm spacing');
    const halfLength=flag.rod.geometry.parameters.height/2;
    const base=group.worldToLocal(flag.rod.localToWorld(new T.Vector3(0,-halfLength,0)));
    const tip=group.worldToLocal(flag.rod.localToWorld(new T.Vector3(0,halfLength,0)));
    const tail=base.distanceTo(lower);
    assert.ok(tail>.10&&tail<.14,url+' lower palm near base of pole');
    assert.ok(tip.y>3.4&&tip.y<3.9,url+' elevated hoist');
    tipRange.expandByPoint(tip);
   }
   for(const state of [flag,flag.support].filter(Boolean)){
    const a=state.hand.getWorldPosition(new T.Vector3()),b=state.lower.getWorldPosition(new T.Vector3());
    const tangent=a.clone().sub(b).normalize(),axis=new T.Vector3(0,1,0).applyQuaternion(state.hand.getWorldQuaternion(new T.Quaternion()));
    assert.ok(tangent.angleTo(axis)*180/Math.PI<28,url+' wrist bound');
   }
   yMin=Math.min(yMin,flag.group.position.y);yMax=Math.max(yMax,flag.group.position.y);tilt=Math.max(tilt,Math.abs(flag.group.rotation.z));
   if(f%3)continue;
   const toPole=flag.group.matrixWorld.clone().invert().multiply(mesh.matrixWorld),origin=new T.Vector3();
   for(let i=0;i<vertices.length;i++)mesh.getVertexPosition(i,vertices[i]).applyMatrix4(toPole);
   let min=Infinity,handMin=[Infinity,Infinity],boardBroadPhase=0;
   for(let i=0;i<idx.length;i+=3){
    const a=vertices[idx[i]],b=vertices[idx[i+1]],c=vertices[idx[i+2]];
    if(Math.min(a.y,b.y,c.y)>flag.poleTop||Math.max(a.y,b.y,c.y)<flag.poleBottom)continue;
    if(flag.profile.placard){
     const q=flag.boardBack.position;
     if(Math.min(a.x,b.x,c.x)<=q.x+.24&&Math.max(a.x,b.x,c.x)>=q.x-.24&&Math.min(a.y,b.y,c.y)<=q.y+.6&&Math.max(a.y,b.y,c.y)>=q.y-.6&&Math.min(a.z,b.z,c.z)<=q.z+.009&&Math.max(a.z,b.z,c.z)>=q.z-.006)boardBroadPhase++;
    }
    // Only triangles in this box can touch the pole or fall within the grip tolerance.
    if(Math.min(a.x,b.x,c.x)>contactLimit||Math.max(a.x,b.x,c.x)<-contactLimit||
       Math.min(a.z,b.z,c.z)>contactLimit||Math.max(a.z,b.z,c.z)<-contactLimit)continue;
    const d=radialTriangleDistance(a,b,c,origin);min=Math.min(min,d);
    for(let k=0;k<2;k++)if(skinIDs[k]>=0&&[idx[i],idx[i+1],idx[i+2]].some(j=>owns(j,skinIDs[k])))handMin[k]=Math.min(handMin[k],d);
   }
   assert.ok(min>=flag.radius,url+' shaft must not penetrate a body triangle');
   for(let k=0;k<2;k++)if(skinIDs[k]>=0)assert.ok(handMin[k]<contactLimit,url+' calibrated palm contact gap');
   assert.equal(boardBroadPhase,0,url+' board/bounds separation');
  }
  if(flag.profile.placard)assert.ok(yMax-yMin>.09&&yMax-yMin<.12,'periodic two-hand lift');
  if(flag.profile.twoHandWave){
   assert.ok(tilt>.08&&tilt<.086,'two-hand pole swing');
   assert.ok(grips[0].getSize(new T.Vector3()).x>.09&&grips[1].getSize(new T.Vector3()).x>.06,'both palms sway');
   assert.ok(tipRange.getSize(new T.Vector3()).x>.44,'pole tip moves with the hands');
   flag.release();assert.equal(flag.group.visible,false);
   for(const state of [flag,flag.support])for(const joint of ['upper','lower','hand']){
    assert.deepEqual(state[joint].quaternion.toArray(),state[joint+'Rest'].toArray(),url+' release '+joint);
   }
  }
  assert.ok(flag.update(4,true));const at=flag.group.position.clone(),rot=flag.group.quaternion.clone();
  assert.ok(flag.update(27,true));assert.ok(at.distanceTo(flag.group.position)<1e-8);assert.ok(rot.angleTo(flag.group.quaternion)<1e-6);
  assert.equal(createNeutralVenueFlag(model,group,'/other.glb',new T.Texture()),null);
  flag.dispose();assert.equal(group.children.length,1);
 }
});
