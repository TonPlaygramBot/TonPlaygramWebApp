import * as T from 'three';
import { Batch } from './streetCoachwork';
import { PYRAMID_VAN_BAYS } from './pyramidFleet.mjs';
import { custodyBayFor, vanPose, type VanState } from './parkedVan.mjs';

// Distant patrol vans use the street vehicle batcher. One pair of draws
// covers all reserves plus a far/loading LOD for each real Sprinter. The
// shared contact shadow is borrowed until the district layer is disposed.
export function pyramidVans(shade: T.Mesh,careerDetail=false) {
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
  if(careerDetail)reserveTrim(trim);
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

// Stock Sprinter cues from the supplied Albanian Forces pack and the
// March 2020 FNSH handover photos (albanian-forces/REFERENCES.md).
// Match the broad glazing, bright runner, door rails and segmented lamps,
// retaining the existing unit colours and silhouette. Both reserve types
// share the same two instanced batches. No per-vehicle materials or lights.
function reserveTrim(trim:Batch){
  const dark=0x151e26,metal=0x8e9ba4,bright=0xe1ecf2,glass=0x243947;
  const front=(colour:number,x:number,y:number,z:number,w:number,h:number)=>{
    const a=x-w/2,b=x+w/2,c=y-h/2,d=y+h/2;
    trim.quad(colour,[a,c,z],[a,d,z],[b,d,z],[b,c,z]);
  };
  // POLICIA on both door bands and the tailgate. Each stroke is a
  // single quad. Face outwards on each side instead of mirroring the word.
  const mark=(stroke:(x:number,y:number,w:number,h:number)=>void)=>{
    const bar=(x:number,y:number,w:number,h:number)=>stroke((x+w/2-15)*.033,(y+h/2-2.5)*.028,w*.033,h*.028);
    bar(0,0,1,5);bar(1,4,3,1);bar(1,2,3,1);bar(3,3,1,1); // P
    bar(5,0,1,5);bar(6,4,2,1);bar(6,0,2,1);bar(8,0,1,5); // O
    bar(10,0,1,5);bar(11,0,3,1);bar(15,0,1,5);            // LI
    bar(17,0,1,5);bar(18,4,3,1);bar(18,0,3,1);bar(22,0,1,5); // CI
    bar(24,0,1,5);bar(25,4,3,1);bar(25,2,3,1);bar(28,0,1,5); // A
  };
  trim.quad(0x1346a4,[-.69,1.21,2.738],[.69,1.21,2.738],[.69,1.47,2.738],[-.69,1.47,2.738]);
  mark((x,y,w,h)=>{
    const a=x-w/2,b=x+w/2,c=1.34+y-h/2,d=c+h;
    trim.quad(bright,[a,c,2.744],[b,c,2.744],[b,d,2.744],[a,d,2.744]);
  });
  // Seat the light bar and shade the seam below the leading roof edge.
  trim.box(dark,0,2.477,-.9,1.61,.059,.29);
  trim.box(dark,0,2.337,-1.509,1.91,.049,.093);
  trim.box(metal,0,2.611,-.9,1.46,.012,.224);
  front(0x46505a,0,1,-2.719,1.154,.47);
  for(let i=0;i<4;i++)front(0x0c1014,0,.795+i*.144,-2.721,1.13,.072);
  front(metal,0,.56,-2.734,.57,.155);
  front(bright,0,.56,-2.737,.536,.134);
  for(const s of [-1,1]){
    const side=(colour:number,x:number,y:number,z:number,w:number,h:number)=>{
      const a=z+s*w/2,b=z-s*w/2,c=y-h/2,d=y+h/2;
      trim.quad(colour,[s*x,c,a],[s*x,c,b],[s*x,d,b],[s*x,d,a]);
    };
    mark((x,y,w,h)=>side(bright,1.039,1.35+y,.69-s*x,w,h));
    // Seal the exposed triangular cab sides between the old windscreen
    // and the first passenger pane. The moving Sprinters keep their GLB.
    trim.quad(glass,[s*.946,1.679,-2.16],[s*1.019,1.679,-1.402],
      [s*1.019,2.255,-1.402],[s*.946,2.255,-1.526]);
    side(dark,1.028,1.95,-.197,.076,.68);
    side(dark,1.03,1.95,1.223,.059,.68);
    side(metal,1.03,1.612,.52,4,.026);
    side(dark,1.031,1.566,.577,3.91,.039);
    side(dark,1.022,.637,.08,5.04,.149);
    side(metal,1.025,.708,.08,5.04,.02);
    side(dark,1.034,1.03,-.197,.024,1.095);
    for(const z of [-.366,.001]){
      side(dark,1.036,1.53,z,.234,.084);
      side(metal,1.039,1.54,z,.153,.027);
    }
    for(let j=0;j<5;j++)side(0x81a5b4,1.026,1.202,-1.8+j*.91,.23,.018);
    trim.box(dark,s*1.043,1.782,-1.853,.14,.261,.143);
    side(metal,1.114,1.79,-1.854,.106,.15);
    for(const z of [-1.74,1.74]){
      // Wheel trim remains inside the existing 1.12 m reserve half-width.
      trim.part(0x34404a,new T.CircleGeometry(.176,10).rotateY(s*Math.PI/2),s*1.086,.423,z);
      trim.part(metal,new T.CircleGeometry(.076,8).rotateY(s*Math.PI/2),s*1.09,.423,z);
      side(0xe29829,1.026,.909,z+.362,.104,.039);
    }
    front(dark,s*.787,1.159,-2.713,.375,.229);
    front(bright,s*.771,1.17,-2.716,.287,.141);
    front(0x81aac8,s*.789,1.11,-2.717,.25,.023);
    front(0xe69327,s*.94,1.168,-2.718,.05,.163);
    front(metal,s*.771,.578,-2.735,.185,.067);
    for(let j=0;j<5;j++){
      front(j===2?0x6ccef6:0x16407f,s*(.13+.132*j),2.557,-1.035,.081,.072);
    }
    trim.rod(dark,[s*.755,1.681,-2.239],[s*.085,1.715,-2.205],.016,4);
  }
}
