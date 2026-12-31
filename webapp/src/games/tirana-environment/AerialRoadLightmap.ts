import * as T from 'three';

type Lamp = {x:number;z:number;yaw:number;height:number;style:string};
const SIZE=256, METRES_PER_TEXEL=9, SPAN=SIZE*METRES_PER_TEXEL;
const STREET_TEXEL=2, STREET_SPAN=SIZE*STREET_TEXEL;

/** Far-field street pools are sampled only by the existing asphalt material.
 * This is a visual LOD: no geometry, point lights or shadow maps are added. */
export class AerialRoadLightmap {
 // R = aerial footprint, G = higher resolution pools beyond the local lights.
 private readonly bytes=new Uint8Array(SIZE*SIZE*2);
 private readonly texture=new T.DataTexture(this.bytes,SIZE,SIZE,T.RGFormat);
 private readonly streetGrid=new T.Vector4(0,0,0,0); // origin XZ, intensity, reach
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
   s.uniforms.streetGrid={value:this.streetGrid};
   s.fragmentShader=s.fragmentShader
     .replace('#include <common>',`#include <common>
       uniform sampler2D aerialRoadMap;
       uniform vec2 aerialRoadMin;
       uniform float aerialRoadLevel;
       uniform vec4 streetGrid;`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
       if(aerialRoadLevel>0.002){
         vec2 roadUV=(vUrbanSurface-aerialRoadMin)/${SPAN.toFixed(1)};
         if(all(greaterThanEqual(roadUV,vec2(0.)))&&all(lessThanEqual(roadUV,vec2(1.)))){
           float pool=texture2D(aerialRoadMap,roadUV).r;
           totalEmissiveRadiance+=vec3(.105,.062,.029)*(pool*aerialRoadLevel);
         }
       }
       if(streetGrid.z>0.002){
         vec2 offsetXZ=vUrbanSurface-cameraPosition.xz;
         float d2=dot(offsetXZ,offsetXZ);
         float reach2=streetGrid.w*streetGrid.w;
         // Crossfade as the real local point lights fall away at 24–48 m.
         float weight=smoothstep(576.,2304.,d2)*(1.-smoothstep(.45*reach2,reach2,d2));
         if(weight>0.){
           vec2 uv=(vUrbanSurface-streetGrid.xy)/${STREET_SPAN.toFixed(1)};
           float pool=texture2D(aerialRoadMap,uv).g;
           totalEmissiveRadiance+=diffuseColor.rgb*vec3(.75,.52,.31)*(pool*weight*streetGrid.z);
         }
       }`);
  };
  material.customProgramCacheKey=()=>cacheKey+'-aerial-road-lightmap-v2';
  material.needsUpdate=true;
 }
 setStrength(strength:number){this.level.value=strength;}
 // Reuse the current fixture selection. Texels stay aligned to the world
 // across updates, and camera rotation or a time change needs no upload.
 setStreet(center:{x:number;z:number},lamps:readonly Lamp[],strength:number,battery:boolean){
  const grid=this.streetGrid;
  if(!lamps.length){grid.z=grid.w=0;return;}
  grid.z=strength;
  if(strength<=.002)return;
  const reach=battery?125:175;
  const dx=center.x-grid.x-STREET_SPAN/2,dz=center.z-grid.y-STREET_SPAN/2;
  if(grid.w===reach&&dx*dx+dz*dz<24*24)return;
  const ox=Math.floor((center.x-STREET_SPAN/2)/STREET_TEXEL)*STREET_TEXEL;
  const oz=Math.floor((center.z-STREET_SPAN/2)/STREET_TEXEL)*STREET_TEXEL;
  grid.set(ox,oz,strength,reach);
  this.stamp(ox,oz,lamps,lamps.length,1);
 }
 rebuild(center:{x:number;z:number},lamps:readonly Lamp[],count:number){
  const ox=Math.floor((center.x-SPAN/2)/METRES_PER_TEXEL)*METRES_PER_TEXEL;
  const oz=Math.floor((center.z-SPAN/2)/METRES_PER_TEXEL)*METRES_PER_TEXEL;
  this.origin.set(ox,oz);
  this.stamp(ox,oz,lamps,count,0);
 }
 private stamp(ox:number,oz:number,lamps:readonly Lamp[],count:number,channel:0|1){
  const texel=channel===0?METRES_PER_TEXEL:STREET_TEXEL;
  // Include the whole 24 m camera travel and the largest pool before
  // rejecting distant fixtures in the much wider street geometry list.
  const maxRadius2=(this.streetGrid.w+24+19)**2;
  for(let i=channel;i<this.bytes.length;i+=2)this.bytes[i]=0;
  for(let i=0;i<count;i++){
   const light=lamps[i],crown=light.style==='lana-boulevard-crown';
   if(channel===1&&((light.x-ox-STREET_SPAN/2)**2+(light.z-oz-STREET_SPAN/2)**2)>maxRadius2)continue;
   const reach=crown?0:1.35;
   const px=(light.x+Math.cos(light.yaw)*reach-ox)/texel-.5;
   const pz=(light.z-Math.sin(light.yaw)*reach-oz)/texel-.5;
   const radius=(channel===0?(crown?28:23):(crown?19:14))/texel;
   const left=Math.max(0,Math.ceil(px-radius)),right=Math.min(SIZE-1,Math.floor(px+radius));
   const near=Math.max(0,Math.ceil(pz-radius)),far=Math.min(SIZE-1,Math.floor(pz+radius));
   const inverseR2=1/(radius*radius);
   for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
    const d2=((x-px)**2+(z-pz)**2)*inverseR2;
    if(d2>=1)continue;
    const f=1-d2;
    const value=Math.round(255*f*f);
    const offset=(z*SIZE+x)*2+channel;
    // Peak-preserving blend avoids blowing out overlapping estimated fixtures.
    if(value>this.bytes[offset])this.bytes[offset]=value;
   }
  }
  this.texture.needsUpdate=true;
 }
 dispose(){this.texture.dispose();}
}
