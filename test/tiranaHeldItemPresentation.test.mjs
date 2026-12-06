import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Bone, Euler, Group, Matrix4, Quaternion, Vector3} from '../webapp/node_modules/three/build/three.module.js';
import {WEAPON_BY_ID} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import {weaponAnchors, weaponHandFrame} from '../webapp/src/games/tiranastreets-november/street-career/weaponPose.mjs';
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
