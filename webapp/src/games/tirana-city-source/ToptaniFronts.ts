import * as T from 'three';
import type {FacadeEdge} from './sourceCore.mjs';
import {institutionLetters} from './RaisedInstitutionName';

type Add=(colour:number,geometry:T.BufferGeometry)=>void;
type Wall=(e:FacadeEdge,colour:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;
const ink=0x212e38,glass=0x435c68,pale=0xe8e6db,metal=0x95aeb5,blue=0x1c467f;
type Anchor=readonly [number,number];

// Coordinates from the same Albania OSM extract and projection as the source
// streets. These are exterior cues. No hole is cut in a drivable surface.
const mallGate:Anchor=[269.98,31.25]; // 5920267459
const hotelGates:Anchor[]=[[296.88,-2.16],[295.48,-6.06]]; // 6319991619/22
const hotelMouths:Anchor[]=[[271.21,.56],[270.53,-2.47]]; // 6319991624/26

function at(add:Add,x:number,z:number,yaw:number){
  const place=(colour:number,g:T.BufferGeometry,u:number,y:number,d:number)=>
    add(colour,g.translate(u,y,d).rotateY(yaw).translate(x,0,z));
  const block=(colour:number,u:number,y:number,d:number,w:number,h:number,depth:number)=>
    place(colour,new T.BoxGeometry(w,h,depth),u,y,d);
  const letters=(text:string,u:number,y:number,d:number,w:number,h:number)=>{
    const g=institutionLetters(text,.012),size=g.boundingBox!.getSize(new T.Vector3());
    place(pale,g.scale(w/size.x,h/size.y,1),u,y,d);
  };
  return {place,block,letters};
}

function shoppingEntrance(add:Add){
  // The mapped gate straddles a seam between two slightly different bearings.
  const {block,letters,place}=at(add,...mallGate,Math.atan2(-.99,.138));
  block(ink,0,1.49,.21,6,2.98,.1);
  block(0x0f171f,0,1.15,.275,5.46,2.3,.06);
  // The dark closure sits behind a short soffit and side returns. All
  // construction stays within the existing frontage detail clearance.
  block(ink,0,2.31,.48,5.45,.09,.38);
  block(ink,0,.13,.46,5.45,.18,.32);
  for(const side of [-1,1]){
    block(pale,side*2.92,1.52,.325,.26,3.04,.62);
    block(metal,side*2.73,1.17,.32,.10,2.34,.44);
    block(ink,side*2.52,.46,.52,.12,.92,.12);
    block(pale,side*2.52,.72,.52,.13,.12,.13);
    block(pale,side*1.25,2.25,.495,.86,.04,.065);
    place(ink,new T.BoxGeometry(.08,.1,.41).rotateX(.2),side*2.46,.46,.52);
  }
  block(metal,0,2.98,.31,6.09,.13,.65);
  block(blue,0,2.64,.30,.58,.54,.08);
  letters('P',0,2.64,.35,.29,.36);
}

export function toptaniExterior(edges:FacadeEdge[],height:number,add:Add,wall:Wall){
  const storey=height/6;
  for(const e of edges){
    const centre=e.length/2;
    wall(e,metal,centre,height-.14,e.length,.28,.32,.09);
    // Abdi Toptani: tall continuous panes on a pale stone plinth, with a
    // narrow sill and small point fixings as seen from the carriageway.
    const north=e.nz<-.82 && e.z<22 && e.length>10;
    if(north){
      const n=Math.round(e.length/1.52);
      wall(e,pale,centre,.61,e.length,1.22,.13,.085);
      wall(e,glass,centre,storey+.54,e.length,2*storey-1.32,.08,.14);
      wall(e,ink,centre,1.22,e.length,.14,.25,.165);
      for(let i=1;i<n;i++){
        const u=i*e.length/n;
        wall(e,ink,u,storey+.54,.032,2*storey-1.32,.025,.19);
        for(const y of [3.84,7.74])
          wall(e,metal,u,y,.11,.11,.022,.22);
      }
    }
    // A fitted bay count prevents a last full-width panel from wrapping
    // past the short, angled returns. Keep the existing ground sign clear.
    if(e.length<2.25)continue;
    const n=Math.max(1,Math.round(e.length/4.9)),pitch=e.length/n;
    for(let i=0;i<n;i++){
      const u=(i+.5)*pitch;
      const distance=Math.hypot(e.a[0]+e.ux*u-mallGate[0],e.a[1]+e.uz*u-mallGate[1]);
      for(let level=north?2:0;level<6;level++){
        const y=(level+.5)*storey;
        wall(e,glass,u,y,pitch*.86,storey*.78,.09,.09);
        // The western portal spans both corner segments. Stop the sill
        // where it would otherwise run through the garage opening.
        if(level>0||distance>3.05+pitch*.5)
          wall(e,pale,u,y-storey*.39,pitch*.95,.18,.32,.18);
        for(const offset of [-.31,0,.31])
          wall(e,metal,u+pitch*offset,y,pitch*.07,storey*.78,.07,.18);
      }
    }
  }
  if(edges.some(e=>Math.hypot(e.a[0]-mallGate[0],e.a[1]-mallGate[1])<.05))
    shoppingEntrance(add);
}

function plazaParking(add:Add){
  // Two open booms at the mapped gates. Keep the posts in the island and
  // leave both lanes open, including the raised ends of the arms.
  const [[x1,z1],[x2,z2]]=hotelGates;
  const x=(x1+x2)/2,z=(z1+z2)/2;
  const [[a,b],[c,d]]=hotelMouths;
  const yaw=Math.atan2(x-(a+c)/2,z-(b+d)/2);
  const {block,place}=at(add,x,z,yaw);
  block(pale,0,.12,-1,.99,.24,3.52);
  block(ink,0,1.27,-1.32,1.06,2.2,1.65);
  block(glass,0,1.65,-1.32,1.09,.9,1.69);
  block(blue,0,2.55,-1.32,1.24,.53,1.84);
  const kioskX=x-Math.sin(yaw)*1.32,kioskZ=z-Math.cos(yaw)*1.32;
  for(const bearing of [yaw,yaw+Math.PI]){
    const face=at(add,kioskX,kioskZ,bearing);
    face.letters('P',-.39,2.55,.931,.25,.32);
    face.letters('PLAZA',.17,2.66,.931,.53,.135);
    face.letters('PARKING',.17,2.46,.931,.69,.135);
  }
  // A second board on the longer side reads from Abdi Toptani.
  const side=at(add,kioskX,kioskZ,yaw-Math.PI/2);
  side.letters('P',-.62,2.55,.628,.26,.33);
  side.letters('PARKING',.22,2.55,.628,1.08,.21);
  for(const s of [-1,1]){
    for(const u of [-.53,0,.53])block(ink,u,1.65,-1.32+s*.845,.032,.96,.03);
    for(const d of [-.82,0,.82])block(ink,s*.545,1.65,-1.32+d,.035,.96,.038);
    block(ink,s*.38,.65,.26,.24,1.3,.3);
    block(pale,s*.38,1.04,.26,.25,.105,.31);
    for(let i=0;i<8;i++){
      const rise=.15+i*.3;
      place(i%2?pale:0xc33730,new T.BoxGeometry(.08,.301,.07).rotateZ(-s*.34),
        s*(.43+Math.sin(.34)*rise),1.19+Math.cos(.34)*rise,.26);
    }
  }
  // Top edges of the paired ramps and the inner divider. Leave the existing
  // carriageway at its original level and the two centres free of geometry.
  const curb=at(add,(a+c)/2,(b+d)/2,yaw);
  for(const u of [-3.21,0,3.21]){
    curb.block(pale,u,.27,1.76,.16,.54,3.52);
    curb.block(ink,u,.55,1.76,.19,.045,3.52);
  }
}

export function plazaExterior(edges:FacadeEdge[],height:number,add:Add,wall:Wall){
  const storey=height/25;
  for(const e of edges){
    if(e.length<1)continue;
    const n=Math.max(1,Math.round(e.length/2.82)),pitch=e.length/n;
    // The 85 m hotel retains its mapped shell. Deeper returns frame the
    // upper windows while the street storey reads as a glazed colonnade.
    wall(e,glass,e.length/2,storey,e.length,storey*2,.11,.055);
    for(let level=2;level<25;level++)
      wall(e,pale,e.length/2,(level+.106)*storey,e.length,.21*storey,.38,.215);
    for(let i=0;i<n;i++){
      const u=(i+.5)*pitch;
      wall(e,ink,u,storey,.06,storey*2,.05,.14);
      if(i%2===0){
        const x=e.a[0]+e.ux*u+e.nx*.19,z=e.a[1]+e.uz*u+e.nz*.19;
        add(pale,new T.CylinderGeometry(.235,.235,storey*2,10).translate(x,storey,z));
      }
      for(let level=2;level<25;level++){
        const y=(level+.5)*storey;
        const offset=((level+i)%2?1:-1)*pitch*.065;
        wall(e,glass,u+offset,y,pitch*.72,storey*.75,.08,.055);
        wall(e,ink,u+offset,y,.065,storey*.75,.035,.11);
        wall(e,pale,u+offset-pitch*.36,y,pitch*.115,storey,.43,.235);
      }
    }
    wall(e,pale,e.length/2,height-.2,e.length,.4,.48,.25);
  }
  if(edges.some(e=>Math.hypot(e.a[0]-248.86,e.a[1]-3.11)<.05))plazaParking(add);
}
