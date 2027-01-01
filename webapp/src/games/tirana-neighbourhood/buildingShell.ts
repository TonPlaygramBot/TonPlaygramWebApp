import {DURRES_RETAIL_PLASTER,durresRetailStreetWall} from './durresRetailFinish';
import {RING_CURTAIN_CLASS,reviewedRingCurtain} from '../tirana-city-source/RingCurtainGlass';
import {coveredTo,firstExposedRow,type PartyWalls} from './partyWalls.mjs';
import {buildingSurfaceUV} from '../tirana-environment/buildingSurfaceUV.mjs';
import {UPPER_WALL,UPPER_ONLY,upperWallEligible,streetLevelFit} from './upperWallFinish';
import {plainCivilianWall,plainOfficeUpperWall,plainRecordedBrickWall,plainRecordedStoneWall,plainRecordedConcreteWall} from './plainCivilianWall.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {lowRiseFinish,lowRiseFront} from './lowRiseFacade';
import {facadeFinish} from './upperFacade';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {CITY_FACADE_HILLSIDE_PLASTER,SOURCE_REVIEWED_PAINT,cityBuildingFacadeClass,sourceSurfaceClass,ordinaryPlasterWeatherBits,ordinaryBareBrickScanEligible,ordinaryBareStoneScanEligible,ordinaryBareConcreteScanEligible} from './facadePhotomaterials';
import {kodraPlasterWall} from './kodraPriftit.mjs';
import {resolveExterior,sourceBuildingColour,splitRestaurant,windowRows} from './buildingAppearance';
import {houseFace,houseGrid,housingProfile,mappedHouseRoof} from '../tirana-east/housingCore.mjs';
import {selimGable} from './selimGable';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {wallWindowProjection,windowVertex} from './wallWindows.mjs';
import {bareLowRiseEdge} from './narrowFacadeBay';
import {kaimiBlueFacade,kaimiBlueBand} from './kaimiFacadeBand.mjs';
// A district batch shares roof vertices inside each ring and four vertices
// per planar wall only. Corners, courtyard sides, split floors and material
// transitions remain separate so no normal or pane can bleed across them.
export type ShellBatch={careerDetail?:boolean;indices:number[];normals:number[];uv:number[]};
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


