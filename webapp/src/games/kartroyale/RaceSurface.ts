import * as T from 'three';
import type {Track} from './simulation.mjs';
import {circuitSides} from './trackEdges.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {ASPHALT_WEAR_GLSL,warpAsphaltUV} from '../tirana-environment/asphaltWear.mjs';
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
    for(let i=0;i<=count;i++){
      const width=track.points[i%count].width??track.width;
      const bands=Math.max(1,Math.min(6,Math.round(width/3.1)));
      paths[4*i]=-1; paths[4*i+1]=bands;
      paths[4*i+2]=1; paths[4*i+3]=bands;
    }
    geometry.setAttribute('raceWear',new T.BufferAttribute(paths,2));
  }
  if(track.terrainMode)geometry.computeVertexNormals();
  return geometry;
}


/** The event ribbon sits above the city asphalt. Apply the same finish there,
 * composing it before the rain film so puddle roughness remains authoritative. */
export function applyRaceAsphalt(track:Track,material:T.MeshStandardMaterial){
  if(!urbanAsphalt(track))return;
  const compile=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec2 raceWear;
        varying vec4 vRaceAsphalt;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vRaceAsphalt=vec4(position.xz,raceWear);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec4 vRaceAsphalt;
        ${ASPHALT_WEAR_GLSL}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 asphaltTilt;
        vec2 trafficWear=tiranaAsphaltWear(vRaceAsphalt.xy,vRaceAsphalt.z,vRaceAsphalt.w,asphaltTilt);
        diffuseColor.rgb*=trafficWear.x;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor*=trafficWear.y;
        roughnessFactor=max(roughnessFactor,roughness*.74);`);
    shader.fragmentShader=warpAsphaltUV(shader.fragmentShader,T.ShaderChunk,'vRaceAsphalt.xy','vRaceAsphalt.w');
  };
  material.customProgramCacheKey=()=>key+'-tirana-traffic-v2';
}
