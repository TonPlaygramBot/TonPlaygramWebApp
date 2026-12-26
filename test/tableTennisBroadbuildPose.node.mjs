import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {build} from 'esbuild';
const {outputFiles}=await build({stdin:{contents:`export * as T from 'three';export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'; export * as anim from './animation';export * as eng from './engine';export * as eq from '../shared/racketEquipment';export {SCENE_SCALE} from './camera';export {calibrateHandRig} from '../chess/anatomicalHand'; export {DETAILED_TT_FIT,CASUAL_WOMAN_TT_FIT,BROADBUILD_TT_FIT,CASUAL_CITIZEN_TT_FIT} from './detailedLocalActor.mjs';`,resolveDir:new URL('../webapp/src/games/tabletennis/',import.meta.url).pathname},bundle:true,write:false,platform:'node',format:'esm'});
const {T,GLTFLoader,anim,eng,eq,SCENE_SCALE,DETAILED_TT_FIT,CASUAL_WOMAN_TT_FIT,BROADBUILD_TT_FIT,CASUAL_CITIZEN_TT_FIT,calibrateHandRig}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent=class{};
// The same measured contact and motion thresholds apply independently to every exact model.
for(const [name,bytes,sha,fit] of [
 ['neutral-detail-athletic-ac27945a.glb',7753584,'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6',DETAILED_TT_FIT],
 ['neutral-detail-female-7540d6ed.glb',8044904,'7540d6edaeeaab70f3e263db8f7503d3c9a91a4001cf8782a0155567013d0a8a',CASUAL_WOMAN_TT_FIT],
 ['neutral-detail-broadbuild-195a4aac.glb',7567576,'195a4aac10ec159a8ecda7bb7855ae86f27ebcdc5de087e32c80e084dcb2dcf4',BROADBUILD_TT_FIT],
 ['neutral-detail-male-ab894360.glb',7974196,'ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0',CASUAL_CITIZEN_TT_FIT]
]){
const b=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/'+name,import.meta.url));assert.equal(b.length,bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),sha);
const {scene:model}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
const stage=new T.Group(), root=new T.Group(),paddle=eq.createTableTennisPaddle();stage.add(root,paddle);
const box=new T.Box3().setFromObject(model),height=box.max.y-box.min.y;model.scale.multiplyScalar(SCENE_SCALE.playerHeight/height);model.position.y=-box.min.y*SCENE_SCALE.playerHeight/height;root.add(model);root.updateWorldMatrix(true,true);
const female=fit===CASUAL_WOMAN_TT_FIT;
const rig=anim.bindHuman(model,true,fit,female,!female);assert.ok(rig.left&&rig.right&&rig.grip&&rig.stance&&rig.detailedSoles);
for(const {chain,points} of rig.detailedSoles){
  const side=chain.hand.name.match(/Left|Right/)[0];
  for(const {mesh,index} of points){
    const {skinIndex,skinWeight}=mesh.geometry.attributes;
    let owned=0;
    for(let k=0;k<4;k++){
      const bone=mesh.skeleton.bones[skinIndex.array[index*4+k]];
      if(bone.name.includes(side)) owned+=skinWeight.array[index*4+k];
    }
    assert.ok(owned>.5, name+' sole belongs to '+side+' ankle');
  }
}
const v=new T.Vector3(),cp=new T.Vector3(),normal=new T.Vector3(),tmp=new T.Vector3();
const meshes=[],right=[],left=[],shirts=[],names=['Thumb','Index','Middle','Ring','Pinky'],pads=Object.fromEntries(names.map(d=>[d,[]])),groups=Object.fromEntries(names.map(d=>[d,[]])),palm=[];
const handRig={rightHand:rig.bones.rightHand};for(const d of names){let bone=rig.bones.rightHand.children.find(b=>b.isBone&&b.name.toLowerCase().includes(d.toLowerCase()));handRig['right'+d]=[];while(bone?.isBone&&handRig['right'+d].length<3){handRig['right'+d].push(bone);bone=bone.children.find(b=>b.isBone);}}
const hp=calibrateHandRig(handRig).right,wrQ=rig.bones.rightHand.getWorldQuaternion(new T.Quaternion()),inward=hp.inward.clone().applyQuaternion(wrQ),radial=hp.radial.clone().applyQuaternion(wrQ);
model.traverse(m=>{if(!m.isSkinnedMesh)return;meshes.push(m);if(/casualsuit/i.test(m.name))shirts.push(m);const a=m.geometry.attributes;
for(let j=0;j<a.position.count;j++){let rw=0,lw=0;const ds=Object.fromEntries(names.map(d=>[d,[0,0,0]]));for(let k=0;k<4;k++){const name=m.skeleton.bones[a.skinIndex.array[j*4+k]]?.name??'',w=a.skinWeight.array[j*4+k];if(/RightHand/i.test(name))rw+=w;if(/LeftHand/i.test(name))lw+=w;const ma=name.match(/RightHand(Thumb|Index|Middle|Ring|Pinky)([123])/i);if(ma){const d=names.find(n=>n.toLowerCase()===ma[1].toLowerCase());ds[d][+ma[2]-1]+=w;}}if(rw>.55){right.push([m,j]);const d=names.reduce((best,n)=>ds[n].reduce((a,b)=>a+b,0)>ds[best].reduce((a,b)=>a+b,0)?n:best,names[0]),w=ds[d].reduce((a,b)=>a+b,0),section=ds[d].indexOf(Math.max(...ds[d]));if(w>.5){groups[d].push([m,j]);const normal=new T.Vector3().fromBufferAttribute(a.normal,j).applyNormalMatrix(new T.Matrix3().getNormalMatrix(m.matrixWorld));if(section===2&&normal.dot(d==='Thumb'?radial.clone().negate():inward)>.15)pads[d].push([m,j]);}else palm.push([m,j]);}if(lw>.55)left.push([m,j]);}});
assert.ok(shirts.length&&right.length&&left.length);
const triangles=[];
for(const m of paddle.children){const p=m.geometry.attributes.position,idx=m.geometry.index;const list=[];for(let i=0;i<idx.count;i+=3){const tri=new T.Triangle(...[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,idx.getX(i+j))));if(tri.getArea()>1e-10)list.push(tri);}triangles.push({m,list});}
function nearest(q,list){let best=Infinity,sign=1;for(const tri of list){tri.closestPointToPoint(q,cp);const d=cp.distanceToSquared(q);if(d<best){best=d;sign=Math.sign(tmp.copy(q).sub(cp).dot(tri.getNormal(normal)));}}return sign*Math.sqrt(best);}
function paddleDistance(q){return Math.min(...triangles.map(({m,list})=>nearest(m.worldToLocal(q.clone()),list)));}
function pos(r){return r[0].getVertexPosition(r[1],new T.Vector3()).applyMatrix4(r[0].matrixWorld);}
function fastProfile(m,axis,plane,sides){const rows=new Map(),p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);let k=Math.round(v[axis]*1e6)/1e6,row=rows.get(k)??[0,0];row[0]=Math.max(row[0],Math.abs(v[plane[0]]));row[1]=Math.max(row[1],Math.abs(v[plane[1]]));rows.set(k,row);}
const rr=[...rows].sort((a,b)=>a[0]-b[0]),normals=Array.from({length:sides},(_,i)=>[Math.cos((i+.5)*Math.PI*2/sides),Math.sin((i+.5)*Math.PI*2/sides)]),cos=Math.cos(Math.PI/sides);
return function(q){q=m.worldToLocal(q.clone());const lo=rr[0][0],hi=rr.at(-1)[0],h=T.MathUtils.clamp(q[axis],lo,hi),k=Math.max(1,rr.findIndex(a=>a[0]>=h)),a=rr[k-1],b=rr[k],t=(h-a[0])/(b[0]-a[0]),r1=T.MathUtils.lerp(a[1][0],b[1][0],t),r2=T.MathUtils.lerp(a[1][1],b[1][1],t);let d=-Infinity;for(const [x,y] of normals){const px=x/Math.max(r1,1e-9),py=y/Math.max(r2,1e-9);d=Math.max(d,(q[plane[0]]*px+q[plane[1]]*py-cos)/Math.hypot(px,py));}return Math.max(d,lo-q[axis],q[axis]-hi);};}
const f1=fastProfile(paddle.children[0],'z',['x','y'],36),f2=fastProfile(paddle.children[1],'y',['x','z'],16);
const fast=q=>Math.min(f1(q),f2(q));

