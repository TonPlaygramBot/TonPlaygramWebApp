import * as T from 'three';
const TRANSIT_METAL_SCAN='/assets/tirana-streets/city-realism/transit-metal-scan-128.png';

/** Only the existing explicit stainless rods get the measured Metal Plate 02
 * channels (B relative luminance, A roughness) derived from the existing licensed bench
 * atlas. No material changes to ink, anchors or reflectors in this batch. */
export function transitRodFinish(mesh:T.InstancedMesh,base:T.MeshStandardMaterial,
 load=(url:string)=>new T.TextureLoader().loadAsync(url)){
 const tags=new T.InstancedBufferAttribute(new Uint8Array(mesh.instanceMatrix.count),1);
 tags.setUsage(T.DynamicDrawUsage);mesh.geometry.setAttribute('transitRodFinish',tags);
 const material=base.clone();mesh.material=material;
 const scan={value:null as T.Texture|null},active={value:0};
 let requested=false,dead=false,allow=false;
 material.customProgramCacheKey=()=> 'tirana-transit-rod-scan-v1';
 material.onBeforeCompile=shader=>{
  shader.uniforms.transitRodScan=scan;shader.uniforms.transitRodActive=active;
  const io='varying vec3 vRodMetres; varying float vRodFinish; varying float vRodSeed;\n';
  shader.vertexShader='attribute float transitRodFinish;\n'+io+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vRodMetres=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vRodFinish=transitRodFinish;
    vRodSeed=fract(dot(instanceMatrix[3].xyz,vec3(.183,.729,.371)));
  `);
  shader.fragmentShader='uniform sampler2D transitRodScan; uniform float transitRodActive;\n'+io+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float rodDetail=0.,rodRough=.65;
    if(transitRodActive>.5&&vRodFinish>.5){
     vec3 footprint=fwidth(vRodMetres);
     float pixel=max(footprint.x,max(footprint.y,footprint.z));
     rodDetail=1.-smoothstep(.003,.028,pixel);
     if(rodDetail>.001){
      // Repeat a narrow physical strip of the measured metal; the local
      // projected coordinates avoid the cylindrical atan seam.
      vec2 uv=vec2((vRodMetres.x+.47*vRodMetres.z)/.12,vRodMetres.y/.48)+vRodSeed;
      vec4 measured=texture2D(transitRodScan,uv);
      diffuseColor.rgb*=mix(1.,.84+.32*measured.b,rodDetail*.72);
      rodRough=mix(.41,clamp(measured.a,.26,.83),.42);
     }
    }
   `)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,rodRough,rodDetail);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     metalnessFactor=mix(metalnessFactor,.5,rodDetail);`);
 };
 const retire=()=>{if(dead)return;dead=true;active.value=0;scan.value?.dispose();scan.value=null;material.removeEventListener('dispose',retire);};
 material.addEventListener('dispose',retire);
 return {tags,material,
  update(battery:boolean,viewer:{x:number;z:number}){
   if(dead)return;
   tags.clearUpdateRanges();
   if(mesh.count){tags.addUpdateRange(0,mesh.count);tags.needsUpdate=true;}
   allow=false;
   if(!battery)for(let i=0;i<mesh.count;i++)if(tags.getX(i)===1){
    const m=mesh.instanceMatrix.array,off=i*16;
    if(Math.hypot(m[off+12]-viewer.x,m[off+14]-viewer.z)<24){allow=true;break;}
   }
   active.value=allow&&scan.value?1:0;
   if(!allow||requested)return;
   requested=true;
   void load(TRANSIT_METAL_SCAN).then(texture=>{
    if(dead){texture.dispose();return;}
    if(texture.image?.width!==128||texture.image?.height!==128){texture.dispose();return;}
    texture.colorSpace=T.NoColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
    scan.value=texture;active.value=allow?1:0;
   }).catch(()=>{/* Original matte stays exactly as it was. */});
  },
  dispose(){if(!dead)material.dispose();}
 };
}
