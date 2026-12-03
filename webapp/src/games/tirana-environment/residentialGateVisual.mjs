import * as THREE from 'three';
import {GATE_FINISHES, parkedGateParts} from './residentialGateCore.mjs';

/** Original modular decorative geometry. No physics, input, animation or global state. */
export function createResidentialGateVisual(plan){
  if(!plan||!Array.isArray(plan.parts)||!plan.parts.length||!Array.isArray(plan.center)||
      plan.center.length!==2||![...plan.center,plan.yaw,plan.baseY].every(Number.isFinite)||
      ![1,-1].includes(plan.propertySide))return null;
  const group=new THREE.Group();
  group.name='Original residential gate, parked open';
  group.position.set(plan.center[0],plan.baseY,plan.center[1]);
  group.rotation.y=plan.yaw;
  const geometry=new THREE.BoxGeometry(1,1,1);
  const bands=new Map();
  for(const p of plan.parts){
    const key=p.metal>=.4?'metal':p.key.startsWith('timber')?'wood':'masonry';
    if(!bands.has(key))bands.set(key,[]);
    bands.get(key).push(p);
  }
  const materialFor={metal:[.57,.55],wood:[0,.86],masonry:[0,.93]};
  const marker=new THREE.Object3D(), tint=new THREE.Color();
  for(const [type,items] of bands){
    const [metalness,roughness]=materialFor[type];
    const material=new THREE.MeshStandardMaterial({metalness,roughness});
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);
    for(let i=0;i<items.length;i++){
      const p=items[i];
      marker.position.set(p.x,p.y,p.z*plan.propertySide);
      marker.scale.set(p.w,p.h,p.d);
      marker.updateMatrix();
      mesh.setMatrixAt(i,marker.matrix);
      mesh.setColorAt(i,tint.setHex(p.color));
    }
    mesh.receiveShadow=true;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  let retired=false;
  return {group,dispose(){
    if(retired)return;
    retired=true;
    for(const mesh of [...group.children]){
      mesh.material.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    }
    geometry.dispose();group.removeFromParent();
  }};
}
export function previewResidentialGate(style){
  if(!GATE_FINISHES.includes(style))return null;
  return createResidentialGateVisual({
    parts:parkedGateParts(3.2,1.68,style), center:[0,0], yaw:0, propertySide:1, baseY:0
  });
}
