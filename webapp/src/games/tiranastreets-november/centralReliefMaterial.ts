import type { MeshStandardMaterial } from 'three';
import {careerShuttersGLSL,officeUpperReliefGLSL} from '../tirana-neighbourhood/upperWallRelief';

// Reuse the existing anonymous neutral panel/jamb art, with independent
// names so reviewed material shader chains stay untouched.
const neutralRelief=officeUpperReliefGLSL
 .replaceAll('officeUpperRelief','centralNeutralWallRelief')
 .replaceAll('officeJoint','centralNeutralJoint')
 .replaceAll('trimStrip','centralTrimStrip');
const reliefGLSL=`
#define TIRANA_CENTRAL_TRIM
float centralTrimStrip(float p,float radius,float aa){return 1.-smoothstep(radius-aa,radius+aa,abs(p));}
${neutralRelief}
`;
export type CentralReliefQuality={value:number;careerDetail?:boolean};
export function installCentralRelief(material:MeshStandardMaterial,quality:CentralReliefQuality){
 if(material.userData.centralRelief)return material;
 material.userData.centralRelief=true;
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 const shutters=quality.careerDetail===true;
 material.customProgramCacheKey=()=>key+':central-neutral-relief-v1'+(shutters?':career-shutters-v1':'');
 material.onBeforeCompile=(shader,renderer)=>{
  before.call(material,shader,renderer);
  shader.uniforms.centralReliefEnabled=quality;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec4 centralRelief; varying vec4 vCentralRelief;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvCentralRelief=centralRelief;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec4 vCentralRelief; uniform float centralReliefEnabled;\n'+reliefGLSL+(shutters?careerShuttersGLSL:''))
   .replace('#include <color_fragment>',`#include <color_fragment>
     float centralReliefHeight=0.;
     bool centralReliefActive=false;
     vec2 cbay=vCentralRelief.xy*vec2(24.,128.)-vec2(0.,2.);
     vec2 cdx=dFdx(cbay),cdy=dFdy(cbay);
     float crows=floor(vCentralRelief.z*128.+.5);
     float csize=floor(vCentralRelief.w*65535.+.5);
     vec2 cpane=vec2(floor(csize/256.),mod(csize,256.))/510.;
     if(centralReliefEnabled>.5&&crows>.5&&cbay.y>0.&&cbay.y<crows&&length(vViewPosition)<120.){
       centralReliefActive=true;
       vec2 caa=max(abs(cdx)+abs(cdy),vec2(.003));
       float rowFade=smoothstep(0.,.06,cbay.y)*(1.-smoothstep(crows-.06,crows,cbay.y));
       vec3 wall=centralNeutralWallRelief(diffuseColor.rgb,cbay,cpane,caa,7.);

       // Shallow authored surface response: no displaced surface, no new
       // physical sill or opening. Keep it outside existing glass and fade
       // as the projected features become subpixel.
       vec2 cell=fract(cbay)-.5;vec2 outside=abs(cell)-cpane;
       float clear=max(outside.x,outside.y);
       float aa=max(caa.x,caa.y);
       float detail=1.-smoothstep(.013,.045,aa);
       float rim=smoothstep(.004,.018,clear)*(1.-smoothstep(.045,.074,clear));
       float sill=(1.-smoothstep(.015,.039,abs(cell.y+cpane.y+.048)))*(1.-smoothstep(.055,.095,outside.x))*smoothstep(.002,.018,clear);
       float course=(1.-smoothstep(.023,.060,abs(abs(cell.y)-.45)))*smoothstep(.008,.050,clear);
       // Contact just under the existing sill and along the inner edge.
       // Work in bay space so the shadow never crosses into the next floor.
       float below=-cell.y-cpane.y-.064;
       float ledgeWidth=1.-smoothstep(.040,.083+caa.x,outside.x);
       float shade=ledgeWidth*smoothstep(-.007-caa.y,.006+caa.y,below)
         *(1.-smoothstep(.008,.075+caa.y,below));
       float seam=smoothstep(-.006,.003,clear)*(1.-smoothstep(.004,.022+aa,clear));
       float runoff=(1.-smoothstep(.001,.020+caa.x,abs(outside.x-.046)))
         *smoothstep(.008,.024,below)*(1.-smoothstep(.036,.164,below));
       float micro=detail*rowFade*(1.-smoothstep(28.,68.,length(vViewPosition)));
       // The existing plaster scan shows through the pale stone edge.
       // Limit contrast at shallow angles instead of widening dark seams.
       wall*=1.+micro*(.25*sill-.34*shade-.27*seam-.115*runoff);
       diffuseColor.rgb=mix(diffuseColor.rgb,wall,rowFade*(1.-smoothstep(65.,120.,length(vViewPosition))));
       centralReliefHeight=rowFade*detail*(1.-smoothstep(55.,110.,length(vViewPosition)))*(.065*rim+.055*sill+.028*course);
       ${shutters?`careerShutters(cbay,cpane,caa,floor(diffuse.r*41.),rowFade,diffuseColor.rgb,centralReliefHeight);`:''}
     }`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     // All derivatives are outside fragment-varying control flow. Retain
     // the existing normal exactly when the height/quality marker is zero.
     vec2 centralHeightDerivative=vec2(dFdx(centralReliefHeight),dFdy(centralReliefHeight));
     vec3 centralQ0=dFdx(-vViewPosition),centralQ1=dFdy(-vViewPosition);
     if(centralReliefActive&&abs(centralHeightDerivative.x)+abs(centralHeightDerivative.y)>.0000001){
       vec3 r1=cross(centralQ1,normal),r2=cross(normal,centralQ0);float det=dot(centralQ0,r1);
       if(abs(det)>1e-10){
         vec3 gradient=sign(det)*(r1*centralHeightDerivative.x+r2*centralHeightDerivative.y)/abs(det);
         gradient*=min(1.,.65/max(length(gradient),1e-8));
         normal=normalize(normal-gradient);
       }
     }`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
     #if NUM_DIR_LIGHTS == 1
       float cSun=smoothstep(.65,2.55,directionalLights[0].color.r);
       if(centralReliefActive && cSun>0. && length(vViewPosition)<64.){
         float shade=projectedTrimShade(directionalLights[0].direction,centralQ0,centralQ1,
                                        cbay,cpane,cdx,cdy,true);
         // Ambient bounce, room emission and original contact shade stay intact.
         reflectedLight.directDiffuse*=1.-cSun*shade;
         reflectedLight.directSpecular*=1.-cSun*shade;
       }
     #endif`);
 };
 material.needsUpdate=true;
 return material;
}
