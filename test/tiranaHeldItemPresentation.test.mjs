import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Bone, Euler, Group, Matrix4, Quaternion, Vector3} from '../webapp/node_modules/three/build/three.module.js';
import {WEAPON_BY_ID} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import {weaponAnchors, weaponHandFrame, weaponPose} from '../webapp/src/games/tiranastreets-november/street-career/weaponPose.mjs';
import {humanoidBones} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {calibrateHumanoidFist, humanoidPalmPoint, mapTuriHandAnatomy, solveHumanoidGrip} from '../webapp/src/games/tiranastreets-november/street-career/humanoidHands.mjs';
import {cosmeticSocket, seatCosmeticProp, supportHandRelease} from '../webapp/src/games/tiranastreets-november/street-career/heldItemPresentation.mjs';

function turiBindRig() {
  const glb=readFileSync(new URL('../webapp/public/assets/tirana-streets/players/turi.glb',import.meta.url));
  const gltf=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  const joints=new Set(gltf.skins.flatMap(s=>s.joints));
  const nodes=gltf.nodes.map((n,index)=>{
    const o=joints.has(index)?new Bone():new Group();
    o.name=n.name??'';
    if(n.matrix)new Matrix4().fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);
    if(n.rotation)o.quaternion.fromArray(n.rotation);
    if(n.translation)o.position.fromArray(n.translation);
    if(n.scale)o.scale.fromArray(n.scale);
    return o;
  });
  gltf.nodes.forEach((n,i)=>n.children?.forEach(c=>nodes[i].add(nodes[c])));
  const root=new Group();
  root.add(...gltf.scenes[gltf.scene??0].nodes.map(i=>nodes[i]));
  root.updateMatrixWorld(true);
  const bones=mapTuriHandAnatomy(humanoidBones(root));
  return {root,bones};
}

test('held prop contact stays at the measured palm after a visual IK reach correction',()=>{
  const origin=new Vector3(.12,1.52,.34),point={x:.05,y:-.04,z:.09};
  const q=new Quaternion().setFromEuler(new Euler(.18,-.4,.1,'YXZ'));
  const palm=cosmeticSocket(point,q,origin,new Vector3()).add(new Vector3(.02,-.05,.09));
  assert.equal(seatCosmeticProp(origin,point,q,palm,new Vector3()),true);
  assert.ok(cosmeticSocket(point,q,origin,new Vector3()).distanceTo(palm)<1e-12);
  const before=origin.clone();
  assert.equal(seatCosmeticProp(origin,point,q,new Vector3(NaN,0,0),new Vector3()),false);
  assert.equal(seatCosmeticProp(origin,point,q,new Vector3(0,4,0),new Vector3()),false);
  assert.ok(origin.equals(before));
});

test('support hand releases and returns smoothly without a one-frame pose snap',()=>{
  assert.equal(supportHandRelease(0),0);assert.equal(supportHandRelease(1),0);
  assert.equal(supportHandRelease(.5),1);assert.equal(supportHandRelease(NaN),0);
  assert.ok(supportHandRelease(.01)<.001&&supportHandRelease(.99)<.001);
  assert.ok(Math.abs(supportHandRelease(.2)-supportHandRelease(.8))<1e-12);
});

