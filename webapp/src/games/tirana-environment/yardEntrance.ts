import type {WindowFront} from './yardScreens';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight} from '../tirana-neighbourhood/wallWindows.mjs';

export type YardBuilding = {
  id:string; p:number[][]; h:number; tags?:Record<string,string>; name?:string;
  special?:unknown; part?:boolean; holes?:number[][][]; minHeight?:number;
};
type Box = (x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number,roll?:number)=>void;
const excluded=['name','office','tourism','shop','craft','amenity','brand','man_made',
  'military','historic','religion','construction','healthcare','building:part','entrance'];

/** Visual detail on the existing generic shells selected by the yard compiler.
 * The housing layer already supplies its own doors on houses and villas. */
export function paintEntrance(row:readonly number[],b:YardBuilding|undefined,near:boolean,box:Box):WindowFront|undefined {
  const [ax,az,bx,bz,,,gate,seed]=row;
  if (!(gate>0) || !b || b.name || b.part || b.special || b.holes?.length || b.minHeight ||
      !b.p || b.p.length<3 || !(b.h>=2.8 && b.h<=10.2) || hash(b.id)!==seed ||
      !['yes','residential'].includes(b.tags?.building ?? '') ||
      excluded.some(k=>b.tags?.[k]) || housingProfile(b)) return;
  const length=Math.hypot(bx-ax,bz-az);
  if (!(length>gate+1.4 && gate>=2.9 && Number.isFinite(length))) return;
  const gx=(ax+bx)/2,gz=(az+bz)/2;
  const ux=(bx-ax)/length,uz=(bz-az)/length;
  // Ray from the centre of the gate along the inward normal (-uz,ux).
  // Check the FIRST intersected face, even if it is too oblique or narrow.
  let face:ReturnType<typeof facadeEdges>[number]|undefined;
  let depth=Infinity, offset=0;
  for(const e of facadeEdges(b.p)){
    const along=ux*e.ux+uz*e.uz;
    if(Math.abs(along)<1e-6)continue;
    const u=((gx-e.a[0])*ux+(gz-e.a[1])*uz)/along;
    if(u<0 || u>e.length)continue;
    const t=(gx-e.a[0]-u*e.ux)*uz+(e.a[1]+u*e.uz-gz)*ux;
    if(t>0 && t<depth){face=e;depth=t;offset=u;}
  }
  if(!face || depth<1.48 || depth>4.05 || face.length<4.1 ||
     face.nx*uz-face.nz*ux<.999 || Math.abs(offset-face.length/2)>.21) return;
  const {x,z,nx,nz,yaw}=face;
  // Match the very same projected glass and close glass as MappedBuildingCells.
  // Even counts leave the centre blank. For odd counts a full door surround
  // must cover the entire original ground-floor bay, including its reveal.
  const character=cityFacadeCharacter(b);
  const {columns,glassWidth}=regionalWindowBayDimensions(face.length,character);
  const rows=windowRows(b), first=rows[0];
  const glassH=first ? regionalWindowHeight(first.height,character) : 0;
  const panes=columns && first && first.y-glassH/2<2.75 ? columns : 0;
  const pitch=face.length/(columns || 1);
  const covers=panes%2===1;
  const width=covers ? glassWidth+.42 : 1.41;
  const high=covers ? Math.max(2.41,first.y+glassH/2+.18) : 2.41;
  const landing=width+.26;
  if(high+.21>b.h || high>2.79 || covers && first.y-glassH/2<.24 ||
    panes && !covers && pitch-glassWidth<landing+.17 ||
    rows[1] && rows[1].y-rows[1].height/2<high+.19)return;

  function place(u:number,y:number,out:number,w:number,h:number,d:number,color:number){
    box(x+nz*u+nx*out,y,z-nx*u+nz*out,w,h,d,yaw,color);
  }
  const iron=0x233d3d, brass=0xc49a59, stone=0xccc1af, cream=0xf2e2bf;
  const enamel=[0x37695b,0x704538,0x47596e,0x875b3d][seed%4];
  const rim=[0x68402e,0x445048,0x624638][seed%3];
  // YardArt's threshold ends 0.819 m inside the opening. Keep the whole
  // walk behind it and blend the last joint underneath the front step.
  const sx=gx-uz*.819,sz=gz+ux*.819;
  // Keep the paving square with the threshold, even on the shortest lots.
  // A small lateral difference at the landing falls within its wider tread.
  const run=depth-.819-.633;
  const dx=-uz*run,dz=ux*run;
  const n=near ? Math.min(3,Math.max(1,Math.ceil(run/.8))) : 1;
  if(run>.045){
    const turn=Math.atan2(dx,dz);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n;
      box(sx+dx*t,.028,sz+dz*t,1.252,.056,run/n-.012,turn,i%2 ? 0xb4ab9f : 0xc4bcaf);
    }
  }
  place(0,.079,.35,landing,.158,.7,stone);
  place(0,(high+.142)/2,.078,width,high-.142,.064,near ? 0x292925 : enamel);
  place(0,high+.061,.372,landing+.11,.122,.744,cream);
  if(!near)return;
  place(0,high+.102,.723,landing+.129,.094,.071,rim);
  for(const side of [-1,1]){
    place(side*(width/2-.055),(high+.16)/2,.13,.115,high-.16,.16,stone);
    if(covers){
      const sideLight=(width-1.34)/2;
      place(side*(.542+sideLight/2),1.266,.119,sideLight,1.55,.031,0x826e50);
    }
  }
  place(0,1.181,.121,1.017,2.044,.051,enamel);
  place(0,1.54,.156,.78,.913,.037,seed&2 ? 0x485957 : 0x997f54);
  place(0,.645,.157,.807,.646,.034,rim);
  place(0,1.538,.183,.042,.942,.033,enamel);
  place(.403,1.084,.209,.041,.281,.09,brass);
  place(0,(high+2.237)/2,.122,width-.295,high-2.283,.037,0xf3cd84);

  // A drainpipe by the outer corner, clipped to this gate's frontage.
  const drain=(seed&1 ? 1 : -1)*(face.length/2-.194);
  if(Math.abs(drain)+.27<length/2){
    place(drain,b.h/2,.074,.081,b.h,.087,0x515852);
    for(const y of [.43,b.h-.34])place(drain,y,.079,.099,.048,.105,stone);
  }
  // Keep both neighbouring apertures open. The sill and mullion sit just
  // in front of the existing .055 m glass plane, on either winding.
  if(panes<2 || first.y+glassH/2+.12>b.h)return;
  const center=pitch*(covers ? 1 : .5);
  for(const side of [-1,1]){
    const u=side*center;
    const y=first.y;
    for(const edge of [-1,1])
      place(u+edge*(glassWidth/2+.022),y,.071,.074,glassH+.084,.085,cream);
    place(u,y+glassH/2+.028,.064,glassWidth+.142,.071,.101,rim);
    place(u,y-glassH/2-.043,.098,glassWidth+.253,.091,.21,stone);
    place(u,y,.084,.042,glassH,.051,cream);
  }
  // Only hand off the pair that was actually framed, never guess where
  // the glass is on a rejected commercial, sloping or irregular frontage.
  return {seed,x,z,nx,nz,depth,high,landing,center,pitch,length:face.length,
    top:b.h,glassY:first.y,glassH,glassWidth};
}
