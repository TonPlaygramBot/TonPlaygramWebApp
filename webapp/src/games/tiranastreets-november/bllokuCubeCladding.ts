import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const CUBE_WAY='1107576203';
const ANCHOR:[number,number]=[-227.66,712.20];
const MODULE=1.10, RETAIL_HEAD=5.35;
type Shell={id:string;name?:string;h:number;p:number[][]};

function archivedCube(shell:Shell){
  return String(shell.id)===CUBE_WAY &&shell.p.length===5 &&
    shell.p.some(p=>Math.hypot(p[0]-ANCHOR[0],p[1]-ANCHOR[1])<.35) &&
    Number.isFinite(shell.h)&&shell.h>=27&&shell.h<=33;
}

/** Lightweight second-skin appearance on the exact Rainbow Center façade.
 * The actual curtain wall, retail/store entrances and game collider are not
 * replaced. This is a surface proxy for the observed folds, not sheet geometry. */
export function bllokuCubeCladding(shell:Shell){
  if(!archivedCube(shell))return undefined;
  const positions:number[]=[],normals:number[]=[],coords:number[]=[],index:number[]=[];
  for(const edge of facadeEdges(shell.p)){
    if(edge.length<1)continue;
    const points=[
      [edge.a[0],RETAIL_HEAD,edge.a[1]],[edge.b[0],RETAIL_HEAD,edge.b[1]],
      [edge.b[0],shell.h-.035,edge.b[1]],[edge.a[0],shell.h-.035,edge.a[1]]
    ];
    const start=positions.length/3;
    for(let j=0;j<4;j++){
      const [x,y,z]=points[j];
      positions.push(x+.110*edge.nx,y,z+.110*edge.nz);
      normals.push(edge.nx,0,edge.nz);
      coords.push(j===0||j===3?0:edge.length/MODULE,(y-RETAIL_HEAD)/MODULE);
    }
    const facing=edge.uz*edge.nx-edge.ux*edge.nz;
    index.push(...(facing>0?[start,start+2,start+1,start,start+3,start+2]:[start,start+1,start+2,start,start+2,start+3]));
  }
  const geometry=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    .setAttribute('cubePanel',new T.Float32BufferAttribute(coords,2)).setIndex(index);
  geometry.computeBoundingSphere();
  const material=new T.MeshStandardMaterial({color:0xa3967f,roughness:.58,metalness:.16});
  material.name='Tirana:Blloku Cube:folded aluminium';
  material.customProgramCacheKey=()=> 'tirana-blloku-cube-cladding-v2';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec2 cubePanel; varying vec2 vCubePanel;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCubePanel=cubePanel;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 vCubePanel;')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=fract(vCubePanel);
        vec2 tile=floor(vCubePanel);
        vec2 px=fwidth(vCubePanel);
        float screenCell=max(px.x,px.y);
        float detail=1.-smoothstep(.055,.32,screenCell);
        float flip=mod(tile.x+tile.y,2.);
        q.x=mix(q.x,1.-q.x,flip);
        float antialias=max(screenCell*.48,.006);
        float diagonal=q.y-q.x;
        float fold=smoothstep(-antialias,antialias,diagonal);
        float crossFold=smoothstep(-antialias,antialias,q.y+q.x-1.);
        float seam=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
        float clear=1.-smoothstep(.015-antialias,.015+antialias,seam);
        // Slight, material-level tone variation (no painted logos or signs).
        float patina=fract(sin(dot(tile,vec2(23.14,73.33)))*15278.34);
        vec3 cold=vec3(.39,.40,.39), warm=vec3(.57,.45,.28), notch=vec3(.068,.078,.081);
        // Stefano Boeri Architetti, Blloku Cube (2017–2025), public
        // project description: folded aluminium over a glass curtain wall.
        // https://www.stefanoboeriarchitetti.net/en/project/blloku-cube/
        // Suggest recessed glass optically in the existing surface proxy;
        // no actual transparency or new mesh.
        vec3 recessedGlass=vec3(.072,.10,.112);
        vec3 metal=mix(cold,warm,fold);
        metal*=.86+.16*patina;
        float underFold=(1.-fold)*crossFold;
        metal=mix(metal,recessedGlass,.92*underFold);
        metal=mix(metal,notch,clear*.64);
        diffuseColor.rgb=mix(vec3(.36,.32,.25),metal,detail);
        // Authored PBR response, not manufacturer measurements. Preserve the
        // previous scalar response at distance and on the dark joint lines.
        float cubeSurfaceWeight=detail*(1.-clear);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,mix(.43,.26,underFold),cubeSurfaceWeight);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,mix(.48,.06,underFold),cubeSurfaceWeight);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 cx=dFdx(-vViewPosition), cy=dFdy(-vViewPosition);
        vec2 ux=dFdx(vCubePanel), uy=dFdy(vCubePanel);
        vec3 tangent=cross(cy,normal)*ux.x+cross(normal,cx)*uy.x;
        vec3 up=cross(cy,normal)*ux.y+cross(normal,cx)*uy.y;
        float basis=max(dot(tangent,tangent),dot(up,up));
        vec2 relief=vec2(mix(.44,-.39,fold)*(1.-2.*flip),mix(.22,-.17,crossFold));
        if(basis>1.e-12) normal=normalize(normal+(tangent*relief.x+up*relief.y)*inversesqrt(basis)*detail*(1.-underFold));
      `);
  };
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Tirana: Blloku Cube folded aluminium';
  mesh.receiveShadow=true;
  return mesh;
}