// A complete render-only modular envelope for ordinary small apartment
// shells: all four planar walls are rebuilt as recessed spandrel fields
// and structural bands. No layout/portal/position/collision is changed.
// The original roof, wall projection, color and facade material stay put.
type ShellBand={lo:number;hi:number};
export type OrdinaryShellBudget={remaining:number};
function modularShellBands(b:any,rows:readonly {y:number;height:number}[],character:any,partyWalls?:PartyWalls):ShellBand[]|null{
 const t=b.tags||{};
 if(!b.neighbourhood||b.eastern||b.special||b.part||b.sourceBuildingId||!plainCivilianWall(b)||
    CIVIC_EXTERIORS.has(String(b.id))||b.reviewedCentralRelation||b.reviewedWall!=null||b.reviewedElevation!=null||
    b.originalHeight!=null||b.visualLevels!=null||b.holes?.length||b.roofHeight||b.minHeight||
    b.siteUnderConstruction||housingProfile(b)||b.p?.length!==4||rows.length<2||rows.length>3||
    Number(t['building:levels'])!==rows.length||!['yes','residential','apartments'].includes(t.building)||
    (b.roofShape&&b.roofShape!=='flat')||(t['roof:shape']&&t['roof:shape']!=='flat')||
    Object.keys(t).some(k=>k.startsWith('roof:')&&k!=='roof:shape')||
    ['name','operator','official_name','emergency','police','security','access','historic','military','amenity','entrance','building:material','building:colour','building:color','facade:material','facade:colour','facade:color'].some(k=>t[k]!=null))return null;
 if(!Number.isFinite(b.h)||b.h<5||b.h>13||b.p.some((p:number[])=>!p||p.length!==2||p.some(v=>!Number.isFinite(v))||partyWalls?.get(p)))return null;
 const ring=b.p as number[][],lengths=ring.map((p,i)=>Math.hypot(ring[(i+1)%4][0]-p[0],ring[(i+1)%4][1]-p[1]));
 if(lengths.some(length=>length<5||length>25||!Number.isFinite(length)))return null;
 let sign=0;
 for(let i=0;i<4;i++){
  const p=ring[i],q=ring[(i+1)%4],r=ring[(i+2)%4],a=[q[0]-p[0],q[1]-p[1]],c=[r[0]-q[0],r[1]-q[1]];
  const dot=(a[0]*c[0]+a[1]*c[1])/(lengths[i]*lengths[(i+1)%4]),cross=a[0]*c[1]-a[1]*c[0];
  if(Math.abs(dot)>.035||!cross||(sign&&Math.sign(cross)!==sign))return null;
  sign=Math.sign(cross);
  // No new window bays. Only walls already fully projected by the old shell.
  if(!wallWindowProjection(b,rows,lengths[i],character,true,true))return null;
 }
 const bands:ShellBand[]=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i];
  if(!Number.isFinite(r.y+r.height)||r.height<.8||r.height>2.4||r.y-r.height/2<.2||r.y+r.height/2>b.h-.2)return null;
  if(i===rows.length-1)break;
  const next=rows[i+1],lo=r.y+r.height/2+.20,hi=next.y-next.height/2-.20;
  // Only the existing blank inter-storey field is recessed, never existing
  // glazing or the old sill/surround. A .20 m buffer covers pane packing.
  if(!Number.isFinite(hi-lo)||hi-lo<.50)return null;
  bands.push({lo,hi});
 }
 return bands;
}
const MODULAR_RECESS=.12,MODULAR_MARGIN=.28,MODULAR_BEVEL=.10;
function appendModularWall(
 a:number[],c:number[],base:number,low:number,high:number,reverse:boolean,bands:readonly ShellBand[],
 facade:number,windowCorners:number[][],edgeColor:T.Color,positions:number[],colors:number[],facades:number[],windows:number[],batch:ShellBatch
){
 const dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
 const inv=(reverse?1:-1)/length,nx=dz*inv,nz=-dx*inv;
 const xCuts=[0,MODULAR_MARGIN,MODULAR_MARGIN+MODULAR_BEVEL,length-MODULAR_MARGIN-MODULAR_BEVEL,length-MODULAR_MARGIN,length];
 const yCuts=[low,...bands.flatMap(({lo,hi})=>[base+lo,base+lo+MODULAR_BEVEL,base+hi-MODULAR_BEVEL,base+hi]),high];
 const u0=(-nz*a[0]+nx*a[1])/4,u1=(-nz*c[0]+nx*c[1])/4;
 const rgb=[channel(edgeColor.r*.95),channel(edgeColor.g*.95),channel(edgeColor.b*.95)];
 const point=(x:number,y:number)=>{
  const u=x/length,v=(y-low)/(high-low);
  const innerX=x>=MODULAR_MARGIN+MODULAR_BEVEL&&x<=length-MODULAR_MARGIN-MODULAR_BEVEL;
  const innerY=bands.some(({lo,hi})=>y>=base+lo+MODULAR_BEVEL&&y<=base+hi-MODULAR_BEVEL);
  const depth=innerX&&innerY?MODULAR_RECESS:0;
  return {p:[a[0]+dx*u-nx*depth,y,a[1]+dz*u-nz*depth],uv:[u0+(u1-u0)*u,y/4],
   window:windowCorners[0].map((_,k)=>Math.round(
     (windowCorners[0][k]*(1-u)+windowCorners[1][k]*u)*(1-v)+(windowCorners[3][k]*(1-u)+windowCorners[2][k]*u)*v))};
 };
 // Cache each original grid vertex once. Share an index only when the
 // complete original vertex data and packed normal agree.
 const grid=xCuts.map(x=>yCuts.map(y=>({...point(x,y),normalKeys:[] as number[],vertexIndices:[] as number[]})));
 const emit=(a:typeof grid[number][number],b:typeof a,c:typeof a)=>{
  const q=reverse?[a,c,b]:[a,b,c];
  const [p,s,t]=q.map(k=>k.p),u=[s[0]-p[0],s[1]-p[1],s[2]-p[2]],v=[t[0]-p[0],t[1]-p[1],t[2]-p[2]];
  const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0],m=1/Math.hypot(x,y,z);
  const normal=[short(x*m),short(y*m),short(z*m)];
  for(const o of q){
   // Only identical position, normal, UV and packed projection may share
   // an index. Flat seams with different normals keep independent vertices.
   const key=(normal[0]+32768)*4294967296+(normal[1]+32768)*65536+normal[2]+32768;
   const hit=o.normalKeys.indexOf(key);let index=o.vertexIndices[hit];
   if(hit<0){index=positions.length/3;o.normalKeys.push(key);o.vertexIndices.push(index);positions.push(...o.p);batch.normals.push(...normal);
    batch.uv.push(...o.uv);colors.push(...rgb);facades.push(facade);windows.push(...o.window);}
   batch.indices.push(index);
  }
 };
 // Preserve the exact old triangle order and diagonal in every cell.
 for(let i=0;i<xCuts.length-1;i++)for(let j=0;j<yCuts.length-1;j++){
  emit(grid[i][j],grid[i+1][j],grid[i+1][j+1]);
  emit(grid[i][j],grid[i+1][j+1],grid[i][j+1]);
 }
}

