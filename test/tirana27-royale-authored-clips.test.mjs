import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Bone,Group,Matrix4,Quaternion} from '../webapp/node_modules/three/build/three.module.js';
import {humanoidBones} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {applyRoyaleAuthoredMotion} from '../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredMotion.mjs';
import {QUATERNIUS_ROYALE_CLIPS as clips} from '../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredClipData.mjs';

const relevant=['spine1','spine2','leftshoulder','rightshoulder','leftarm','rightarm'];
function bindRig(path){
 const bytes=readFileSync(new URL('../webapp/public/assets/tirana-streets/'+path,import.meta.url));
 const g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 const joints=new Set(g.skins.flatMap(s=>s.joints));
 const objects=g.nodes.map((n,i)=>{
  const o=joints.has(i)?new Bone():new Group();
  o.name=n.name??'';
  if(n.matrix)new Matrix4().fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);
  if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.translation)o.position.fromArray(n.translation);
  if(n.scale)o.scale.fromArray(n.scale);
  return o;
 });
 g.nodes.forEach((n,i)=>n.children?.forEach(c=>objects[i].add(objects[c])));
 const root=new Group();root.add(...g.scenes[g.scene??0].nodes.map(i=>objects[i]));root.rotation.y=1.21;root.updateMatrixWorld(true);
 return {root,bones:humanoidBones(root)};
}
test('the imported three CC0 clips have only six authored upper-body rotation tracks',()=>{
 assert.deepEqual(Object.values(clips).map(c=>c.source),['Pistol_Aim_Neutral','Pistol_Idle_Loop','Pistol_Reload']);
 for(const clip of Object.values(clips)){
  assert.deepEqual(Object.keys(clip.tracks).sort(),[...relevant].sort());
  for(const [times,values] of Object.values(clip.tracks)){
   assert.equal(times.length,values.length);
   if(clip.source!=='Pistol_Aim_Neutral')assert.deepEqual(values[0],[0,0,0,1]);
   assert.ok(times.every((t,i)=>i===0||t>times[i-1]));
  }
 }
});
for(const [label,path] of Object.entries({Turi:'players/turi.glb',Operator:'living/operator.glb'})){
 test(`${label}: each clip moves original mapped joints without changing root, position or scale`,()=>{
  const {root,bones}=bindRig(path);
  const candidates=(label==='Operator'?['torso','chest','shoulderl','shoulderr','leftarm','rightarm']:relevant).filter(name=>bones.has(name));
  assert.ok(candidates.length>=3,`${label}: ${candidates}`);
  const q0=new Quaternion(),rootBefore=root.quaternion.clone(),rest=new Map([...bones.values()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()}]));
  const phases=[['idle',0,[.25,.48,.92]],['aim',1,[.25]],['reload',0,[.26,.47,.68]]];
  const angles={};
  for(const [name,aim,times] of phases){
   let motion=0;
   for(const t of times){
    for(const [b,{q}] of rest)b.quaternion.copy(q);
    const input={time:name==='idle'?t:0,aim,reloadPhase:name==='reload'?t:undefined};
    assert.equal(applyRoyaleAuthoredMotion(root,bones,input),candidates.length);
    for(const [bone,before] of rest){
     assert.ok(bone.position.equals(before.p)&&bone.scale.equals(before.s));
     const angle=q0.copy(bone.quaternion).normalize().angleTo(before.q.clone().normalize());
     assert.ok(Number.isFinite(angle)&&angle<=.16001,`${name} ${bone.name}: ${angle}`);
     if(!candidates.some(key=>bones.get(key)===bone))assert.ok(angle<.001,`unexpected motion ${bone.name}`);
     motion=Math.max(motion,angle);
    }
    assert.ok(root.quaternion.equals(rootBefore));
   }
   assert.ok(motion>.0005,`${label} ${name} was static`);
   angles[name]=+motion.toFixed(4);
  }
  assert.equal(Object.keys(angles).length,3);
 });
}
