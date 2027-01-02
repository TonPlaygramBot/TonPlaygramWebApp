import * as T from 'three';
import {facadeEdges,type FacadeEdge} from './sourceCore.mjs';

export const SARAJET_ID='405351517';
type Shell={id:string;p:number[][];h:number;name?:string;neighbourhood?:boolean;special?:string};

// © OpenStreetMap contributors, way 405351517 v6 (9 Sep 2023).
// Wikimedia Commons, Tirana, Toptani House 2015 01.jpg (front), 02.jpg
// (timber shutters and gable trim), 03.jpg (eaves). Original geometry,
// dimensions and paint estimated. Preserve the recessed restaurant window.
export function sarajetFront(b:Shell|undefined):T.Group|undefined {
  if(!b||b.id!==SARAJET_ID||b.name!=='Sarajet'||b.special||b.neighbourhood||b.h!==6.4||b.p.length!==20)return;
  const anchors=[[195.25,39.56],[202.9,38.39],[203.23,40.53],[210.96,39.35],[210.65,37.3],[219.24,35.99]];
  if(!anchors.every(([x,z],i)=>Math.hypot(b.p[i+14][0]-x,b.p[i+14][1]-z)<.01))return;
  const edges=facadeEdges(b.p);
  if(edges.length!==20)return;
  const group=new T.Group();
  group.name='Tirana:Sarajet · Abdi Toptani';
  group.position.set(207,0,48);
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.77}),208);
  mesh.count=0;
  const pose=new T.Object3D(),colour=new T.Color();
  function trim(e:FacadeEdge,x:number,y:number,z:number,w:number,h:number,d:number,paint:number,roll=0){
    pose.position.set(e.x-group.position.x+e.nz*x+e.nx*z,y,e.z-group.position.z-e.nx*x+e.nz*z);
    pose.rotation.set(0,e.yaw,roll,'YXZ');
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);
    mesh.setColorAt(mesh.count++,colour.setHex(paint));
  }
  const lime=0xf1ece1,oak=0x553326,dark=0x342526,cedar=0x79492e;
  for(const i of [14,16,18]){
    const e=edges[i],w=e.length;
    trim(e,0,5.95,.37,w,.16,.74,dark);
    trim(e,0,6.12,.39,w,.18,.78,oak);
    trim(e,0,6.26,.4,w,.1,.8,0x98593e);
    for(let j=0;j<12;j++)trim(e,((j+.5)/12-.5)*w,5.82,.345,.095,.1,.68,oak);
    if(i===16)continue;
    // Reuse the city's glass at y=4. Frame its three lights and mask
    // only the strips between them. No coplanar replacement panes.
    trim(e,0,1.46,.025,w,2.92,.05,lime);
    trim(e,0,2.95,.092,w,.135,.184,oak);
    trim(e,0,3.18,.04,w,.32,.08,lime);
    trim(e,0,5.23,.04,w,1.18,.08,lime);
    const pitch=(w-2)/3,clear=1.05;
    for(const side of [-1,1]){
      const margin=w/2-pitch-clear/2;
      trim(e,side*(w-margin)/2,3.99,.073,margin,1.3,.1,lime);
      trim(e,side*pitch/2,3.99,.073,pitch-clear,1.3,.1,lime);
      trim(e,side*(w/2-.075),2.89,.137,.15,5.78,.065,oak);
      trim(e,side*pitch*.86,1.47,.084,1.24,1.46,.064,oak);
      trim(e,side*pitch*.86,1.47,.127,1.05,1.27,.022,0x293636);
      trim(e,side*pitch*.86,1.47,.158,.045,1.3,.04,cedar);
      trim(e,side*pitch*.86,1.67,.16,1.1,.055,.05,cedar);
    }
    for(const x of [-pitch,0,pitch]){
      trim(e,x,3.343,.18,1.37,.102,.19,dark);
      trim(e,x,4.63,.151,1.14,.09,.12,oak);
      trim(e,x,4,.12,.045,1.24,.08,cedar);
      for(const y of [3.77,4.23])trim(e,x,y,.132,1.08,.052,.08,cedar);
      for(const s of [-1,1]){
        trim(e,x+s*.56,4,.16,.09,1.25,.092,oak);
        trim(e,x+s*.65,4,.254,.067,1.35,.32,cedar);
        trim(e,x+s*.29,4.81,.156,.695,.083,.135,dark,-s*.53);
      }
    }
  }
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return group;
}