test('Turi original GLB presents a finite hand pose across the supported prop catalogue',()=>{
  const {root,bones}=turiBindRig(),rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
  for(const side of ['left','right']){
    assert.ok(calibrateHumanoidFist(bones,side));
    for(const name of ['thumb','index','middle','ring','pinky'])
      for(let joint=1;joint<=4;joint++)assert.ok(bones.get(side+'hand'+name+joint),side+name+joint);
  }
  const items=[...WEAPON_BY_ID.values()].filter(w=>w.id!=='punch'&&!['equipment','drone','explosive'].includes(w.category));
  assert.ok(items.length>=30);
  for(const w of items){
    for(const [bone,quat] of rest)bone.quaternion.copy(quat);
    root.updateMatrixWorld(true);
    const anchor=weaponAnchors(w.id),rotation=new Quaternion(),scratch=new Vector3();
    const prop=humanoidPalmPoint(bones,'right',new Vector3()).add(new Vector3(0,-.07,-.03))
      .sub(new Vector3(anchor.rightGrip.x,anchor.rightGrip.y,anchor.rightGrip.z));
    for(const side of ['right','left']){
      const frame=weaponHandFrame(w.id,side),socket=side==='right'?anchor.rightGrip:anchor.leftSupport;
      const vec=(a)=>new Vector3(a.x,a.y,a.z);
      assert.ok(solveHumanoidGrip(root,bones,side,cosmeticSocket(socket,rotation,prop,new Vector3()),vec(frame.along),vec(frame.normal),frame.curl),w.id+side);
      const palm=humanoidPalmPoint(bones,side,new Vector3());
      assert.ok(palm.toArray().every(Number.isFinite),w.id+side);
      if(side==='right'){
        assert.ok(seatCosmeticProp(prop,socket,rotation,palm,scratch),w.id);
        assert.ok(cosmeticSocket(socket,rotation,prop,scratch).distanceTo(palm)<1e-8,w.id);
      }
      for(const [name,bone] of bones)if(name.startsWith(side+'hand')){
        assert.ok(bone.quaternion.toArray().every(Number.isFinite),w.id+name);
        assert.ok(Math.abs(bone.quaternion.length()-1)<1e-5,w.id+name);
      }
    }
  }
});