const out={pads:Object.fromEntries(names.map(d=>[d,{minNear:Infinity,maxPen:0,minGap:Infinity}])),frames:0,holds:0,shirtClearance:Infinity,minHandGap:Infinity,maxHandGap:-Infinity,maxRightPen:0,minRacketGap:Infinity,soleMin:Infinity,finite:0,actions:new Set(),phases:new Set(),maxLeftWristJump:0,leftPen:0};
for(const seat of [0,1]){const s=eng.createMatch({ai:false,seed:12345,firstServer:seat});rig.femaleFreeArm.prior=undefined;rig.femaleFreeArm.priorTime=undefined;let yaw=eng.side(seat,s)>0?Math.PI:0,lastTime=0,lastSide=eng.side(seat,s),previous;
for(let i=0;i<900;i++){
if(i>20&&i%10===0){eng.setInput(s,seat,{...eng.neutralInput(),swing:i+1,shot:['drive','topspin','backspin'][Math.floor(i/120)%3],power:.7,aim:Math.sin(i/80)*.5});eng.setInput(s,1-seat,{...eng.neutralInput(),swing:i+1,shot:'topspin',power:.65,aim:Math.cos(i/80)*.5});}
eng.advance(s,1/60);
const snap=JSON.stringify(s),p=s.players[seat],sign=eng.side(seat,s),dt=T.MathUtils.clamp(s.time-lastTime,0,.1),baseYaw=sign>0?Math.PI:0;
if(lastSide!==sign||s.time<lastTime){yaw=baseYaw;lastSide=sign;}
let target=Math.atan2(s.ball.x-p.x,s.ball.z-p.z),turn=T.MathUtils.euclideanModulo(target-baseYaw+Math.PI,Math.PI*2)-Math.PI;target=baseYaw+T.MathUtils.clamp(turn,-.65,.65);turn=T.MathUtils.euclideanModulo(target-yaw+Math.PI,Math.PI*2)-Math.PI;yaw+=turn*(1-Math.exp(-10*dt));lastTime=s.time;
stage.rotation.y=eng.side(seat,s)<0?Math.PI:0;stage.updateWorldMatrix(true,false);root.position.set(p.x,0,p.z);root.rotation.y=yaw;
const pose=anim.humanPose(s,seat,yaw);anim.applyHumanPose(rig,pose,stage,root,paddle);stage.updateMatrixWorld(true);assert.equal(JSON.stringify(s),snap);
out.actions.add(pose.action);out.phases.add(s.phase);
const wrist=root.worldToLocal(rig.bones.leftHand.getWorldPosition(new T.Vector3()));if(previous)out.maxLeftWristJump=Math.max(out.maxLeftWristJump,wrist.distanceTo(previous)*1000);previous=wrist;
for(const sole of rig.detailedSoles)for(const {mesh,index} of sole.points){mesh.getVertexPosition(index,v).applyMatrix4(mesh.matrixWorld);out.soleMin=Math.min(out.soleMin,v.y*1000);}
if(i%30===0){
const cache=new Map();
function gripDistance([mesh,index]){
  if(!cache.has(mesh))cache.set(mesh,new Map());
  const points=cache.get(mesh);
  if(!points.has(index))points.set(index,paddleDistance(pos([mesh,index])));
  return points.get(index);
}
for(const r of left)out.leftPen=Math.max(out.leftPen,-fast(pos(r))*1000);for(const d of names){let near=0,pen=0,gap=Infinity;for(const r of groups[d])pen=Math.max(pen,-gripDistance(r)*1000);for(const r of pads[d]){const v=Math.abs(gripDistance(r))*1000;gap=Math.min(gap,v);if(v<4)near++;}out.pads[d].minNear=Math.min(out.pads[d].minNear,near);out.pads[d].maxPen=Math.max(out.pads[d].maxPen,pen);out.pads[d].minGap=Math.min(out.pads[d].minGap,gap);}let near=Infinity;for(const r of right){const d=gripDistance(r);out.maxRightPen=Math.max(out.maxRightPen,-d*1000);near=Math.min(near,Math.abs(d)*1000);}out.minRacketGap=Math.min(out.minRacketGap,near);
for(const m of meshes)for(let j=0;j<m.geometry.attributes.position.count;j++){m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);assert.ok(Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z));out.finite++;}}
if(s.phase==='serve'&&s.score.server===seat){const ball=stage.localToWorld(new T.Vector3(s.ball.x,s.ball.y,s.ball.z));let gap=Infinity;
for(const m of shirts){const pts=[];for(let j=0;j<m.geometry.attributes.position.count;j++)pts.push(m.getVertexPosition(j,new T.Vector3()).applyMatrix4(m.matrixWorld));const idx=m.geometry.index,list=[];for(let j=0;j<idx.count;j+=3){let t=new T.Triangle(...[0,1,2].map(k=>pts[idx.getX(j+k)]));if(t.getArea()>1e-10)list.push(t);}gap=Math.min(gap,nearest(ball,list)*1000);}
out.shirtClearance=Math.min(out.shirtClearance,gap);
let held=Infinity;for(const r of left)held=Math.min(held,(pos(r).distanceTo(ball)-.02)*1000);
out.minHandGap=Math.min(out.minHandGap,held);out.maxHandGap=Math.max(out.maxHandGap,held);out.holds++;
}
out.frames++;
}}
out.actions=[...out.actions];out.phases=[...out.phases];console.log(JSON.stringify({name,...out}));

assert.equal(out.frames,1800);assert.ok(out.holds>0);assert.ok(out.shirtClearance>=20,'ball sphere clear of shirt');assert.ok(out.minHandGap>=-2&&out.maxHandGap<=5,'held ball near palm');assert.ok(out.maxRightPen<=.5,'paddle penetration below 0.5mm');assert.ok(out.leftPen<=.5,'left hand not in paddle');assert.ok(out.soleMin>=-2,'sole floor');assert.ok(out.maxLeftWristJump<100,'wrist continuity');for(const d of names)assert.ok(out.pads[d].minNear>=3,'every distal pad touches');
}
