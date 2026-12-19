import * as T from 'three';
export const RING_WAY='449527787';
export const RING_GLASS_COLOR=0x3c737d;
export const RING_GLASS_KEY='ring:reflective-curtain';
const ring=[[-1255679,-571105],[-1272883,-578886],[-1330656,-604456],[-1337761,-588248],[-1346305,-568756],[-1237087,-522280],[-1249602,-555142]];
const mergedRing=[[-125568,-57110],[-127288,-57889],[-133066,-60446],[-133776,-58825],[-134630,-56876],[-123709,-52228],[-124960,-55514]];
type Host={id:string|number;p:number[][];h:number};
export const reviewedRingCurtain=(b:Host,height:number)=>String(b.id)===RING_WAY&&
 height===35.2&&b.h===35.2&&b.p.length===ring.length&&(b.p.every(([x,z],i)=>Math.round(x*1000)===ring[i][0]&&Math.round(z*1000)===ring[i][1])||
 b.p.every(([x,z],i)=>Math.round(x*100)===mergedRing[i][0]&&Math.round(z*100)===mergedRing[i][1]));

export function ringCurtainGlass(night:{value:number}){
 const m=new T.MeshStandardMaterial({color:0x345b73,name:'Tirana:Ring:reflective blue curtain wall',roughness:.31,metalness:.12});
 m.customProgramCacheKey=()=>RING_GLASS_KEY+'-v1';
 m.onBeforeCompile=shader=>{
  shader.uniforms.ringNight=night;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vRingGlass;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvRingGlass=position;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform float ringNight; varying vec3 vRingGlass;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    // Procedural broad sky reflection, not apartment emissive room tint.
    // Existing physical mullions bound the panes; no overlaid second grid.
    vec3 eye=normalize(vViewPosition);
    vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float skyWeight=smoothstep(-.08,.58,reflected.y);
    float grazing=pow(1.-clamp(dot(eye, normal),0.,1.),3.);
    float course=floor(vRingGlass.y/3.2);
    float pane=floor((vRingGlass.x*.88-vRingGlass.z*.46)/2.15);
    float varyingPane=0.84+.16*fract(sin(pane*23.47+course*5.17)*21731.47);
    float silhouette=smoothstep(-.24,-.02,reflected.y);
    vec3 groundTone=vec3(.045,.047,.052);
    vec3 skyTone=mix(vec3(.36,.49,.58),vec3(.13,.30,.53),skyWeight);
    vec3 daytime=mix(groundTone,skyTone,silhouette);
    vec3 nightSky=mix(vec3(.014,.025,.041),vec3(.037,.062,.10),skyWeight);
    vec3 tint=mix(daytime,nightSky,ringNight);
    totalEmissiveRadiance+=tint*(.52+.35*grazing)*varyingPane;
   `);
 };
 return m;
}
