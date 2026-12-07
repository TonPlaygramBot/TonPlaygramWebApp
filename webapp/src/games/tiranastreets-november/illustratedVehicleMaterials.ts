import * as T from 'three';

type Finish='paint'|'rubber'|'upholstery'|'glass'|'mixed'|'marking';
// Some cars bake trim, lettering, lights or insignia into one atlas. Keep that
// semantic colour/alpha instead of replacing it blindly with a single swatch.
export function vehicleFinish(name:string):Finish {
  const id=name.toLowerCase();
  if(/licen[cs]e|plate|digits|badge|logo|livery|decal|emblem|head.?light|tail.?light|brake.?light|reflector|signal|clignotant|feux|phare|lanterna/.test(id))return 'marking';
  if(/glass|window|vidro|vitre|windscreen/.test(id))return 'glass';
  if(/^(?:car.?paint|paint(?:[ _0-9]|$)|body(?:_color|_blue|_noir)?$|pintura(?:[_. ]|$))|(?:^|[0-9_])paint_material$/.test(id))return 'paint';
  if(/tyre and|tire and/.test(id))return 'mixed'; // includes the visible alloy rim
  if(/tire|tyre|pneu|borracha|rubber/.test(id))return 'rubber';
  if(/leather|upholstery|carpet|floormat|s(i|iè)ege/.test(id))return 'upholstery';
  return 'mixed';
}

const finishes=new WeakMap<T.MeshStandardMaterial,Finish>();
function applyFinish(material:T.MeshStandardMaterial,family:Finish) {
  if(finishes.has(material)||family==='marking')return false;
  // Stay out of material-specific programs and preserve actual glass/atlas alpha.
  if(material.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
     material.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey)return false;
  const generated=!material.transparent&&material.alphaTest===0&&['paint','rubber','upholstery'].includes(family);
  const pane=family==='glass';
  material.onBeforeCompile=shader=>{
    // No new attributes, render passes or maps. For opaque identified solid
    // surfaces we replace photo sampling with generated geometry-space bands,
    // preserving the selected paint colour and authored mesh/UV/number plates.
    if(generated){
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 tpgCarSurface;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\ntpgCarSurface = position;');
      const pattern=family==='paint'
        ?'0.93 + 0.11 * smoothstep(0.13, 0.46, abs(tpgCarSurface.y + tpgCarSurface.x * 0.08))'
        :family==='rubber'
          ?'0.86 + 0.13 * smoothstep(-0.5, 0.5, sin((tpgCarSurface.x + tpgCarSurface.z)*33.0))'
          :'0.89 + 0.13 * smoothstep(-0.5, 0.5, sin(tpgCarSurface.y * 23.0))';
      const base=family==='rubber'
        ?'mix(diffuseColor.rgb, vec3(0.028, 0.033, 0.039), 0.97)'
        :'diffuseColor.rgb';
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec3 tpgCarSurface;')
        .replace('#include <map_fragment>',`diffuseColor.rgb = ${base} * (${pattern});`)
        .replace('#include <normal_fragment_maps>','')
        .replace('#include <roughnessmap_fragment>',`float roughnessFactor = max(roughness, ${family==='paint'?'0.53':'0.86'});`)
        .replace('#include <metalnessmap_fragment>',`float metalnessFactor = min(metalness, ${family==='paint'?'0.32':'0.08'});`);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      {
        const vec3 tpgLumWeights = vec3(0.2126, 0.7152, 0.0722);
        float tpgLum = dot(outgoingLight, tpgLumWeights);
        float tpgRatio = tpgLum / max(0.045, dot(diffuseColor.rgb, tpgLumWeights));
        float tpgAA = clamp(fwidth(tpgRatio)*1.25, 0.04, 0.18);
        float tpgBand = 0.77 + 0.26*smoothstep(0.75-tpgAA,0.75+tpgAA,tpgRatio)
                             + 0.10*smoothstep(1.50-tpgAA,1.50+tpgAA,tpgRatio);
        vec3 tpgCool = vec3(0.87,0.96,1.11);
        vec3 tpgWarm = vec3(1.11,1.03,0.91);
        vec3 tpgTint = mix(tpgCool,tpgWarm,smoothstep(0.45,1.6,tpgRatio));
        vec3 tpgChroma = mix(vec3(tpgLum),outgoingLight,${pane?'1.05':'1.16'});
        outgoingLight = mix(outgoingLight,max(vec3(0.0),tpgChroma*tpgTint*tpgBand),${pane?'0.17':generated?'0.57':'0.40'});
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>`tpg-illustrated-car-v1:${family}:${generated}`;
  material.needsUpdate=true;
  finishes.set(material,family);
  return true;
}

export function illustrateVehicleMaterials(root:T.Object3D) {
  const materials=new Set<T.Material>();
  root.traverse(object=>{
    if(object instanceof T.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);
  });
  let illustrated=0;
  for(const material of materials)if(material instanceof T.MeshStandardMaterial&&applyFinish(material,vehicleFinish(material.name)))illustrated++;
  return illustrated;
}

/** A damaged chassis may make its own material copy; keep the same look. */
export function copyIllustratedVehicleMaterial(source:T.Material,target:T.Material) {
  if(source instanceof T.MeshStandardMaterial&&target instanceof T.MeshStandardMaterial){
    const finish=finishes.get(source);
    if(finish)applyFinish(target,finish);
  }
}
