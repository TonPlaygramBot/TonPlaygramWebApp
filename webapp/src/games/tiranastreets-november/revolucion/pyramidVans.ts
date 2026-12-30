import * as T from 'three';
import { Batch } from './streetCoachwork';
import { PYRAMID_VAN_BAYS } from './pyramidFleet.mjs';
import { custodyBayFor, vanPose, type VanState } from './parkedVan.mjs';

// Distant patrol vans use the street vehicle batcher. One pair of draws
// covers all reserves plus a far/loading LOD for each real Sprinter. The
// shared contact shadow is borrowed until the district layer is disposed.
export function pyramidVans(shade: T.Mesh) {
  const shell = new Batch(), trim = new Batch();
  const white = 0xf2f5f7, glass = 0x243947, black = 0x181b1f, blue = 0x1346a4;
  shell.box(white,0,1.06,.02,2.04,1.28,5.42,.19);
  shell.box(white,0,1.89,.61,2.02,1.17,4.24,.14);
  trim.box(black,0,.53,-2.67,2,.23,.12);
  trim.box(black,0,.53,2.71,2,.23,.09);
  trim.box(black,0,1,-2.695,1.18,.51,.04);
  for (let i=0;i<3;i++) trim.box(0x9dabb5,0,.85+i*.145,-2.724,1.12,.034,.021);
  trim.quad(glass,[-.92,1.66,-2.25],[.92,1.66,-2.25],[.92,2.32,-1.519],[-.92,2.32,-1.519]);
  for (const side of [-1,1]) {
    shell.rod(white,[side*.94,1.64,-2.25],[side*.94,2.32,-1.51],.066);
    trim.box(glass,side*.48,1.93,2.732,.87,.67,.02);
    trim.box(0xd62225,side*.92,1.13,2.728,.13,.53,.03);
    trim.box(0xe4f1fc,side*.788,1.16,-2.69,.34,.19,.04);
    for (let i=0;i<3;i++) trim.box(glass,side*1.012,1.954,-.823+i*1.36,.019,.62,1.22);
    trim.box(blue,side*1.023,1.35,.12,.014,.18,4.96);
    trim.box(0xe2e7ec,side*1.025,1.2,.12,.014,.045,4.96);
    trim.box(0x148dff,side*.42,2.55,-.9,.73,.14,.26);
    for (const z of [-1.74,1.74]) {
      trim.part(black,new T.CylinderGeometry(.423,.423,.22,14).rotateZ(Math.PI/2),side*.946,.423,z);
      trim.part(0x8595a0,new T.CylinderGeometry(.228,.228,.045,10).rotateZ(Math.PI/2),side*1.06,.423,z);
    }
  }
  const group = new T.Group(), capacity = PYRAMID_VAN_BAYS.length+2;
  group.name='Piramida · reserve vans';
  const finish = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.48,metalness:.23});
  const paint = new T.InstancedMesh(shell.build(),finish,capacity);
  const details = new T.InstancedMesh(trim.build(),finish,capacity);
  const shadows = new T.InstancedMesh(shade.geometry,shade.material,capacity);
  group.add(paint,details,shadows);
  const pose = new T.Matrix4(), colour = new T.Color();
  const meshes = [paint,details,shadows];
  function put(i:number,bay:{x:number;z:number;yaw:number;halfWidth:number;halfDepth:number},navy=false,soot=false) {
    const sx=bay.halfWidth/1.12, sz=bay.halfDepth/2.85;
    paint.setColorAt(i,colour.setHex(soot ? 0x312b28 : navy ? 0x183870 : 0xffffff));
    pose.makeRotationY(bay.yaw).scale(scale.set(sx,sx,sz)).setPosition(bay.x,0,bay.z);
    paint.setMatrixAt(i,pose);
    details.setMatrixAt(i,pose);
    pose.makeRotationY(bay.yaw).scale(scale.set(sx*1.48,1,sz*3.31)).setPosition(bay.x,.035,bay.z);
    shadows.setMatrixAt(i,pose);
  }
  const scale = new T.Vector3();
  PYRAMID_VAN_BAYS.forEach((bay,i)=>put(i,bay,bay.unit==='fnsh'));
  let previous=-1, lastZ=NaN;
  return {
    group,
    update(fleet:VanState | undefined,medical:boolean,custody:boolean) {
      const mask=Number(medical)+2*Number(custody)+4*Number(!!fleet?.charred)+8*Number(!!fleet?.custody?.charred);
      const bay=vanPose(fleet,1);
      if (previous===mask && (!medical || bay.z===lastZ)) return;
      previous=mask;
      lastZ=bay.z;
      let count=PYRAMID_VAN_BAYS.length;
      if (medical) put(count++,bay,false,fleet?.charred);
      if (custody) put(count++,custodyBayFor(1),false,fleet?.custody?.charred);
      paint.instanceColor!.needsUpdate=true;
      for (const mesh of meshes) {
        mesh.count=count;
        mesh.instanceMatrix.needsUpdate=true;
        mesh.boundingSphere=null;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of meshes) mesh.dispose();
      paint.geometry.dispose();
      details.geometry.dispose();
      finish.dispose();
      group.clear();
    }
  };
}