/** Direct footprint walls/roofs: no extrusion objects, window planes or trim boxes. */
export function appendBuildingShell(b:any,positions:number[],colors:number[],facades?:number[],windows?:number[],partyWalls?:PartyWalls,batch?:ShellBatch,base=buildingGround(b.foundation??b),reviewedStreetPanels=false,panelBudget?:OrdinaryShellBudget){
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
 const weatherBits=weatherWall?(newPlaster?ordinaryPlasterWeatherBits(b.id):64):
   reviewedStreetPanels&&wallFacade===1&&ordinaryBareBrickScanEligible(b)&&plainRecordedBrickWall(b)?64:0;
 const stoneScanBit=reviewedStreetPanels&&wallFacade===12&&ordinaryBareStoneScanEligible(b)&&plainRecordedStoneWall(b)?64:0;
 const concreteScanBit=reviewedStreetPanels&&wallFacade===3&&ordinaryBareConcreteScanEligible(b)&&plainRecordedConcreteWall(b)?64:0;
 const roofFacade=facades ? sourceSurfaceClass(b,true):0;
 const profile=housingProfile(b);
 const grid=windows&&profile?houseGrid(b,profile):null;
 const rows=windows&&!profile?windowRows(b):[];
 const character=rows.length?cityFacadeCharacter(b):null;
 const bareEdge=rows.length===1?bareLowRiseEdge(b,rows,character):-1;
 const finish=facadeFinish(b,character,rows[0]) || (windows && rows.length===1 ? lowRiseFinish(b,rows) : 0);
 const front=lowRiseFront(b,finish);
 const officeUpper=reviewedStreetPanels&&!!batch&&!!facades&&!!windows&&wallFacade===5&&character?.id==='city-retail'&&
   !CIVIC_EXTERIORS.has(String(b.id))&&plainOfficeUpperWall(b,rows);
 const officeScanBit=officeUpper?64:0;
 const articulated=finish && rows.length>1 && upperWallEligible(b)
   ? (finish&16) && streetLevelFit(b) ? UPPER_WALL : UPPER_ONLY
   : officeUpper ? UPPER_ONLY : 0;
 // In the indexed batch, bit 8 of the finish is reserved for a single
 // low-rise row (style 6). Use it for ordinary multi-row styles 4/7 only.
 // Eligibility starts after both the ordinary plaster and upper-wall gates.
 const shutterWall=batch?.careerDetail&&newPlaster&&articulated&&
   (character?.id==='city-apartment'||character?.id==='city-neutral')&&
   !b.siteUnderConstruction&&!b.visualHeightSource&&!b.holes?.length&&b.originalHeight==null&&b.visualLevels==null&&
   !Object.keys(t).some(k=>k.startsWith('addr:')||[
    'entrance','brand','building:color','facade:material','facade:colour','facade:color',
    'government','healthcare','building:use','construction','operator','office','shop'
   ].includes(k));
 // Fail closed on all direct/legacy, reviewed, partially occluded or
 // unsupported surfaces. A whole building reserves once, then all four walls
 // use the modular topology in the existing indexed district geometry.
 const modular=panelBudget?.remaining===1&&batch&&facades&&windows&&reviewedStreetPanels&&newPlaster
  ? modularShellBands(b,rows,character,partyWalls):null;
 if(modular&&panelBudget)panelBudget.remaining=0;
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
 const kaimi=kaimiBlueFacade(b);
 for(const [index,ring] of [b.p,...(b.holes||[])].entries()){
  const area=ring.reduce((n:number,a:number[],i:number)=>{const c=ring[(i+1)%ring.length];return n+a[0]*c[1]-c[0]*a[1];},0);
  const reverse=(area>0)===(index===0);
  for(let i=0;i<ring.length;i++){
   const a=ring[i],c=ring[(i+1)%ring.length];
   const other=index===0&&rows.length?partyWalls?.get(a):undefined;
   const first=other?firstExposedRow(rows,coveredTo(other,base)):0;
   const dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);
   const house=grid&&houseFace(grid,length,i===grid.front);
   let span=house??(first<rows.length?wallWindowProjection(b,rows,length,character,true,true,index===0&&i===bareEdge):null);
   let inset=0;
   if(span&&index===0&&front&&front.start===a){
    const {columns,pitch,glassWidth}=front;
    inset=columns?front.inset/columns:0;
    // Preserve the packed height byte and the original pane seed.
    span=columns?{...span,columns,size:Math.round(255*glassWidth/pitch)*256+(span.size&255)}:null;
   }
   // Keep the original projection and floor indices above the neighbour.
   // Split only partially covered walls, at the inter-storey boundary.
   const split=span&&first ? base+(rows[first-1].y+rows[first].y)*.5 : low;
   const uv=span?[windowVertex(span,inset,split-base),windowVertex(span,1-inset,split-base),
    windowVertex(span,1-inset,high-base),windowVertex(span,inset,high-base)]:null;
   // Keep the same four normalized shorts per vertex for projected panes.
   // Finish codes 1–12 are unused by the civilian pane palettes (32+).
   // A one-based code masks the doorway on just the lowest row.
   if(span&&uv)for(const vertex of uv)vertex[2]=Math.min(127,span.max)*512+(house?house.entry+1:finish);
   const panel=hasAliPanels&&index===0&&(i===5||i===6);
   const ochre=reviewedStreetPanels&&!!facades&&index===0&&durresRetailStreetWall(b,i);
   const edgeColor=panel?ALI_MATTE_PANEL:ochre?DURRES_PLASTER:wallColor;
   const edgeClass=isRing&&index===0?RING_CURTAIN_CLASS:(panel||ochre)?SOURCE_REVIEWED_PAINT:wallFacade+weatherBits+officeScanBit+stoneScanBit+concreteScanBit;
   if(shutterWall&&index===0&&!panel&&!ochre&&!isRing&&uv&&!house)
    for(const vertex of uv)vertex[2]|=256;
   const facade=edgeClass+(span&&index===0 ? articulated : 0);
   if(modular&&batch&&facades&&windows&&uv&&index===0&&split===low){
    appendModularWall(a,c,base,low,high,reverse,modular,facade,uv,edgeColor,positions,colors,facades,windows,batch);
    continue;
   }
   // Only the exact, visible Kaimi walls. Keep party-wall and articulated
   // shaders on the old path: an inserted cut must never change their relief.
   const band=index===0&&!partyWalls?.get(a)&&!articulated&&split===low?kaimiBlueBand(kaimi,i):null;
   if(band){
    const middle=base+band.height,t=(middle-low)/(high-low);
    // Interpolate the ORIGINAL packed projection, so pane seeds, size,
    // spacing, orientation, UV derivatives and both seam vertices agree.
    const seam=uv?[uv[0].map((v,k)=>Math.round(v+(uv[3][k]-v)*t)),
      uv[1].map((v,k)=>Math.round(v+(uv[2][k]-v)*t))]:null;
    const bands=[
     {bottom:low,top:middle,color:new T.Color(band.lower),panes:uv&&seam?[uv[0],uv[1],seam[1],seam[0]]:null},
     {bottom:middle,top:high,color:new T.Color(band.upper),panes:uv&&seam?[seam[0],seam[1],uv[2],uv[3]]:null},
    ];
    // The same two coplanar strips in both paths. No extra material,
    // per-floor meshes, depth offsets, shader inputs, or additional draws.
    for(const {bottom,top,color,panes} of bands){
     const corners=[[a[0],bottom,a[1]],[c[0],bottom,c[1]],[c[0],top,c[1]],[a[0],top,a[1]]];
     if(batch){
      const inv=(reverse?1:-1)/(length||1),nx=dz*inv,nz=-dx*inv;
      const u=(-nz*a[0]+nx*a[1])/4,v=(-nz*c[0]+nx*c[1])/4,index=positions.length/3;
      const rgb=[channel(color.r*.95),channel(color.g*.95),channel(color.b*.95)];
      positions.push(...corners.flat());
      batch.uv.push(u,bottom/4,v,bottom/4,v,top/4,u,top/4);
      for(let j=0;j<4;j++){
       batch.normals.push(short(nx),0,short(nz));colors.push(...rgb);facades?.push(SOURCE_REVIEWED_PAINT);
       windows?.push(...(panes?.[j]??[0,0,0,0]));
      }
      if(reverse)batch.indices.push(index,index+2,index+1,index,index+3,index+2);
      else batch.indices.push(index,index+1,index+2,index,index+2,index+3);
     }else{
      const order=reverse?[[0,2,1],[0,3,2]]:[[0,1,2],[0,2,3]];
      for(const [j,k,l] of order)triangle(corners[j],corners[k],corners[l],.95,SOURCE_REVIEWED_PAINT,color,panes?[...panes[j],...panes[k],...panes[l]]:undefined);
     }
    }
    continue;
   }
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
