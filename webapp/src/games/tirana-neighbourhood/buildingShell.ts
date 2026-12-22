import {DURRES_RETAIL_PLASTER,durresRetailStreetWall} from './durresRetailFinish';
import {RING_CURTAIN_CLASS,reviewedRingCurtain} from '../tirana-city-source/RingCurtainGlass';
import {coveredTo,firstExposedRow,type PartyWalls} from './partyWalls.mjs';
import {buildingSurfaceUV} from '../tirana-environment/buildingSurfaceUV.mjs';
import {UPPER_WALL,UPPER_ONLY,upperWallEligible,streetLevelFit} from './upperWallFinish';
import {plainCivilianWall} from './plainCivilianWall.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {lowRiseFinish} from './lowRiseFacade';
import {facadeFinish} from './upperFacade';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {CITY_FACADE_HILLSIDE_PLASTER,SOURCE_REVIEWED_PAINT,cityBuildingFacadeClass,sourceSurfaceClass,ordinaryPlasterWeatherBits} from './facadePhotomaterials';
import {kodraPlasterWall} from './kodraPriftit.mjs';
import {resolveExterior,sourceBuildingColour,splitRestaurant,windowRows} from './buildingAppearance';
import {houseFace,houseGrid,housingProfile,mappedHouseRoof} from '../tirana-east/housingCore.mjs';
import {selimGable} from './selimGable';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {wallWindowProjection,windowVertex} from './wallWindows.mjs';
import {bareLowRiseEdge} from './narrowFacadeBay';
// A district batch shares roof vertices inside each ring and four vertices
// per planar wall only. Corners, courtyard sides, split floors and material
// transitions remain separate so no normal or pane can bleed across them.
export type ShellBatch={indices:number[];normals:number[];uv:number[]};
const short=(v:number)=>Math.round(32767*v);
const channel=(v:number)=>Math.round(65535*v);

// Frozen, source-reviewed frontage on Ali Demi. Keep any future surveyed
// color/material and disable if the ordered outline or height changes.
const ALI_PANEL_RING=[126258,2390,126350,2635,126656,3455,127206,4358,128226,5199,129571,2704,129061,1970];
const DURRES_PLASTER=new T.Color(DURRES_RETAIL_PLASTER);
const ALI_MATTE_PANEL=new T.Color(0xd5d4cc);
function aliDemiPanels(b:any) {
 if(String(b.id)!=='802962369'||Math.abs(b.h-25.6)>.01||b.holes?.length||b.p?.length*2!==ALI_PANEL_RING.length||
    b.tags?.['building:levels']!=='8'||b.reviewedWall!=null||
    ['building:colour','building:color','building:material','facade:colour','facade:color','facade:material']
      .some(key=>b.tags?.[key]!=null))return false;
 return b.p.every(([x,z]:number[],i:number)=>Math.round(x*100)===ALI_PANEL_RING[i*2]&&Math.round(z*100)===ALI_PANEL_RING[i*2+1]);
}

