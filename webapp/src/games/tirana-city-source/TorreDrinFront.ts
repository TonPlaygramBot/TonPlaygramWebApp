import * as T from 'three';
import {isTorreDrinExterior} from '../tiranastreets-november/torreDrinUpperVisual.mjs';
import {upperWindowCentres} from './centralStoreys.mjs';
import {facadeEdges, type FacadeEdge} from './sourceCore.mjs';

export const TORRE_DRIN_ID = '470177360';
type Shell = {id:string; p:number[][]; h:number; name?:string};

// Abdi Toptani. © OpenStreetMap contributors, way 470177360 v10
// (17 June 2024); only the private parking mouth is tagged, node 11173184080.
// Operator gallery https://torredrin.com/drini/ (11 July 2017 entries):
// torre-6 and IMG_3623 show spaced corner terraces, 00000 the X rails.
// https://torredrin.com/drini/foto-galeria/ torre-16, -19 and -20 inform
// the brick diamonds and dark lobby glazing. Original, estimated dimensions.
// No new accessible door, opening in the shell, sign for a tenant or roof.
export function torreDrinFront(b:Shell|undefined):T.Group|undefined {
  if(!b || b.id!==TORRE_DRIN_ID || !isTorreDrinExterior(b))return;
  const edges=facadeEdges(b.p);
  // The pocket and balconies use specific reveals. Fail closed on a changed
  // contour, including a reordered ring or a shifted parking access vertex.
  const anchors=[
    [0,152.2,37.63],[1,153.8,37.43],[2,161.15,36.51],
    [3,160.98,35.19],[4,164.43,34.75],[5,165.11,40.2],[6,168.66,39.75],
    [7,167.97,34.21],[8,171.52,33.76],[9,171.71,35.3],[10,180.79,34.16],
    [34,153.61,67.3],[35,152.43,57.89],[38,151.52,49.04],[39,150.34,39.61],
  ];
  if(edges.length!==41||!anchors.every(([i,x,z])=>Math.hypot(b.p[i][0]-x,b.p[i][1]-z)<.01))return;
  const rows=upperWindowCentres(b,4,b.h-1,3.3);
  const group = new T.Group();
  group.name='Tirana:Torre Drin · Abdi Toptani';
  group.position.set(168,0,51);
  const stone=0xc6b096,shadow=0x715548,brick=0xac6849,cream=0xe1c9a3;
  const iron=0x573d39,steel=0x677074,frame=0x293039;
  // One unit box, per-instance linear tint. No new maps, alpha or render loop.
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    roughness:.68,metalness:.12
  }),640);
  mesh.name='Tirana:Drin · arcade and balconies';
  mesh.count=0;
  const pose=new T.Object3D(),colour=new T.Color();
  // Face-local +X runs to the right looking at the wall, +Z outwards.
  function strip(e:FacadeEdge,x:number,y:number,z:number,w:number,h:number,d:number,paint:number,roll=0){
    pose.position.set(e.x-group.position.x+e.nz*x+e.nx*z,y,e.z-group.position.z-e.nx*x+e.nz*z);
    pose.rotation.set(0,e.yaw,roll,'YXZ');
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);
    mesh.setColorAt(mesh.count++,colour.setHex(paint));
  }

  // Shallow closed shutter on the existing dead-end drive. Keep all low
  // fittings behind the projecting name plaque and clear of the easterly
  // office frontage on edge 9. The vehicle collision boundary stays put.
  const gate=edges[1],u=gate.length/2;
  strip(gate,u,1.32,.023,2.8,2.64,.046,frame);
  for(let j=0;j<15;j++){
    strip(gate,u,.105+j*.17,.056,2.66,.146,.021,j%2?steel:0x61676b);
  }
  for(const side of [-1,1])strip(gate,u+side*1.435,1.35,.076,.145,2.7,.152,stone);
  strip(gate,u,2.68,.085,3.06,.153,.17,cream);
  const sign=u-1.936;
  strip(gate,sign,1.77,.048,.54,.65,.096,0xf1eede);
  strip(gate,sign,1.77,.104,.485,.59,.027,0x225a93);
  strip(gate,sign-.108,1.77,.129,.061,.427,.023,0xffffff);
  for(const y of [1.77,1.95])strip(gate,sign+.02,y,.129,.20,.058,.023,0xffffff);
  strip(gate,sign+.11,1.86,.129,.056,.136,.023,0xffffff);

  // The existing 5.5 m recess supplies depth. Leave the approach empty.
  const lobby=edges[5];
  strip(lobby,0,1.48,.018,2.96,2.96,.036,frame);
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.715;
    strip(lobby,x,1.24,.05,.674,2.27,.028,j===0||j===3?0x455b64:0x283e48);
    strip(lobby,x,2.687,.05,.674,.456,.028,0x647582);
    strip(lobby,x,.151,.073,.674,.115,.018,steel);
  }
  for(const s of [-1,1]){
    strip(lobby,s*.119,1.19,.104,.043,.58,.087,cream);
    strip(lobby,s*1.552,1.51,.091,.158,3.02,.182,brick);
  }
  strip(lobby,0,3.07,.53,3.36,.154,1.06,cream);
  strip(lobby,0,3.049,1.08,3.38,.115,.04,iron);
  for(const i of [3,7]){
    const pier=edges[i];
    for(const x of [-1.34,1.34])strip(pier,x,3.06,.079,.123,6.12,.158,steel);
    for(const y of [1.13,2.71,4.29]){
      for(const dx of [-1,1])for(const dy of [-1,1]){
        strip(pier,dx*.26,y+dy*.36,.032,.889,.058,.064,brick,-dx*dy*Math.atan2(.72,.52));
      }
    }
    strip(pier,0,5.88,.148,pier.length-.05,.19,.296,iron);
    // These narrow pilasters are below the 6 m threshold of both glazing
    // batches. The tower photos show vertical lights flanking the recess.
    for(const y of rows.slice(1)){
      strip(pier,0,y,.025,.86,1.88,.05,shadow);
      strip(pier,0,y,.059,.662,1.72,.018,0x3c4b50);
      strip(pier,0,y-.962,.089,1.03,.091,.178,cream);
    }
  }

  // Keep the original ribbon/upper pane positions visible behind the rails.
  // Align alternating decks to these rows, rather than inventing floor counts.
  for(const i of [1,9,34,38]){
    const e=edges[i],w=e.length-.69;
    const start=4;
    const bottom=rows[start]-1.39;
    // Leave the last 1.58 m-high pane fully exposed under the cornice.
    strip(e,0,b.h-.101,.726,w+.24,.202,1.452,brick);
    strip(e,0,b.h-.238,.73,w+.28,.072,1.46,shadow);
    for(const s of [-1,1]){
      strip(e,s*(w/2-.25),(bottom+b.h-.274)/2,1.015,.218,b.h-.274-bottom,.228,cream);
    }
    for(let j=start;j<rows.length;j+=2){
      const deck=rows[j]-1.39,rail=deck+.645;
      strip(e,0,deck,.694,w,.204,1.388,stone);
      strip(e,0,deck-.043,1.404,w+.05,.119,.042,shadow);
      strip(e,0,rail+.46,1.328,w,.068,.091,iron);
      strip(e,0,rail-.426,1.328,w,.045,.046,iron);
      for(const s of [-1,1]){
        strip(e,s*(w/2-.035),rail+.46,.648,.07,.068,1.296,iron);
        strip(e,s*(w/2-.035),rail-.021,.658,.046,.954,.046,iron);
      }
      const pitch=(w-.07)/4;
      for(let k=0;k<=4;k++)strip(e,(k-2)*pitch,rail-.024,1.328,.056,.98,.068,iron);
      for(let k=0;k<4;k++)for(const s of [-1,1]){
        strip(e,(k-1.5)*pitch,rail+.012,1.328+s*.014,Math.hypot(pitch-.04,.856),
          .039,.028,iron,s*Math.atan2(.856,pitch-.04));
      }
    }
  }
  mesh.receiveShadow=mesh.castShadow=true;
  group.add(mesh);
  return group;
}
