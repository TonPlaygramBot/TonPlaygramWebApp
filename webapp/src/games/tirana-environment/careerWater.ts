import * as T from 'three';
import {bindSky} from './vehicleSky';
import {bindPuddleFrontages} from './PuddleFrontages';
import {puddleImpactGLSL} from './PuddleSpray';

const vars=`
 varying vec2 poolUv, poolRight;
 varying float poolPhase, poolFill;
`;

// The disc has already been stretched in the direction of the carriageway.
// Compensate for that stretch to keep rings round and rotate the slope back
// into world coordinates so the reflected image follows the eye, not the UV.
const ringGLSL=`
 uniform float puddleTime, puddleRain;
 vec2 poolRing(vec3 drop,float ratio){
   vec2 q=(poolUv-drop.xy)*vec2(1.,ratio);
   float r=length(q);
   float age=drop.z;
   float crest=r-age*.76;
   float front=1.-smoothstep(.016,.14,abs(crest));
   float spread=front*(1.-age)*smoothstep(0.,.072,age);
   return q/max(.004,r)*sin(crest*68.)*spread;
 }
`;

export function installPoolWater(
 material:T.MeshStandardMaterial,time:T.IUniform<number>,drops:T.IUniform<number>
){
 material.customProgramCacheKey=()=> 'career-surface-water-1';
 material.onBeforeCompile=(shader,renderer)=>{
   bindSky(shader,renderer);
   bindPuddleFrontages(shader);
   const sky=!!shader.uniforms.cityHorizon;
   shader.uniforms.puddleTime=time;
   shader.uniforms.puddleRain=drops;
   shader.vertexShader=vars+puddleImpactGLSL+'attribute float localFill;\n'+
     shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
       poolPhase=puddlePhase(instanceMatrix[3].xz);
       poolRight=normalize(instanceMatrix[0].xz);
       poolFill=localFill;
       poolUv=vec2(position.x,-position.z);`);
   shader.fragmentShader=vars+puddleImpactGLSL+ringGLSL+shader.fragmentShader
     .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
       float poolRadius=length(poolUv);
       vec2 poolFoot=fwidth(poolUv);
       float waterAA=max(poolFoot.x,poolFoot.y);
       float edge=.785+.067*sin(poolUv.x*13.+poolUv.y*6.+poolPhase*27.)
                      +.061*sin(poolUv.y*17.-poolPhase*9.)+.04*sin(poolUv.x*22.);
       float bank=poolRadius-edge*poolFill;
       float depth=1.-smoothstep(-.098-waterAA,.004+waterAA,bank);
       if(depth<.012 || poolFill<.04) discard;
       float meniscus=1.-smoothstep(.012,.058+waterAA,abs(bank+.052));
       diffuseColor.a=depth*smoothstep(.06,.56,poolFill);
     `)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       vec2 slope=vec2(0.);
       float nearby=(1.-smoothstep(.018,.083,waterAA))*puddleRain;
       if(nearby>.001){
         slope=poolRing(puddleImpact(poolPhase,0.,puddleTime,poolFill),1.75)
              +poolRing(puddleImpact(poolPhase,1.,puddleTime,poolFill),1.75)
              +poolRing(puddleImpact(poolPhase,2.,puddleTime,poolFill),1.75);
         slope*=nearby*.106;
       }
       slope+=poolUv*meniscus*.034;
       vec2 tilt=poolRight*slope.x+vec2(poolRight.y,-poolRight.x)*slope.y;
       vec3 poolNormal=normalize(vec3(tilt.x,1.,tilt.y));
       normal=mat3(viewMatrix)*poolNormal;
     `)
     .replace('#include <opaque_fragment>',`
       vec3 worldPosition=cameraPosition-vViewPosition*mat3(viewMatrix);
       vec3 incidence=normalize(worldPosition-cameraPosition);
       vec3 worldRay=reflect(incidence,poolNormal);
       float grazes=pow(1.-clamp(dot(-incidence,poolNormal),0.,1.),3.);
       vec3 reflected=${sky?'mix(cityHorizon,cityZenith,smoothstep(.0,.84,worldRay.y))':'vec3(.34,.42,.5)'};
       ${shader.uniforms.skyRadiance?
         'reflected*=mix(1.,skyRelief(worldRay,citySun),.73);':''}
       reflected=reflectPuddleFrontage(worldPosition,worldRay,reflected);
       // Preserve nearby headlight/lamp highlights evaluated by Three once.
       vec3 directGlint=reflectedLight.directSpecular;
       outgoingLight=mix(outgoingLight-directGlint,reflected,.31+.64*grazes)+directGlint;
       diffuseColor.a*=mix(.56,.96,grazes);
       #include <opaque_fragment>`);
 };
}
