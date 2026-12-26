import {Matrix4,Quaternion,Vector3,PropertyBinding} from 'three';
import {createAnatomicalProfile} from './humanPoseConstraints.mjs';
const finite=n=>Number.isFinite(n);
const finiteQ=q=>q&&[q.x,q.y,q.z,q.w].every(finite)&&q.lengthSq()>.99&&q.lengthSq()<1.01;
const finiteV=v=>v&&[v.x,v.y,v.z].every(finite);
const close=(a,b,tol=2e-5)=>finite(a)&&finite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b));
const vectorMatches=(v,a,tol=2e-5)=>Array.isArray(a)&&a.length===3&&close(v.x,a[0],tol)&&close(v.y,a[1],tol)&&close(v.z,a[2],tol);
const orientationMatches=(q,a,tol=2e-6)=>Array.isArray(a)&&a.length===4&&finiteQ(q)&&a.every(finite)&&1-Math.abs(q.dot(new Quaternion(...a).normalize()))<=tol;
const reject=reason=>{throw Error('Verified human rig: '+reason);};
/** Scene-owned binding. The caller must have verified the exact source GLB
 * bytes before parsing; validating the decoded hierarchy/bind is an additional
 * gate, never a substitute for byte provenance. No global cache or mutation.
 * Single-source skin profiles only; imported skin instances may share the
 * same exact bone objects, not different hierarchies. */
export function bindVerifiedHumanRig(model,manifest,verifiedAssetSha){
 if(!model?.isObject3D||!manifest||manifest.skinCount!==1||!/^([a-f0-9]{64})$/.test(verifiedAssetSha??'')||manifest.sha256!==verifiedAssetSha)return reject('source receipt mismatch');
 if(!Array.isArray(manifest.bones)||!Number.isInteger(manifest.jointCount)||manifest.jointCount!==manifest.bones.length)return reject('joint receipt mismatch');
 const skeletons=new Set();model.traverse(object=>{if(object.isSkinnedMesh)skeletons.add(object.skeleton);});
 if(!skeletons.size)return reject('no decoded skin');
 const canonical=[...skeletons][0],n=manifest.jointCount,jointsByIndex=new Map(),bySemantic=new Map();
 if(canonical.bones.length!==n||canonical.boneInverses.length!==n||new Set(canonical.bones).size!==n)return reject('decoded joint count/order mismatch');
 for(const entry of manifest.bones){
  if(!Number.isInteger(entry.jointIndex)||entry.jointIndex<0||entry.jointIndex>=n||jointsByIndex.has(entry.jointIndex)||bySemantic.has(entry.semantic))return reject('duplicate/invalid receipt joint');
  jointsByIndex.set(entry.jointIndex,entry);bySemantic.set(entry.semantic,canonical.bones[entry.jointIndex]);
 }
 for(const skeleton of skeletons){
  if(skeleton.bones.length!==n||skeleton.boneInverses.length!==n||skeleton.bones.some((b,i)=>b!==canonical.bones[i]))return reject('different decoded skin hierarchy');
 }
 model.updateMatrixWorld(true);
 const mappedBones=new Set(canonical.bones),byBone=new Map();
 for(let i=0;i<n;i++){
  const bone=canonical.bones[i],entry=jointsByIndex.get(i);
  const expectedName=PropertyBinding.sanitizeNodeName(entry.sourceName);
  if(!bone?.isBone||(bone.name!==entry.sourceName&&bone.name!==expectedName))return reject('joint name/order '+entry.semantic);
  if(entry.parent===null?mappedBones.has(bone.parent):bone.parent!==bySemantic.get(entry.parent))return reject('joint parent '+entry.semantic);
  const children=bone.children.filter(b=>mappedBones.has(b)).map(b=>jointsByIndex.get(canonical.bones.indexOf(b))?.semantic).sort();
  if(!Array.isArray(entry.children)||children.join('|')!==[...entry.children].sort().join('|'))return reject('joint children '+entry.semantic);
  if(!vectorMatches(bone.position,entry.localTranslation)||!vectorMatches(bone.scale,entry.localScale)||!orientationMatches(bone.quaternion,entry.localRotation))return reject('local bind '+entry.semantic);
  const worldPos=new Vector3(),worldQ=new Quaternion(),worldScale=new Vector3();bone.matrixWorld.decompose(worldPos,worldQ,worldScale);
  const r=entry.bindWorldRotation;if(!Array.isArray(r)||r.length!==3||r.some(row=>!Array.isArray(row)||row.length!==3||!row.every(finite)))return reject('world bind receipt '+entry.semantic);
  const expectedWorldQ=new Quaternion().setFromRotationMatrix(new Matrix4().set(...r[0],0,...r[1],0,...r[2],0,0,0,0,1));
  if(!vectorMatches(worldPos,entry.bindWorldPosition,4e-5)||1-Math.abs(worldQ.dot(expectedWorldQ.normalize()))>2e-6)return reject('world bind '+entry.semantic);
  const inverse=entry.inverseBindMatrix;
  if(!Array.isArray(inverse)||inverse.length!==4||inverse.some(row=>!Array.isArray(row)||row.length!==4))return reject('inverse bind receipt '+entry.semantic);
  for(const skeleton of skeletons){const actual=skeleton.boneInverses[i].elements;for(let row=0;row<4;row++)for(let col=0;col<4;col++)if(!close(actual[col*4+row],inverse[row][col],4e-5))return reject('inverse bind '+entry.semantic);}
 }
 const profile=createAnatomicalProfile(manifest);
 for(const [semantic,bone] of bySemantic){const joint=profile.joints.get(semantic);if(!joint)return reject('missing anatomical joint');byBone.set(bone,joint);}
 const stats={attempts:0,accepted:0,changed:0,rejected:0,maxEndDelta:0,maxElbowDelta:0,maxRotationDelta:0};
 const adapter={assetSha:verifiedAssetSha,jointCount:n,bone:semantic=>bySemantic.get(semantic),joint:bone=>byBone.get(bone),stats};
 return adapter;
}

