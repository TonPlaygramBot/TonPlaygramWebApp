import * as T from 'three';

// A single small, mipmapped field for the whole city. R stores overlapping
// blades from dark roots to lit tips. GBA supply independent density and
// direction samples at metre and neighbourhood scales.
function makeField(){
  const size=256, pixels=new Uint8Array(size*size*4);
  let seed=72831;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=32+random()*50;
    for(let c=1;c<4;c++)pixels[i+c]=random()*256;
  }
  // Wrap individual strokes across all edges, including the corners.
  for(let i=0;i<17500;i++){
    const x=random()*size,z=random()*size,angle=random()*Math.PI*2;
    const u=Math.cos(angle),v=Math.sin(angle),length=4+random()*12;
    const bend=(random()-.5)*.45,light=.44+.56*random();
    for(let j=0;j<length;j++){
      const t=j/length,offset=bend*j*t;
      const a=Math.floor(x+j*u-offset*v)&255,b=Math.floor(z+j*v+offset*u)&255;
      pixels[(a+b*size)*4]=(92+160*t)*light;
    }
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

let field:T.DataTexture|undefined,owners=0;
const turf=/* glsl */`
  // Each transform has a different rotation and period. Long gradients
  // guide the small patches, so neither follows the grid of terrain tiles.
  vec3 broad = texture2D(tiranaGrass, vGrassMetres * mat2(.78,.63,-.63,.78) / 2981.).gba - .5;
  vec2 p = vGrassMetres + broad.xy * 2.4;
  vec3 clusters = texture2D(tiranaGrass, p * mat2(.94,-.34,.34,.94) / 464.).gba - .5;
  vec2 grassUV = (p + clusters.xy * .49) * .32;
  vec3 soil = vec3(.19);
  #ifdef USE_MAP
    soil = texture2D(map, grassUV).rgb;
  #endif
  float blades = texture2D(tiranaGrass, grassUV * 3.39).r;
  float grain = dot(soil,vec3(.36,.55,.09));
  float dry = smoothstep(-.38,.45,broad.z + .54*clusters.z + .75*(grain-.19));
  vec3 meadow = mix(vec3(.85,1.,1.09),vec3(1.70,.97,1.06),dry);
  diffuseColor.rgb *= meadow * (.032 + .70*blades + .56*grain) * (1. + .32*broad.y + .30*clusters.y);
`;

// Maintained park lawns use a 2 m leaf/blade scan instead of the rocky
// path soil. Keep all three maps on the same coordinates.
const parkTurf=/* glsl */`
  vec2 p=vGrassMetres;
  vec2 broad=texture2D(tiranaGrass,p*mat2(.78,.63,-.63,.78)/1890.).gb-.5;
  vec2 clusters=texture2D(tiranaGrass,p*mat2(.94,-.34,.34,.94)/420.).ga-.5;
  vec2 grassUV=(p+.32*broad+.12*clusters)*.5;
  vec3 lawn=vec3(.146,.228,.073);
  #ifdef USE_MAP
    lawn=texture2D(map,grassUV).rgb;
  #endif
  float blades=texture2D(tiranaGrass,grassUV*2.5).r;
  float dry=smoothstep(-.29,.39,broad.y+.42*clusters.y);
  vec3 tone=mix(vec3(.95,1.05,.92),vec3(1.12,1.,.87),dry);
  diffuseColor.rgb*=lawn*tone*(.92+.15*blades+.14*clusters.x);
`;

/** Use the same continuous field on translated terrain cells, river banks,
 * clipped parks and planting islands. Only the presentation changes. */
export function grassSurface(material:T.MeshStandardMaterial,profile:'terrain'|'park'='terrain'){
  const park=profile==='park';
  const texture=field??=makeField();
  owners++;
  const release=()=>{
    material.removeEventListener('dispose',release);
    owners--;
    if(owners===0){texture.dispose();field=undefined;}
  };
  material.addEventListener('dispose',release);
  material.color.set(park?0xc6d1ab:0x718c51);
  material.customProgramCacheKey=()=> park?'tirana-park-leafy-grass-v1':'tirana-grass-metres-v1';
  material.onBeforeCompile=shader=>{
    if(!shader.vertexShader.includes('#include <begin_vertex>') ||
       !shader.fragmentShader?.includes('#include <map_fragment>'))return;
    shader.uniforms.tiranaGrass={value:texture};
    shader.vertexShader='varying vec2 vGrassMetres;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vGrassMetres = (modelMatrix * vec4(transformed,1.)).xz;');
    // Keep normal, tangent frame and roughness registered to the same scan.
    shader.fragmentShader='varying vec2 vGrassMetres;\nuniform sampler2D tiranaGrass;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',park?parkTurf:turf)
      .replace('#include <roughnessmap_fragment>',T.ShaderChunk.roughnessmap_fragment.replaceAll('vRoughnessMapUv','grassUV'))
      .replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replaceAll('vNormalMapUv','grassUV'))
      .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','grassUV'));
  };
}
