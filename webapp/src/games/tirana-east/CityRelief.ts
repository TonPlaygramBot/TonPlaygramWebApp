import * as T from 'three';
import { CITY_GRID as grid, cityAltitude, cityHeightField } from './cityTerrain.mjs';

// Three already expands batching, instancing, skinning and morphs before
// projection. Sample *after* those transforms, never at a cell's origin.
const header = `
uniform highp sampler2D tiranaMetres;
uniform float tiranaDatum;
vec2 tiranaSlope;
float tiranaLift(vec2 p) {
  vec2 uv = clamp((p - vec2(${grid.x}.,${grid.z}.)) / ${grid.step}., vec2(0.), vec2(${grid.nx-1}.,${grid.nz-1}.));
  ivec2 i = min(ivec2(uv), ivec2(${grid.nx-2},${grid.nz-2}));
  vec2 t = uv - vec2(i);
  bool upper = t.x + t.y > 1.;
  float base = texelFetch(tiranaMetres, i + (upper ? ivec2(1) : ivec2(0)), 0).r;
  float east = texelFetch(tiranaMetres, i + ivec2(1,0), 0).r;
  float south = texelFetch(tiranaMetres, i + ivec2(0,1), 0).r;
  tiranaSlope = (upper ? base-vec2(south,east) : vec2(east,south)-base) / ${grid.step}.;
  return base - tiranaDatum + dot(vec2(east,south)-base, upper ? 1.-t.yx : t);
}
`;
const project = T.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `
  float tiranaOffset = tiranaLift((modelMatrix * mvPosition).xz);
  mvPosition = modelViewMatrix * mvPosition;
  mvPosition.xyz += viewMatrix[1].xyz * tiranaOffset;
  #if defined(STANDARD) && !defined(FLAT_SHADED)
    // Inverse transpose of y += h(x,z). Vertical walls remain vertical.
    vec3 terrainGradient = mat3(viewMatrix) * vec3(tiranaSlope.x,0.,tiranaSlope.y);
    vNormal = normalize(vNormal - terrainGradient * dot(vNormal,viewMatrix[1].xyz));
  #endif`);
const world = T.ShaderChunk.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;',
  'worldPosition = modelMatrix * worldPosition; worldPosition.y += tiranaOffset;');
const sprite='vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );';
type Compile=T.Material['onBeforeCompile'];
type Draw=T.WebGLRenderer['renderBufferDirect'];

/** Shared world presentation for Tirana 27 and Racing. The game, physics
 * and stored positions use local height above the street. Translate to
 * observer-relative EGM2008 only for these two world passes, including depth.
 * No global ShaderChunk edits or persistent callbacks on shared materials. */
export class CityRelief {
  private readonly metres={value:null as T.DataTexture|null};
  private readonly datum={value:0};
  private readonly cameraPoint=new T.Vector3();
  private readonly seen=new WeakSet<T.Material>();
  private readonly adapters=new WeakMap<Compile,Compile>();
  private readonly keys=new WeakMap<T.Material['customProgramCacheKey'],T.Material['customProgramCacheKey']>();
  private adapter(original:Compile):Compile {
    const cached=this.adapters.get(original);
    if(cached)return cached;
    const {metres,datum}=this;
    const compose:Compile=function(this:T.Material,shader,renderer){
      original.call(this,shader,renderer);
      const source=shader.vertexShader;
      if(source.includes('#include <project_vertex>')){
        shader.vertexShader=header+source.replace('#include <project_vertex>',project).replace('#include <worldpos_vertex>',world);
      }else if(source.includes(sprite)){
        shader.vertexShader=header+source.replace(sprite,sprite+'\n mvPosition.xyz += viewMatrix[1].xyz * tiranaLift(modelMatrix[3].xz);');
      }else return;
      shader.uniforms.tiranaMetres=metres;
      shader.uniforms.tiranaDatum=datum;
    };
    this.adapters.set(original,compose);
    return compose;
  }
  private cacheKey(original:T.Material['customProgramCacheKey']){
    let key=this.keys.get(original);
    if(!key){
      const originals=this.originals;
      key=function(this:T.Material){
        const wrapped=this.onBeforeCompile;
        this.onBeforeCompile=originals.get(wrapped)??wrapped;
        try{return original.call(this)+':tirana-relief-v1';}
        finally{this.onBeforeCompile=wrapped;}
      };
      this.keys.set(original,key);
    }
    return key;
  }
  private readonly originals=new WeakMap<Compile,Compile>();
  draw(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera){
    if(!this.metres.value){
      const texture=new T.DataTexture(cityHeightField(),grid.nx,grid.nz,T.RedFormat,T.FloatType);
      texture.name='Tirana · terrain metres';texture.needsUpdate=true;
      this.metres.value=texture;
    }
    camera.getWorldPosition(this.cameraPoint);
    this.datum.value=cityAltitude(this.cameraPoint.x,this.cameraPoint.z);
    const direct=renderer.renderBufferDirect;
    const draw:Draw=(eye,world,geometry,material,object,group)=>{
      if(material.userData.tiranaAbsolute || (material as T.ShaderMaterial).isShaderMaterial){
        return direct.call(renderer,eye,world,geometry,material,object,group);
      }
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
      if(!this.seen.has(material)){
        this.seen.add(material);
        material.needsUpdate=true; // includes materials warmed by compileAsync
      }
      material.onBeforeCompile=this.adapter(compile);
      this.originals.set(material.onBeforeCompile,compile);
      material.customProgramCacheKey=this.cacheKey(key);
      try{direct.call(renderer,eye,world,geometry,material,object,group);}
      finally{material.onBeforeCompile=compile;material.customProgramCacheKey=key;}
    };
    renderer.renderBufferDirect=draw;
    try{renderer.render(scene,camera);}
    finally{renderer.renderBufferDirect=direct;}
  }
  dispose(){this.metres.value?.dispose();this.metres.value=null;}
}
