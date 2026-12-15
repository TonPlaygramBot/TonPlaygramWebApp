import {wallClearance} from './mineralFinish';
import * as T from 'three';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {canStyleBuilding,districtFinish} from './districtBuildingPalette.mjs';

/** Central renderer shells already have their own material and texture family.
 * Apply a bounded wall-only multiplier in buffer data to keep all merge keys,
 * draw calls, materials and UVs unchanged. Normalized bytes cost 3 B/vertex. */
export function colorCentralFacade(geo:T.BufferGeometry,b:any,base:number){
 const normal=geo.getAttribute('normal'), colors=new Uint8Array(normal.count*3);
 // These two central extrusions both start at local y=0. Use the actual
 // geometry height (including any existing art profile override).
 const eligible=canStyleBuilding(b);
 const vertices=geo.getAttribute('position');
 let height=0;
 for(let i=0;i<vertices.count;i++)height=Math.max(height,vertices.getY(i));
 wallClearance(geo,0,height,false,eligible);
 const finish=eligible?districtFinish(b.p,b.id):null;
 if(finish?.strength){
  const tint=new T.Color(base), hue=new T.Color(finish.color);
  // Preserve base luminance more than hue, avoiding over-darkening PBR plaster.
  const style=cityFacadeCharacter(b);
  const mix=.39*finish.strength;
  const intensity=1-.10*finish.strength;
  for(let i=0;i<normal.count;i++){
   const roof=Math.abs(normal.getY(i))>.5;
   // Dampened off-axis bounce on exposed facades, even on clear midday.
   // Keep caps, merged batches, underlying surfaces and UVs unchanged.
   const face=style?1-style.faceContrast*(1-(normal.getX(i)*.6-normal.getZ(i)*.8+1)/2):1;
   colors[i*3]=roof?255:Math.round(255*Math.max(.68,Math.min(1,(intensity+mix*(hue.r-tint.r))*face*(style?.facade[0]??1))));
   colors[i*3+1]=roof?255:Math.round(255*Math.max(.68,Math.min(1,(intensity+mix*(hue.g-tint.g))*face*(style?.facade[1]??1))));
   colors[i*3+2]=roof?255:Math.round(255*Math.max(.68,Math.min(1,(intensity+mix*(hue.b-tint.b))*face*(style?.facade[2]??1))));
  }
 }else colors.fill(255);
 geo.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
}