/** Direct footprint walls/roofs: no extrusion objects, window planes or trim boxes. */
export function appendBuildingShell(b:any,positions:number[],colors:number[],facades?:number[],windows?:number[],partyWalls?:PartyWalls,batch?:ShellBatch,base=buildingGround(b),reviewedStreetPanels=false){
 const tiers=splitRestaurant(b);
 if(tiers){
  for(const tier of tiers)appendBuildingShell(tier,positions,colors,facades,windows,partyWalls,batch,base,reviewedStreetPanels);
  return;
 }
 b=resolveExterior(b);
 const outer=b.p.map((p:number[])=>new T.Vector2(p[0],p[1]));
 const holes=(b.holes||[]).map((ring:number[][])=>ring.map(p=>new T.Vector2(p[0],p[1])));
 const faces=T.ShapeUtils.triangulateShape(outer,holes);
 const points=[...outer,...holes.flat()];
 const low=base+(b.minHeight||0),high=base+Math.max((b.minHeight||0)+.1,b.h);
 const wallColor=sourceBuildingColour(b),roofColor=sourceBuildingColour(b,false);
 const wallFacade=facades ? sourceSurfaceClass(b)||(kodraPlasterWall(b)?CITY_FACADE_HILLSIDE_PLASTER:cityBuildingFacadeClass(b)) : 0;
 const weatherWall=reviewedStreetPanels&&(wallFacade===4||wallFacade===6)&&plainCivilianWall(b);
 const t=b.tags||{};
 // Both anonymous residential (4) and generic civilian (6) walls can
 // use the existing higher-detail licensed plaster scan, never tagged/reviewed.
 const newPlaster=weatherWall&&!CIVIC_EXTERIORS.has(String(b.id))&&!b.reviewedCentralRelation&&
   b.reviewedWall==null&&b.reviewedElevation==null&&!t.operator&&!t.official_name&&!t.emergency&&!t.police&&!t.security&&!t.access;
 const weatherBits=weatherWall?(newPlaster?ordinaryPlasterWeatherBits(b.id):64):0;
 const roofFacade=facades ? sourceSurfaceClass(b,true):0;
 const profile=housingProfile(b);
 const grid=windows&&profile?houseGrid(b,profile):null;
 const rows=windows&&!profile?windowRows(b):[];
 const character=rows.length?cityFacadeCharacter(b):null;
 const bareEdge=rows.length===1?bareLowRiseEdge(b,rows,character):-1;
 const finish=facadeFinish(b,character,rows[0]) || (windows && rows.length===1 ? lowRiseFinish(b,rows) : 0);
 const articulated=finish && rows.length>1 && upperWallEligible(b)
   ? (finish&16) && streetLevelFit(b) ? UPPER_WALL : UPPER_ONLY
   : 0;
 const triangle=(a:number[],c:number[],d:number[],shade:number,facade=0,color=roofColor,bays=[0,0,0,0,0,0,0,0,0,0,0,0])=>{
  if(facades)facades.push(facade,facade,facade);
  if(windows)windows.push(...bays);
  positions.push(...a,...c,...d);for(let i=0;i<3;i++)colors.push(color.r*shade,color.g*shade,color.b*shade);
 };
 const roofStart=positions.length/3;
 if(batch){
  const r=channel(roofColor.r*.72),g=channel(roofColor.g*.72),b=channel(roofColor.b*.72);
  for(const point of points){
   positions.push(point.x,high,point.y);colors.push(r,g,b);
   batch.normals.push(0,32767,0);batch.uv.push(point.x/4,point.y/4);
   facades?.push(roofFacade);windows?.push(0,0,0,0);
  }
 }
 for(const [i,j,k] of faces){
  const a=points[i],c=points[j],d=points[k];
  const flip=(c.x-a.x)*(d.y-a.y)-(c.y-a.y)*(d.x-a.x)>0;
  if(batch)batch.indices.push(roofStart+i,roofStart+(flip?k:j),roofStart+(flip?j:k));
  else if(flip)triangle([a.x,high,a.y],[d.x,high,d.y],[c.x,high,c.y],.72,roofFacade);
  else triangle([a.x,high,a.y],[c.x,high,c.y],[d.x,high,d.y],.72,roofFacade);
 }
 const isRing=reviewedStreetPanels&&!!facades&&reviewedRingCurtain(b,b.h);
 const hasAliPanels=reviewedStreetPanels&&!!facades&&aliDemiPanels(b);
 for(const [index,ring] of [b.p,...(b.holes||[])].entries()){
  const area=ring.reduce((n:number,a:number[],i:number)=>{const c=ring[(i+1)%ring.length];return n+a[0]*c[1]-c[0]*a[1];},0);
  const reverse=(area>0)===(index===0);
  for(let i=0;i<ring.length;i++){
   const a=ring[i],c=ring[(i+1)%ring.length];
   const other=index===0&&rows.length?partyWalls?.get(a):undefined;
   const first=other?firstExposedRow(rows,coveredTo(other,base)):0;
   const dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
   const house=grid&&houseFace(grid,length,i===grid.front);
   const span=house??(first<rows.length?wallWindowProjection(b,rows,length,character,true,true,index===0&&i===bareEdge):null);
   // Keep the original projection and floor indices above the neighbour.
   // Split only partially covered walls, at the inter-storey boundary.
   const split=span&&first ? base+(rows[first-1].y+rows[first].y)*.5 : low;
   const uv=span?[windowVertex(span,0,split-base),windowVertex(span,1,split-base),
    windowVertex(span,1,high-base),windowVertex(span,0,high-base)]:null;
   // Keep the same four normalized shorts per vertex for projected panes.
   // Finish codes 1–12 are unused by the civilian pane palettes (32+).
   // A one-based code masks the doorway on just the lowest row.
   if(span&&uv)for(const vertex of uv)vertex[2]=Math.min(127,span.max)*512+(house?house.entry+1:finish);
   const panel=hasAliPanels&&index===0&&(i===5||i===6);
   const ochre=reviewedStreetPanels&&!!facades&&index===0&&durresRetailStreetWall(b,i);
   const edgeColor=panel?ALI_MATTE_PANEL:ochre?DURRES_PLASTER:wallColor;
   const edgeClass=isRing&&index===0?RING_CURTAIN_CLASS:(panel||ochre)?SOURCE_REVIEWED_PAINT:wallFacade+weatherBits;
   const facade=edgeClass+(span&&index===0 ? articulated : 0);
   if(batch){
    const inv=(reverse?1:-1)/(length||1),nx=dz*inv,nz=-dx*inv;
    const u=(-nz*a[0]+nx*a[1])/4,v=(-nz*c[0]+nx*c[1])/4;
    const sx=short(nx),sz=short(nz);
    const red=channel(edgeColor.r*.95),green=channel(edgeColor.g*.95),blue=channel(edgeColor.b*.95);
    for(let strip=split>low?0:1;strip<2;strip++){
     const index=positions.length/3,bottom=strip?split:low,top=strip?high:split;
     positions.push(a[0],bottom,a[1],c[0],bottom,c[1],c[0],top,c[1],a[0],top,a[1]);
     batch.uv.push(u,bottom/4,v,bottom/4,v,top/4,u,top/4);
     for(let j=0;j<4;j++){
      batch.normals.push(sx,0,sz);colors.push(red,green,blue);facades?.push(strip?facade:edgeClass);
      if(windows){
       if(uv&&strip)windows.push(...uv[j]);
       else windows.push(0,0,0,0);
      }
     }
     if(reverse)batch.indices.push(index,index+2,index+1,index,index+3,index+2);
     else batch.indices.push(index,index+1,index+2,index,index+2,index+3);
    }
    continue;
   }
   const v=[[a[0],split,a[1]],[c[0],split,c[1]],[c[0],high,c[1]],[a[0],high,a[1]]];
   const order=reverse?[[0,2,1],[0,3,2]]:[[0,1,2],[0,2,3]];
   if(split>low){
    const blank=[[a[0],low,a[1]],[c[0],low,c[1]],v[1],v[0]];
    for(const [i,j,k] of order)triangle(blank[i],blank[j],blank[k],.95,edgeClass,edgeColor);
   }
   for(const [i,j,k] of order)triangle(v[i],v[j],v[k],.95,facade,edgeColor,uv?[...uv[i],...uv[j],...uv[k]]:undefined);
  }
 }
 // A house retains its original pitched silhouette while the close kit
 // loads or is evicted. The flat cap under it closes the existing shell.
 // Expand only these small, flat-shaded roof facets in the same batch.
 const roof=profile?.kind==='house'?mappedHouseRoof(b):selimGable(b);
 if(roof){
  const {anchor,mesh:{p,n,c}}=roof;
  for(let i=0;i<p.length;i+=3){
   const x=p[i]+anchor.x,y=p[i+1]+base,z=p[i+2]+anchor.z;
   const r=roofFacade?roofColor.r:c[i],g=roofFacade?roofColor.g:c[i+1],blue=roofFacade?roofColor.b:c[i+2];
   if(batch){
    batch.indices.push(positions.length/3);
    batch.normals.push(short(n[i]),short(n[i+1]),short(n[i+2]));
    batch.uv.push(...buildingSurfaceUV(x,y,z,n[i],n[i+1],n[i+2]));
    colors.push(channel(r),channel(g),channel(blue));
   }else colors.push(r,g,blue);
   positions.push(x,y,z);facades?.push(roofFacade);windows?.push(0,0,0,0);
  }
 }
}
export function shellGeometry(positions:number[],colors:number[],facades?:number[],windows?:number[],batch?:ShellBatch){
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3)).setAttribute('color',batch?new T.Uint16BufferAttribute(colors,3,true):new T.Float32BufferAttribute(colors,3));
 if(facades)geo.setAttribute('cityFacadeClass',new T.Uint8BufferAttribute(facades,1));
 if(windows)geo.setAttribute('cityWindow',new T.Uint16BufferAttribute(windows,4,true));
 if(batch){
  geo.setIndex(batch.indices);
  geo.setAttribute('normal',new T.Int16BufferAttribute(batch.normals,3,true));
  geo.setAttribute('uv',new T.Float32BufferAttribute(batch.uv,2));
  geo.computeBoundingSphere();
  return geo;
 }
 geo.computeVertexNormals();const p=geo.getAttribute('position'),n=geo.getAttribute('normal'),uv=new Float32Array(p.count*2);
 // Match the actual tangent even along oblique or courtyard walls.
 for(let i=0;i<p.count;i++){
  const [u,v]=buildingSurfaceUV(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));
  uv[i*2]=u;uv[i*2+1]=v;
 }
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.computeBoundingSphere();return geo;
}