test('bounded support fit reduces gaps in actual game view poses without stretching the rig',t=>{
  const {root,bones}=turiBindRig(), rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
  const basis=({x,y,z})=>new Vector3(x,y,z);
  const items=[...WEAPON_BY_ID.values()].filter(w=>['rifle','marksman','smg','sidearm','shotgun','launcher'].includes(w.category));
  for(const side of ['left','right'])assert.ok(calibrateHumanoidFist(bones,side));
  let total=0, previousLoose=0, fitLoose=0, previousWorst=0, fitWorst=0, rightWorst=0;
  for(const w of items)for(const aim of [true,false])for(const pitch of [-.7,0,.7])for(const wall of [.2,1]){
    total++;
    const situation={y:0,eye:1.6,yaw:0,pitch,aim,wall};
    const pose=weaponPose({x:0,z:0,weapon:w.id},situation),a=pose.anchors;
    const q=new Quaternion().setFromEuler(new Euler(-pose.pitch,Math.PI,0,'YXZ'));
    const limit=w.category==='sidearm'?0:Math.min(.25,a.length*.28);
    const inward=new Vector3(0,0,-1).applyQuaternion(q);
    for(const fitted of [false,true]){
      for(const [bone,quat] of rest)bone.quaternion.copy(quat);
      root.rotation.y=Math.PI;root.updateMatrixWorld(true);
      const origin=basis(pose.origin);
      for(const side of ['right','left']){
        const f=weaponHandFrame(w.id,side), s=side==='right'?a.rightGrip:a.leftSupport;
        const target=cosmeticSocket(s,q,origin,new Vector3());
        const useRail=side==='left'&&fitted&&limit>0;
        assert.ok(solveHumanoidGrip(root,bones,side,target,basis(f.along).applyQuaternion(q),
          basis(f.normal).applyQuaternion(q),f.curl,useRail?{inward,meters:limit}:undefined));
        const palm=humanoidPalmPoint(bones,side,new Vector3());
        if(side==='right'){
          assert.ok(seatCosmeticProp(origin,s,q,palm,new Vector3()));
          rightWorst=Math.max(rightWorst,cosmeticSocket(s,q,origin,new Vector3()).distanceTo(palm));
        }else{
          if(useRail)target.addScaledVector(inward,Math.max(0,Math.min(limit,palm.clone().sub(target).dot(inward))));
          const gap=target.distanceTo(palm);
          if(fitted){fitLoose+=Number(gap>.025);fitWorst=Math.max(fitWorst,gap);}
          else{previousLoose+=Number(gap>.025);previousWorst=Math.max(previousWorst,gap);}
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({total,previousLoose,fitLoose,previousWorst,fitWorst,rightWorst}));
  assert.ok(total>=450&&previousLoose>0);
  assert.ok(fitLoose<=previousLoose*.30, [previousLoose,fitLoose]);
  assert.ok(fitWorst<=previousWorst*.60, [previousWorst,fitWorst]);
  assert.ok(rightWorst<1e-8);
});

test('local Royale walking and sprinting carry the visible model with the authored steps on Turi’s rig', async t=>{
  const {advanceRoyaleAuthoredGait}=await import('../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredGait.mjs');
  const {advanceRoyaleHeldStride}=await import('../webapp/src/games/tiranastreets-november/street-career/royaleHeldMotion.mjs');
  const {root,bones}=turiBindRig(), rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
  const vec=({x,y,z})=>new Vector3(x,y,z);
  let maxContact=0,maxJump=0,maxDisplacement=0;
  for(const {id} of [...WEAPON_BY_ID.values()].filter(w=>['rifle','marksman','smg','sidearm','shotgun'].includes(w.category))){
    let gait, prior;
    const offset=new Vector3(),avatar={x:0,z:0,weapon:id};
    const body={y:0,eye:1.6,yaw:0,pitch:0,aim:false,wall:1};
    let walkPeak=0, sprintPeak=0, stopDistance=0;
    for(let frame=0;frame<210;frame++){
      const speed=frame<70?2:frame<140?10:0;
      gait=advanceRoyaleAuthoredGait(gait,speed,false,speed>8.25,1/60);
      const weight=advanceRoyaleHeldStride(offset,gait,1/60,0,true);
      const displacement=offset.length()*weight;
      if(frame<70)walkPeak=Math.max(displacement,walkPeak);
      else if(frame<140)sprintPeak=Math.max(displacement,sprintPeak);
      if(frame===160)stopDistance=displacement;
      maxDisplacement=Math.max(displacement,maxDisplacement);
      const pose=weaponPose(avatar,body), a=pose.anchors;
      const rotation=new Quaternion().setFromEuler(new Euler(-pose.pitch,Math.PI,0,'YXZ'));
      const origin=vec(pose.origin).addScaledVector(offset.clone().multiply(new Vector3(1,1,-1)),weight);
      for(const [bone,q] of rest)bone.quaternion.copy(q);
      root.rotation.y=Math.PI;root.updateMatrixWorld(true);
      for(const side of ['right','left']){
        const f=weaponHandFrame(id,side), socket=side==='right'?a.rightGrip:a.leftSupport;
        const target=cosmeticSocket(socket,rotation,origin,new Vector3());
        assert.ok(solveHumanoidGrip(root,bones,side,target,vec(f.along).applyQuaternion(rotation),
          vec(f.normal).applyQuaternion(rotation),f.curl),id);
        const palm=humanoidPalmPoint(bones,side,new Vector3());
        assert.ok(palm.toArray().every(Number.isFinite),id);
        if(side==='right'){
          assert.ok(seatCosmeticProp(origin,socket,rotation,palm,new Vector3()),id);
          maxContact=Math.max(maxContact,cosmeticSocket(socket,rotation,origin,new Vector3()).distanceTo(palm));
        }
      }
      if(prior)maxJump=Math.max(maxJump,origin.distanceTo(prior));
      prior=origin;
    }
    assert.ok(walkPeak>.006 && sprintPeak>walkPeak && sprintPeak<.045,[id,walkPeak,sprintPeak]);
    assert.ok(stopDistance<.001,stopDistance);
    assert.equal(advanceRoyaleHeldStride(offset,gait,1/60,1,true),0,'full aim leaves sight alignment unchanged');
    assert.equal(advanceRoyaleHeldStride(offset,gait,1/60,0,false,true),0,'blocked contexts do not apply stride');
    assert.equal(offset.length(),0);
  }
  t.diagnostic(JSON.stringify({maxContact,maxJump,maxDisplacement}));
  assert.ok(maxContact<1e-8 && maxJump<.018,[maxContact,maxJump]);
});
