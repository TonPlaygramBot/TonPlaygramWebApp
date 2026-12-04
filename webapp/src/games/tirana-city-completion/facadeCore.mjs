import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {windowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {hash} from './placementCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
const LOW_HOMES=new Set(['house','detached','semidetached_house','villa','terrace']);
function lowHomeGroundBays(b){
 const tags=b.tags||{},roof=Number(b.roofHeight)||0;
 const wallHeight=b.h-roof;
 return !b.special&&!b.part&&!b.name&&!tags.amenity&&!tags.historic&&!tags.military&&!tags.shop&&
   LOW_HOMES.has(tags.building)&&(b.minHeight||0)<.2&&wallHeight>=2.8&&b.h<=5.7;
}

/** Match the streamed shell's window rhythm; never add floors or replace a
 * photo-specific landmark. Bay detail is architectural interpretation. */
export function facadeModules(b,{allowEstimatedHeight=false}={}){
 if(!b.p?.length||!Number.isFinite(b.h)||b.h<3||b.heightSource==='unknown'&&!b.levels&&!allowEstimatedHeight||b.tags?.building==='construction'||b.tags?.construction)return [];
 const modules=[],seed=hash(b.id),residential=['apartments','residential'].includes(b.tags?.building);
 const style=cityFacadeCharacter(b);
 const edges=facadeEdges(b.p);if(!edges.length)return [];
 const front=edges.reduce((a,b)=>a.length>b.length?a:b);
 const lowHome=lowHomeGroundBays(b),datum=buildingGround(b);
 const low=Math.max(0,b.minHeight||0),top=b.h-Math.max(0,Number(b.roofHeight)||0);
 const levels=Number(b.tags?.['building:levels']),first=Number(b.tags?.['building:min_level']||0);
 const count=levels-first,storey=(top-low)/count;
 // Respect mapped apartment storeys. Ground floor remains free for shop art.
 const mappedRows=residential&&Number.isInteger(levels)&&Number.isInteger(first)&&first>=0&&count>=2&&count<=80&&storey>=2.25&&storey<=5.5;
 const rows=[];
 if(mappedRows){
  for(let j=first===0?1:0;j<count;j++)rows.push(low+(j+.5)*storey);
 }else for(let y=Math.max(low+1.7,4.7);y<top-1;y+=3.2)rows.push(y);
 for(const [i,e] of edges.entries()){
  const natural=windowBayDimensions(e.length,style);
  const narrow=mappedRows&&natural.columns===0&&e.length>=2.8;
  const columns=narrow?1:natural.columns,glassWidth=narrow?Math.min(1.08,e.length-.8):natural.glassWidth;
  if(!columns)continue;
  const scaleX=style||narrow?Math.max(.8,Math.min(1.23,glassWidth/1.45)):1;
  for(const [floor,y] of rows.entries())for(let j=0;j<columns;j++){
   const u=(j+.5)*e.length/columns,x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u;
   const base={x:x+e.nx*.03,z:z+e.nz*.03,y:datum+y,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id};
   modules.push({...base,model:'window_bay',scaleX});
   if(residential&&e.length>11&&j%3===1&&(seed+i)%3!==0)modules.push({...base,model:'balcony_bay'});
   else if(residential&&(j+floor+seed)%5===0)modules.push({...base,x:x+e.ux*1.22,z:z+e.uz*1.22,y:datum+y-.25,model:'air_conditioner'});
  }
  // The existing ground-height shells previously had no window tier at all.
  // Fit the existing modeled window module inside a single visible storey.
  // On the entrance wall keep the doorway and window surrounds disjoint.
  if(lowHome&&e.length>=3.8){
    const slots=Math.min(5,Math.max(1,Math.floor(e.length/3.1)));
    const bay=e.length/slots,scaleX=Math.min(1,bay/3.1);
    for(let slot=0;slot<slots;slot++){
      const d=(slot+.5)*bay;
      if(e===front&&e.length>5&&Math.abs(d-e.length/2)<1.375+.88*scaleX+.18)continue;
      modules.push({x:e.a[0]+e.ux*d+e.nx*.03,z:e.a[1]+e.uz*d+e.nz*.03,y:datum+1.53,
        yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'window_bay',scaleX});
    }
  }
  if((b.minHeight||0)<.2&&e===front&&e.length>5)modules.push({x:e.a[0]+e.ux*e.length/2,z:e.a[1]+e.uz*e.length/2,y:datum+1.25,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'entrance_bay'});
 }
 return modules;
}
