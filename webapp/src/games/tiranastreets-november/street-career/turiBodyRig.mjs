import {canonicalHumanoidBone} from './humanoidRig.mjs';
import {mapTuriHandAnatomy} from './humanoidHands.mjs';

const chains=[['hips','spine','spine1','spine2','neck','head']];
for(const side of ['left','right']){
  const chain=(...parts)=>parts.map(part=>side+part);
  chains.push(['spine2',...chain('shoulder','arm','forearm','hand')]);
  chains.push(['hips',...chain('upleg','leg','foot','toebase')]);
  for(const finger of ['thumb','index','middle','ring','pinky']){
    chains.push(chain('hand',...['1','2','3','4'].map(segment=>'hand'+finger+segment)));
  }
}
function descendsFrom(bone,ancestor){
  for(let parent=bone.parent;parent;parent=parent.parent)if(parent===ancestor)return true;
  return false;
}

/** Resolve from one actual skin, never stitch together similarly named bones
 * from separate hierarchies. Slots are aliases, not renames of clip targets. */
export function resolveTuriBodyRig(root){
  let result, largest=0;
  const candidates=new Map();
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const indices=mesh.geometry.getAttribute('skinIndex');
    const weights=mesh.geometry.getAttribute('skinWeight');
    if(!indices?.count||weights?.count!==indices.count)return;
    const joints=mesh.skeleton.bones;
    const key=joints.find(joint=>canonicalHumanoidBone(joint.name)==='hips');
    if(!key)return;
    const entry=candidates.get(key);
    if(!entry||indices.count>entry.count)candidates.set(key,{joints,count:indices.count});
  });
  for(const {joints,count} of candidates.values()){
    if(count<=largest)continue;
    const named=new Map(),duplicates=new Set();
    for(const bone of joints){
      const name=canonicalHumanoidBone(bone.name);
      if(named.has(name))duplicates.add(name);
      else named.set(name,bone);
    }
    if(chains.some(chain=>chain.some(name=>duplicates.has(name))))continue;
    if(!chains.every(chain=>chain.every((name,i)=>{
      const bone=named.get(name);
      return bone&&(!i||descendsFrom(bone,named.get(chain[i-1])));
    })))continue;
    result=mapTuriHandAnatomy(named);
    largest=count;
  }
  return result;
}
