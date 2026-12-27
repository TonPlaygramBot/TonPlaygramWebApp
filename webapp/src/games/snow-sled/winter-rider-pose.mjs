import * as THREE from 'three';
// Source-specific audited local pose samples. Mount the returned source as a child
// of the sled group (metres, Y up, +Z forward). Samples include the exact original
// joint names; no IK, geometry changes or animation allocations at runtime.
export function bindSnowRiderPose(root, data) {
 if(!root || data?.sourceSha!=='70c5b0739abef197adf8a62964cff16849b3923f51e8b439c51a3ebfe99f5c70' || data?.bones?.length!==52 || data?.samples?.length!==9) throw Error('Unverified snow rider pose asset');
 const found=new Map();root.traverse(o=>{if(o.isBone)found.set(o.name,o);});
 const bones=data.bones.map(n=>found.get(n));if(bones.some(b=>!b))throw Error('Snow rider exact rig joints missing');
 const samples=data.samples.map(sample=>({lean:sample.lean,position:new THREE.Vector3(...sample.position),quaternions:sample.quaternions.map(q=>new THREE.Quaternion(...q).normalize())}));
 let previous=NaN;
 function update(lean=.12,force=false){lean=Number.isFinite(lean)?THREE.MathUtils.clamp(lean,.10,.14):.12;if(!force&&Math.abs(lean-previous)<1e-5)return;previous=lean;const pos=(lean-.10)/.005,i=Math.min(samples.length-2,Math.max(0,Math.floor(pos))),t=THREE.MathUtils.clamp(pos-i,0,1),a=samples[i],b=samples[i+1];root.position.lerpVectors(a.position,b.position,t);for(let k=0;k<bones.length;k++)bones[k].quaternion.slerpQuaternions(a.quaternions[k],b.quaternions[k],t);root.updateMatrixWorld(true);}
 update();return {root,update};
}
