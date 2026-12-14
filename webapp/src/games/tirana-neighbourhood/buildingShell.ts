import {coveredTo,firstExposedRow,type PartyWalls} from './partyWalls.mjs';
import {buildingSurfaceUV} from '../tirana-environment/buildingSurfaceUV.mjs';
import {UPPER_WALL,UPPER_ONLY,upperWallEligible,streetLevelFit} from './upperWallFinish';
import {lowRiseFinish} from './lowRiseFacade';
import {facadeFinish} from './upperFacade';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {CITY_FACADE_HILLSIDE_PLASTER,cityBuildingFacadeClass,sourceSurfaceClass} from './facadePhotomaterials';
import {kodraPlasterWall} from './kodraPriftit.mjs';
import {resolveExterior,sourceBuildingColour,windowRows} from './buildingAppearance';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {wallWindowProjection,windowVertex} from './wallWindows.mjs';
/** Direct footprint walls/roofs: no extrusion objects, window planes or trim boxes. */
export function appendBuildingShell(b:any,positions:number[],colors:number[],facades?:number[],windows?:number[],partyWalls?:PartyWalls){
 b=resolveExterior(b);
 const outer=b.p.map((p:number[])=>new T.Vector2(p[0],p[1]));
 const holes=(b.holes||[]).map((ring:number[][])=>ring.map(p=>new T.Vector2(p[0],p[1])));
 const faces=T.ShapeUtils.triangulateShape(outer,holes);
 const points=[...outer,...holes.flat()];
 const base=buildingGround(b),low=base+(b.minHeight||0),high=base+Math.max((b.minHeight||0)+.1,b.h);
 const wallColor=sourceBuildingColour(b),roofColor=sourceBuildingColour(b,false);
 const wallFacade=facades ? sourceSurfaceClass(b)||(kodraPlasterWall(b)?CITY_FACADE_HILLSIDE_PLASTER:cityBuildingFacadeClass(b)) : 0;
 const roofFacade=facades ? sourceSurfaceClass(b,true):0;
 const rows=windows&&!housingProfile(b)?windowRows(b):[];
 const character=rows.length?cityFacadeCharacter(b):null;
 const finish=facadeFinish(b,character,rows[0]) || (windows && rows.length===1 ? lowRiseFinish(b,rows) : 0);
 const articulated=finish && rows.length>1 && upperWallEligible(b)
   ? (finish&16) && streetLevelFit(b) ? UPPER_WALL : UPPER_ONLY
   : 0;
 const triangle=(a:number[],c:number[],d:number[],shade:number,facade=0,color=roofColor,bays=[0,0,0,0,0,0,0,0,0,0,0,0])=>{
  if(facades)facades.push(facade,facade,facade);
  if(windows)windows.push(...bays);
  positions.push(...a,...c,...d);for(let i=0;i<3;i++)colors.push(color.r*shade,color.g*shade,color.b*shade);
 };
 for(const face of faces){
  const [a,c,d]=face.map(i=>points[i]);
  if((c.x-a.x)*(d.y-a.y)-(c.y-a.y)*(d.x-a.x)>0)triangle([a.x,high,a.y],[d.x,high,d.y],[c.x,high,c.y],.72,roofFacade);
  else triangle([a.x,high,a.y],[c.x,high,c.y],[d.x,high,d.y],.72,roofFacade);
 }
 for(const [index,ring] of [b.p,...(b.holes||[])].entries()){
  const area=ring.reduce((n:number,a:number[],i:number)=>{const c=ring[(i+1)%ring.length];return n+a[0]*c[1]-c[0]*a[1];},0);
  const reverse=(area>0)===(index===0);
  for(let i=0;i<ring.length;i++){
   const a=ring[i],c=ring[(i+1)%ring.length];
   const other=index===0&&rows.length?partyWalls?.get(a):undefined;
   const first=other?firstExposedRow(rows,coveredTo(other,base)):0;
   const span=first<rows.length?wallWindowProjection(b,rows,Math.hypot(c[0]-a[0],c[1]-a[1]),character,true,true):null;
   // Keep the original projection and floor indices above the neighbour.
   // Split only partially covered walls, at the inter-storey boundary.
   const split=span&&first ? base+(rows[first-1].y+rows[first].y)*.5 : low;
   const v=[[a[0],split,a[1]],[c[0],split,c[1]],[c[0],high,c[1]],[a[0],high,a[1]]];
   const order=reverse?[[0,2,1],[0,3,2]]:[[0,1,2],[0,2,3]];
   if(split>low){
    const blank=[[a[0],low,a[1]],[c[0],low,c[1]],v[1],v[0]];
    for(const [i,j,k] of order)triangle(blank[i],blank[j],blank[k],.95,wallFacade,wallColor);
   }
   const uv=span?v.map((point,j)=>windowVertex(span,j===1||j===2?1:0,point[1]-base)):null;
   // Row count fits in seven bits. Use the spare low bits for a stable
   // finish, keeping the same four normalized shorts per shell vertex.
   if(span&&uv)for(const vertex of uv)vertex[2]=Math.min(127,span.max)*512+finish;
   const facade=wallFacade+(span&&index===0 ? articulated : 0);
   for(const face of order)triangle(v[face[0]],v[face[1]],v[face[2]],.95,facade,wallColor,uv?[...uv[face[0]],...uv[face[1]],...uv[face[2]]]:undefined);
  }
 }
}
export function shellGeometry(positions:number[],colors:number[],facades?:number[],windows?:number[]){
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3)).setAttribute('color',new T.Float32BufferAttribute(colors,3));
 if(facades)geo.setAttribute('cityFacadeClass',new T.Uint8BufferAttribute(facades,1));
 if(windows)geo.setAttribute('cityWindow',new T.Uint16BufferAttribute(windows,4,true));
 geo.computeVertexNormals();const p=geo.getAttribute('position'),n=geo.getAttribute('normal'),uv=new Float32Array(p.count*2);
 // Match the actual tangent even along oblique or courtyard walls.
 for(let i=0;i<p.count;i++){
  const [u,v]=buildingSurfaceUV(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));
  uv[i*2]=u;uv[i*2+1]=v;
 }
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.computeBoundingSphere();return geo;
}
