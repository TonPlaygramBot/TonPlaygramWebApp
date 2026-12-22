import * as T from 'three';

type Lamp = {x:number;z:number;yaw:number;height:number;style:string};
const SIZE=256, METRES_PER_TEXEL=9, SPAN=SIZE*METRES_PER_TEXEL;

/** Far-field street pools are sampled only by the existing asphalt material.
 * This is a visual LOD: no geometry, point lights or shadow maps are added. */
export class AerialRoadLightmap {
 private readonly bytes=new Uint8Array(SIZE*SIZE*4);
 private readonly texture=new T.DataTexture(this.bytes,SIZE,SIZE);
 private readonly origin=new T.Vector2();
 private readonly level={value:0};
 constructor(material:T.MeshStandardMaterial){
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;
  this.texture.generateMipmaps=false;
  this.texture.needsUpdate=true;
  const compile=material.onBeforeCompile;
  const cacheKey=material.customProgramCacheKey();
  material.onBeforeCompile=(s,r)=>{
   compile.call(material,s,r);
   s.uniforms.aerialRoadMap={value:this.texture};
   s.uniforms.aerialRoadMin={value:this.origin};
   s.uniforms.aerialRoadLevel=this.level;
   s.fragmentShader=s.fragmentShader
     .replace('#include <common>',`#include <common>
       uniform sampler2D aerialRoadMap;
       uniform vec2 aerialRoadMin;
       uniform float aerialRoadLevel;`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
       if(aerialRoadLevel>0.002){
         vec2 roadUV=(vUrbanSurface-aerialRoadMin)/${SPAN.toFixed(1)};
         if(all(greaterThanEqual(roadUV,vec2(0.)))&&all(lessThanEqual(roadUV,vec2(1.)))){
           float pool=texture2D(aerialRoadMap,roadUV).r;
           totalEmissiveRadiance+=vec3(.105,.062,.029)*(pool*aerialRoadLevel);
         }
       }`);
  };
  material.customProgramCacheKey=()=>cacheKey+'-aerial-road-lightmap-v1';
  material.needsUpdate=true;
 }
 setStrength(strength:number){this.level.value=strength;}
 rebuild(center:{x:number;z:number},lamps:readonly Lamp[],count:number){
  const ox=Math.floor((center.x-SPAN/2)/METRES_PER_TEXEL)*METRES_PER_TEXEL;
  const oz=Math.floor((center.z-SPAN/2)/METRES_PER_TEXEL)*METRES_PER_TEXEL;
  this.origin.set(ox,oz);
  this.bytes.fill(0);
  for(let i=0;i<count;i++){
   const light=lamps[i],crown=light.style==='lana-boulevard-crown';
   const reach=crown?0:1.35;
   const px=(light.x+Math.cos(light.yaw)*reach-ox)/METRES_PER_TEXEL-.5;
   const pz=(light.z-Math.sin(light.yaw)*reach-oz)/METRES_PER_TEXEL-.5;
   const radius=(crown?28:23)/METRES_PER_TEXEL;
   const left=Math.max(0,Math.ceil(px-radius)),right=Math.min(SIZE-1,Math.floor(px+radius));
   const near=Math.max(0,Math.ceil(pz-radius)),far=Math.min(SIZE-1,Math.floor(pz+radius));
   const inverseR2=1/(radius*radius);
   for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
    const d2=((x-px)**2+(z-pz)**2)*inverseR2;
    if(d2>=1)continue;
    const f=1-d2;
    const value=Math.round(255*f*f);
    const offset=(z*SIZE+x)*4;
    // Peak-preserving blend avoids blowing out overlapping estimated fixtures.
    if(value>this.bytes[offset])this.bytes[offset]=value;
   }
  }
  this.texture.needsUpdate=true;
 }
 dispose(){this.texture.dispose();}
}
