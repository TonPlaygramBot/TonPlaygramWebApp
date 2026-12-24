import * as T from 'three';

// Only the existing authored pane colours, not the dark ETC structure,
// cladding, frames or any unrelated style.
export function etcDowntownPane(style:string,color:number){
  return style==='etc'?(color===0x345663||color===0x435c68):
    style==='downtown-one'&&(color===0x355565||color===0x3f6370);
}
export function commercialGlassMaterial(color:number,night:{value:number}){
  const material=new T.MeshStandardMaterial({
    name:'Tirana:commercial:exterior-glazing',color,roughness:.24,metalness:0
  });
  material.customProgramCacheKey=()=> 'tirana-commercial-exterior-glazing-v1';
  material.onBeforeCompile=shader=>{
    if(!shader.fragmentShader.includes('#include <common>')||
       !shader.fragmentShader.includes('#include <lights_fragment_end>'))return;
    shader.uniforms.tiranaCommercialGlassNight=night;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float tiranaCommercialGlassNight;')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        #ifndef USE_ENVMAP
        // Approximate the existing exterior sky and ground reflection without
        // an extra texture/capture pass. A real environment map wins when present.
        vec3 commercialView=normalize(vViewPosition);
        vec3 commercialRay=inverseTransformDirection(reflect(-commercialView,normal),viewMatrix);
        float commercialHorizon=smoothstep(-.24,.09,commercialRay.y);
        float commercialHeight=smoothstep(.02,.91,commercialRay.y);
        vec3 commercialDay=mix(vec3(.18,.17,.15),
           mix(vec3(.47,.53,.60),vec3(.23,.42,.69),commercialHeight),commercialHorizon);
        vec3 commercialNight=mix(vec3(.013,.017,.023),
           mix(vec3(.048,.061,.082),vec3(.018,.028,.055),commercialHeight),commercialHorizon);
        float commercialCos=clamp(dot(normal,commercialView),0.,1.);
        float commercialFresnel=.04+.91*pow(1.-commercialCos,5.);
        reflectedLight.indirectSpecular+=mix(commercialDay,commercialNight,
            tiranaCommercialGlassNight)*commercialFresnel*.66;
        #endif
      `);
  };
  return material;
}
