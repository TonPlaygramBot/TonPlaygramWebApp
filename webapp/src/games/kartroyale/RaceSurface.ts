import type {RaceHeadlights} from './RaceHeadlights';
import * as T from 'three';
import type {RoadExposure} from '../tirana-environment/RoadExposure';
import type {Track} from './simulation.mjs';
import {circuitSides} from './trackEdges.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {warpAsphaltUV} from '../tirana-environment/asphaltWear.mjs';
import {asphaltWearShader} from '../tirana-environment/asphaltMask';
import {ASPHALT_SHOULDER_GLSL,STREET_MOTTLE_GLSL} from '../tirana-neighbourhood/asphaltShoulder';
import {URBAN_ASPHALT} from '../tirana-environment/urbanDaylight.mjs';
import {surfaceHeight} from './racingSurface.mjs';

const urbanAsphalt=(track:Track)=>!track.terrainMode && (!track.surface||track.surface==='asphalt');

/** The surface used by both the game and portable preview. Every triangle
 * faces upward, including locally reversed faces at folded ribbon joins. */
export function createRaceSurfaceGeometry(track:Track) {
  const count=track.points.length,sides=circuitSides(track.points,track.width/2);
  const positions:number[]=[],normals:number[]=[],uvs:number[]=[],indices:number[]=[];
  for(let i=0;i<=count;i++)for(const side of ['left','right'] as const){
    const p=sides[side][i%count];positions.push(p.x,ROAD_SURFACE_Y+surfaceHeight(track,p.x,p.z),p.z);normals.push(0,1,0);uvs.push(p.x/URBAN_ASPHALT.repeatMetres,p.z/URBAN_ASPHALT.repeatMetres);
  }
  const triangle=(a:number,b:number,c:number)=>{
    const ax=positions[a*3],az=positions[a*3+2];
    const up=(positions[b*3+2]-az)*(positions[c*3]-ax)-(positions[b*3]-ax)*(positions[c*3+2]-az);
    if(up<0)indices.push(a,c,b);else indices.push(a,b,c);
  };
  for(let i=0;i<count;i++){const a=i*2;triangle(a,a+2,a+1);triangle(a+1,a+2,a+3);}
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);
  if(urbanAsphalt(track)){
    // Match each mitered pair, including the loop seam. Width changes blend
    // across the existing triangles. No extra ribbon or changes to its UVs.
    const paths=new Int8Array((count+1)*4);
    // Distance down the centreline stays continuous across mitered bends.
    // Keep both edges on the same station as the road changes width.
    const markings=new Float32Array((count+1)*4);
    let station=0;
    for(let i=0;i<=count;i++){
      const point=track.points[i%count],previous=track.points[(i+count-1)%count];
      if(i)station+=Math.hypot(point.x-previous.x,point.z-previous.z);
      const width=point.width??track.width;
      markings[4*i]=markings[4*i+2]=station;
      markings[4*i+1]=markings[4*i+3]=width*.5;
      const bands=Math.max(1,Math.min(6,Math.round(width/3.1)));
      paths[4*i]=-1; paths[4*i+1]=bands;
      paths[4*i+2]=1; paths[4*i+3]=bands;
    }
    geometry.setAttribute('roadMarkings',new T.BufferAttribute(markings,2));
    geometry.setAttribute('raceWear',new T.BufferAttribute(paths,2));
  }
  if(track.terrainMode)geometry.computeVertexNormals();
  return geometry;
}


/** The event ribbon sits above the city asphalt. Apply the same finish there,
 * composing it before the rain film so puddle roughness remains authoritative. */
export function applyRaceAsphalt(track:Track,material:T.MeshStandardMaterial,exposure?:RoadExposure, lamps?:RaceHeadlights){
  if(!urbanAsphalt(track))return;
  const compile=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec2 raceWear;
        attribute vec2 roadMarkings;
        varying vec4 vRaceAsphalt;
        varying vec2 vRoadMarkings;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vRaceAsphalt=vec4(position.xz,raceWear);
        vRoadMarkings=roadMarkings;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec4 vRaceAsphalt;
        varying vec2 vRoadMarkings;
        #if defined(USE_MAP) && defined(HIGH_PRECISION)
          ${STREET_MOTTLE_GLSL}
          ${ASPHALT_SHOULDER_GLSL}
        #endif
        ${asphaltWearShader(material,shader,renderer)}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 asphaltTilt;
        vec2 trafficWear=tiranaAsphaltWear(vRaceAsphalt.xy,vRaceAsphalt.z,vRaceAsphalt.w,asphaltTilt);
        diffuseColor.rgb*=trafficWear.x;
        // Road paint follows the physical kerbs. Integrate its footprint
        // before it becomes subpixel and let exposed stone break up the paint.
        float halfWidth=vRoadMarkings.y;
        float across=abs(vRaceAsphalt.z)*halfWidth;
        float edge=halfWidth-across;
        float aa=clamp(fwidth(edge)*.55,.008,.18);
        float whiteLine=1.-smoothstep(.056-aa,.056+aa,abs(edge-.37));
        float along=vRoadMarkings.x;
        float longitudinal=clamp(fwidth(along),.02,2.);
        float dash=1.-smoothstep(1.4-longitudinal,1.4+longitudinal,abs(mod(along,9.)-4.5));
        float midLine=(1.-smoothstep(.055-aa,.055+aa,across))*dash*smoothstep(3.3,4.3,halfWidth);
        float paint=max(whiteLine,midLine)*(1.-smoothstep(.06,.18,aa))*
          (1.-smoothstep(.45,2.,longitudinal));
        float raceSediment=0.;
        #if defined(USE_MAP) && defined(HIGH_PRECISION)
          vec3 roadDx=dFdx(vRaceAsphalt.xyz),roadDy=dFdy(vRaceAsphalt.xyz);
          paint*=clamp(1.23-abs(sampledDiffuseColor.g-.11)*5.,.14,1.);
          if(abs(vRaceAsphalt.z)>.70){
            float pixel=max(length(roadDx.xy),length(roadDy.xy));
            float fade=1.-smoothstep(.006,.034,pixel);
            if(fade>0.){
              // Use the full resident asphalt tile's mean linear luminance.
              float grain=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722))/.10995;
              raceSediment=fade*tiranaAsphaltShoulder(vRaceAsphalt.xy,roadDx.xy,roadDy.xy,
                vRaceAsphalt.z,vec2(roadDx.z,roadDy.z),grain,fade,diffuseColor.rgb);
            }
          }
        #endif
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.49,.40),paint*.74);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor*=trafficWear.y;
        roughnessFactor=mix(roughnessFactor,.82,paint);
        roughnessFactor=max(roughnessFactor,roughness*.74);
        if(raceSediment>0.)roughnessFactor=min(roughness,roughnessFactor+roughness*.14*raceSediment);`);
    shader.fragmentShader=warpAsphaltUV(shader.fragmentShader,T.ShaderChunk,'vRaceAsphalt.xy','vRaceAsphalt.w');
    exposure?.bind(shader);
    lamps?.bind(shader);
  };
  material.customProgramCacheKey=()=>key+'-tirana-traffic-v4'+(exposure?'-exposure':'')+(lamps?'-headlights':'');
}
