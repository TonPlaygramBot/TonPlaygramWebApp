import * as T from 'three';
import {sunlitLeafEdges} from './leafCardShape';

// Instanced leaf meshes are rooted in the same city frame, with a random yaw
// and a model-specific Y and XZ scale. Pull the street-space wind direction
// back into that basis. Both the soft gust and the quicker tip movement travel
// past the row, without turning the whole crown or shifting its branches.
const movement=`
#ifdef USE_INSTANCING
  vec2 delta = instanceMatrix[3].xz - canopyWind.zw;
  float reach = canopyWind.y * (1. - smoothstep(900.,3600.,dot(delta,delta)));
  if (reach > 0.) {
    vec3 shoot = position * canopyScale.xyx;
    float flex = smoothstep(.29,1.04,shoot.y);
    float phase = dot(instanceMatrix[3].xz, vec2(-.035,.013));
    vec2 cycle = fract(canopyWind.x * vec2(.29,1.37) + phase +
      vec2(.12*shoot.y,dot(shoot,vec3(1.21,1.6,-.85))));
    // Smoothed triangle waves have zero velocity at the turning points.
    vec2 wave = 1. - 4. * abs(cycle-.5);
    wave *= 1.5 - .5*wave*wave;
    float push = reach * (.26+.74*flex) * (.077*wave.x + .019*wave.y);
    vec2 east = instanceMatrix[0].xz;
    vec2 wind = vec2(.92,-.35);
    transformed.xz += vec2(dot(east,wind),dot(instanceMatrix[2].xz,wind))
                      * (push / max(.01,dot(east,east)));
    transformed.y += push * .16 / max(.1,abs(instanceMatrix[1].y));
  }
#endif`;

// Bake the sense of shade under the branch junctions into existing colours.
// Retain the caller's direct and transmitted sunlight and any shadow maps.
const shading=`
#if defined(USE_INSTANCING_COLOR)
  vec3 shootLight = position * canopyScale.xyx;
  float edgeLight = smoothstep(.18,.95, shootLight.y+.82*dot(shootLight.xz,shootLight.xz));
  vColor.rgb *= mix(vec3(.56,.70,.78),vec3(1.17,1.09,.97),edgeLight);
#endif`;

export class CanopyBreeze {
  private battery=false;
  private edgeMaterials=new Set<T.MeshStandardMaterial>();
  private wind={value:new T.Vector4(0,0,0,0)};
  private reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  private shadows=new Map<T.MeshStandardMaterial,T.MeshDepthMaterial>();

  update(seconds:number,battery:boolean,viewer:{x:number;z:number}){
    if(this.battery!==battery){
      this.battery=battery;
      // Keep the original battery program, without an extra per-pixel branch.
      for(const material of this.edgeMaterials)material.needsUpdate=true;
    }
    // Both frequencies repeat at 100 s. Limit the magnitude of the uniform
    // for long rides and respect the simulation clock on pause and restart.
    const active=!battery&&!this.reduced?.matches&&Number.isFinite(seconds);
    this.wind.value.set(active?seconds%100:0,active?1:0,viewer.x,viewer.z);
  }

  private patch(material:T.Material,scale:T.IUniform<T.Vector2>,depth:boolean){
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    const wind=this.wind;
    const leaves=!depth && material instanceof T.MeshStandardMaterial &&
      !!material.map && material.alphaTest>0 && !material.transparent;
    if(leaves)this.edgeMaterials.add(material);
    const rim=()=>leaves && !this.battery;
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      shader.uniforms.canopyWind=wind;
      shader.uniforms.canopyScale=scale;
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nuniform vec4 canopyWind; uniform vec2 canopyScale;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+movement);
      if(rim())shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',sunlitLeafEdges);
      if(!depth)shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\n'+shading);
    };
    material.customProgramCacheKey=()=>key+':tirana-leaf-flex-v1'+(rim()?':sunlit-leaf-edge-v1':'');
  }

  // The supplementary sprays deliberately do not cast a second shadow.
  paint(material:T.MeshStandardMaterial){
    this.patch(material,{value:new T.Vector2(1,1)},false);
  }

  bind(mesh:T.InstancedMesh,diameter=1,height=1){
    const material=mesh.material;
    if(!(material instanceof T.MeshStandardMaterial))return;
    let depth=this.shadows.get(material);
    if(!depth){
      const scale={value:new T.Vector2(1/diameter,1/height)};
      this.patch(material,scale,false);
      // Three copies the source alpha map and cutoff into the custom depth
      // pass. Keep its projection chunk available to the CityRelief wrapper.
      depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
      this.patch(depth,scale,true);
      this.shadows.set(material,depth);
    }
    mesh.customDepthMaterial=depth;
  }

  dispose(){
    for(const depth of this.shadows.values())depth.dispose();
    this.shadows.clear();
    this.edgeMaterials.clear();
  }
}
