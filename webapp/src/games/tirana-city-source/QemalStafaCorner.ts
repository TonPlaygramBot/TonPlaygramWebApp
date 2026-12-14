import type {FacadeEdge} from './sourceCore.mjs';
import {windowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';

// The joint beside the two ground-floor shop runs on OSM way 682795211.
// Only its two visible returns were checked in the street photographs.
// The cladding proportions are visual fits. Do not extend to the roof.
const corner=[206.37,-290.24];
const westEnd=[192.24,-322.88],southEnd=[229.06,-300.37];
const matches=(p:number[],q:number[])=>p[0]===q[0]&&p[1]===q[1];
const glass=0x304759,frame=0x202732,graphite=0x49494f;
export const CORNER_GLASS=glass;

type Wall=(edge:FacadeEdge,colour:number,u:number,y:number,w:number,h:number,d:number,offset:number)=>void;

export function qemalReturn(e:FacadeEdge){
 if(matches(e.a,corner)&&matches(e.b,westEnd))return 'west';
 if(matches(e.b,corner)&&matches(e.a,southEnd))return 'south';
 return null;
}

export function qemalCornerDetails(b:{id:string;h:number;p:number[][]},edges:FacadeEdge[],wall:Wall){
 const registered=b.id==='682795211' && b.h===32 && edges.filter(qemalReturn).length===2;
 const character=cityFacadeCharacter(b);
 for(const e of edges){
  const face=registered?qemalReturn(e):null;
  const extent=face==='west'?18:face==='south'?13.5:0;
  const along=(distance:number)=>face==='south'?e.length-distance:distance;
  if(face){
   const bottom=3.7,top=9.55;
   const panel=(colour:number,left:number,right:number,base:number,cap:number,depth:number)=>{
    wall(e,colour,along((left+right)/2),(base+cap)/2,right-left,cap-base,.02,depth);
   };
   // Recessed charcoal rails remain visible through the pane joints.
   panel(frame,-.07,extent,bottom,top,.04);
   const curtain=(a:number,z:number,count:number)=>{
    const pitch=(z-a)/count;
    for(let i=0;i<count;i++){
     const x=a+i*pitch;
     for(const y of [bottom,6.55]){
      panel(glass,x+.019,x+pitch-.019,y+.022,y===bottom?6.53:top-.022,.056);
     }
    }
   };
   // Wrap the glass around the corner, with a broad panelled pier on
   // each side. Keep the lower band entirely clear for street-life kits.
   curtain(0,2.05,2);
   curtain(3.85,extent-1.18,face==='west'?11:7);
   for(const [a,z] of [[2.05,3.85],[extent-1.18,extent]]){
    const pitch=(top-bottom)/12;
    for(let i=0;i<12;i++)panel(graphite,a,z,bottom+i*pitch+.012,bottom+(i+1)*pitch-.012,.095);
   }
   panel(frame,-.11,.10,bottom,top,.1);
   panel(frame,0,extent,top-.04,top+.065,.105);
  }
  // Retain the ordinary central shell's bay spacing on unreviewed areas,
  // never drawing residential glass through the photographed band.
  if(e.length<6)continue;
  const {columns,glassWidth}=windowBayDimensions(e.length,character);
  for(let y=4;y<b.h-1;y+=3.3)for(let i=0;i<columns;i++){
   const u=e.length*(i+.5)/columns;
   if(face && y<10 && along(u)-glassWidth/2<extent)continue;
   wall(e,0x425864,u,y,glassWidth,1.34,.04,.027);
  }
 }
}
