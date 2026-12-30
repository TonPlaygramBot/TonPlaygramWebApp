import * as T from 'three';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import type {Joint} from './shopPavingData.mjs';
import {doorHours} from './shopHours';
import {shopOpen,shutterTravel,signPower} from './retailClock';

type Front={x:number;z:number;yaw:number;width:number;id:string;kind:string;shop?:string|null;wallPlaque?:boolean};
export type ThresholdLighting={weather:StreetGlassWeather;fronts:readonly Front[]};

// compileShopPaving records the frontage origin to a millimetre, and its
// orientation to four decimals. Never borrow a neighbouring tenant's shift.
function key(x:number,z:number){
 return Math.round(x*1000)+Math.round(z*1000)*16777216;
}
export function thresholdOwners(fronts:readonly Front[]){
 const owners=new Map<number,Front|null>();
 for(const front of fronts){
  const k=key(front.x,front.z);
  owners.set(k,owners.has(k)?null:front);
 }
 return ([x,z,yaw]:Joint)=>{
  const front=owners.get(key(x,z));
  if(!front||front.wallPlaque||!(front.width>0)||!(Math.abs(front.yaw-yaw)<.000051))return;
  return front;
 };
}

const cool=new Set(['pharmacy','dentist','doctors','clinic','optician','mobile_phone','electronics','bank']);
type Range={id:string;start:number;end:number;power:number};
// A single attribute on the existing clipped paving. XY is the storefront
// axis, Z the signed aperture (cool or warm) and W the shutter transmission.
export class ThresholdLamps {
 readonly field:T.BufferAttribute;
 private shifts:Range[]=[];
 constructor(max:number){
  this.field=new T.BufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage);
 }
 begin(){this.shifts.length=0;}
 append(start:number,end:number,front:Front|undefined,c:number,s:number){
  const width=front?Math.min(front.width*.41,3.5)*(cool.has(front.shop||front.kind)?-1:1):0;
  const power=front?1:0;
  for(let i=start;i<end;i++)this.field.setXYZW(i,c,s,width,power);
  if(front&&doorHours.has(front.id))this.shifts.push({id:front.id,start,end,power});
 }
 update(minute:number|undefined,fraction:number,rebuild=false){
  let change=false;
  for(const range of this.shifts){
   const open=shopOpen(range.id,minute);
   const power=signPower(open,shutterTravel(range.id,minute,open,fraction));
   if(power===range.power)continue;
   range.power=power;
   for(let i=range.start;i<range.end;i++)this.field.setW(i,power);
   if(!rebuild)this.field.addUpdateRange(range.start*4,(range.end-range.start)*4);
   change=true;
  }
  if(change&&!rebuild)this.field.needsUpdate=true;
 }
}

export function lightPavers(shader:T.WebGLProgramParametersWithUniforms,weather:StreetGlassWeather){
 shader.uniforms.shopSky=weather;
 shader.uniforms.shopWet=weather.wetness??{value:0};
 const varying='varying vec4 vShopLamp;\n';
 shader.vertexShader=varying+'attribute vec4 shopLamp;\n'+shader.vertexShader.replace(
  '#include <begin_vertex>','#include <begin_vertex>\nvShopLamp=shopLamp;');
 shader.fragmentShader=varying+'uniform vec2 shopSky; uniform float shopWet;\n'+shader.fragmentShader
  .replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   // The sill and masonry immediately below a canopy stay drier. Retain
   // matte grout, with a different water film on each stone, stable in UVs.
   float shopFilm=shopWet*smoothstep(.16,1.04,vPaver.y)
    *mix(.69,(.46+.53*fleck)*(.27+.73*grout.x*grout.y),detail);
   diffuseColor.rgb*=1.-.36*shopFilm;
   roughnessFactor=mix(roughnessFactor,.21,shopFilm);
  `)
  .replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   float poolPower=shopSky.y*vShopLamp.w;
   if(poolPower>.001){
    float halfSpan=abs(vShopLamp.z);
    vec3 warmth=vShopLamp.z>0.?vec3(1.,.64,.32):vec3(.5,.82,1.);
    float lateral=1.-smoothstep(.54*halfSpan,halfSpan+.23,abs(vPaver.x));
    float pool=lateral*(1.-smoothstep(.12,2.48,vPaver.y));
    // Project the reflected viewing ray back to a vertical window, in
    // metres from its own door. A second camera/scene pass isn't needed.
    vec3 ray=normalize(vViewPosition)*mat3(viewMatrix);
    vec2 toward=vec2(dot(ray.xz,vec2(vShopLamp.x,-vShopLamp.y)),dot(ray.xz,vShopLamp.yx));
    vec2 reflected=vPaver*max(0.,ray.y)-toward*2.22;
    float streak=(1.-smoothstep(.07,.53,abs(reflected.y)))
     *(1.-smoothstep(.04,.21+halfSpan*max(ray.y,0.),abs(reflected.x)))
     *smoothstep(.01,.26,toward.y);
    float nearDoor=1.-smoothstep(16.,34.,length(vViewPosition));
    totalEmissiveRadiance+=warmth*poolPower*nearDoor*(
     pool*(diffuseColor.rgb*.57+.013)+.29*streak*shopFilm*shopFilm);
   }
  `);
}
