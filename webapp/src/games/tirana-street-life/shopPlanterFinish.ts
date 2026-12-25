import * as T from 'three';
import {shopPlanterClayScan} from './shopPlanterClayScan';

// Smooth only vertices which already meet inside each individual leaf or
// flower; do not change the mesh, pot, stem or another neighbouring leaf.
export function smoothShopPlanterFoliage(geometry:T.BufferGeometry){
 const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),f=geometry.getAttribute('planterFinish');
 const face=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),normal=new T.Vector3();
 const average=(start:number,count:number)=>{
  const groups=new Map<string,T.Vector3>();
  const key=(i:number)=>p.getX(i)+','+p.getY(i)+','+p.getZ(i);
  for(let i=start;i<start+count;i+=3){
   a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
   const weight=face.subVectors(b,a).cross(c.sub(a)).length();
   for(let j=i;j<i+3;j++){
    const k=key(j),sum=groups.get(k)??new T.Vector3();
    sum.addScaledVector(normal.fromBufferAttribute(n,j),weight);groups.set(k,sum);
   }
  }
  for(let i=start;i<start+count;i++){
   const sum=groups.get(key(i))!;
   if(sum.lengthSq()>1e-10){
    normal.copy(sum).normalize();
    // Every original triangle must retain a compatible facing normal.
    if(normal.dot(face.fromBufferAttribute(n,i))>.15)n.setXYZ(i,normal.x,normal.y,normal.z);
   }
  }
 };
 for(let i=0;i<p.count;){
  const code=f.getX(i);
  if(code===4){average(i,12);i+=12;}
  else if(code===6){average(i,21);i+=21;}
  else i+=3;
 }
 return geometry;
}

/** The existing ordinary entrance pot has separate clay, soil, leaves, stems
 * and petals. One opaque instanced draw; only the clay samples the local scan.
 * Local coordinates repeat consistently at every planted shop, with derivative
 * fading so millimetre-sized pores and veins do not shimmer on distant phones. */
export function shopPlanterMaterial(){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,side:T.DoubleSide});
 const clayScan=shopPlanterClayScan();
 const retire=()=>{clayScan.dispose();material.removeEventListener('dispose',retire);};
 material.addEventListener('dispose',retire);
 material.customProgramCacheKey=()=> 'tirana-shop-planter-finish-v2';
 material.onBeforeCompile=shader=>{
  shader.uniforms.shopClayScan={value:clayScan};
  const shared='varying vec3 vPlanterLocal; varying vec3 vPlanterFinish;';
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
    '#include <common>\nattribute vec3 planterFinish;\n'+shared)
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvPlanterLocal=position; vPlanterFinish=planterFinish;');
  // This is the same shadowed direct-light contribution used by the city's
  // leaf-card material, but scoped to the marked foliage/petals of this pot.
  const knot='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
  const leafLighting=T.ShaderChunk.lights_physical_pars_fragment.replace(knot,
   `vec3 planterLambert=BRDF_Lambert(material.diffuseColor);
    reflectedLight.directDiffuse += irradiance * planterLambert;
    if((vPlanterFinish.x>3.5&&vPlanterFinish.x<4.5)||vPlanterFinish.x>5.5){
      float transmitted=max(0.,-dot(geometryNormal,directLight.direction));
      reflectedLight.directDiffuse += .20*transmitted*directLight.color*planterLambert*vec3(.84,1.,.65);
    }`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    ${shared}
    uniform sampler2D shopClayScan;
    float planterHash(vec3 p){
      p=fract(p*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    `)
    .replace('#include <color_fragment>',`#include <color_fragment>
      float finish=vPlanterFinish.x;
      vec3 local=vPlanterLocal;
      vec3 gx=dFdx(local),gy=dFdy(local);
      vec3 footprint=max(abs(gx),abs(gy));
      float px=max(footprint.x,max(footprint.y,footprint.z));
      float clayRoughness=0.;
      if(finish<1.5 || (finish>2.5&&finish<3.5)){
        // Match the original turned pot with a scanned clay-only exterior
        // band; preserve original tint, contact and thrown horizontal relief.
        float broadDetail=1.-smoothstep(.009,.035,px);
        float fineDetail=1.-smoothstep(.0019,.007,px);
        vec2 clay=vec2(0.);
        if(broadDetail>0.){
          // Two mirrored wraps around the pot; explicit angular derivatives
          // avoid an incorrect coarse mip at the atan branch seam.
          vec2 angleGradient=vec2(-local.z,local.x)/(max(dot(local.xz,local.xz),.0001)*3.14159265);
          vec2 clayUv=vec2(atan(local.z,local.x)/3.14159265,1.-local.y/.37);
          vec2 dx=vec2(dot(angleGradient,gx.xz),-gx.y/.37);
          vec2 dy=vec2(dot(angleGradient,gy.xz),-gy.y/.37);
          clay=textureGrad(shopClayScan,clayUv,dx,dy).rg-.5;
        }
        float band=sin(local.y*390.+sin(local.x*75.)*.28);
        float contact=mix(.64,1.,smoothstep(.015,.105,local.y));
        diffuseColor.rgb*=contact*(1.+clay.r*(.42*broadDetail+.12*fineDetail)+band*.035*fineDetail);
        clayRoughness=clay.g*.18*broadDetail;
      }else if(finish<2.5){
        // Packed earth and inner clay stay darker than the exposed lip.
        float soil=planterHash(floor(local*123.));
        diffuseColor.rgb*=.76+.35*soil*(1.-smoothstep(.003,.012,px));
      }else if(finish>3.5&&finish<4.5){
        // A real leaf frame: root-tip centre vein and angled secondary
        // branches, following each folded leaf rather than the world axes.
        vec2 leaf=vPlanterFinish.yz/255.;
        float side=abs(leaf.x-.5), across=max(.001,fwidth(leaf.x));
        float lengthAA=max(.001,fwidth(leaf.y));
        float center=1.-smoothstep(.012,.039+across,side);
        float ribs=.5-abs(fract(leaf.y*6.-side*2.3)-.5);
        float veins=(1.-smoothstep(.018,.10+lengthAA*6.,ribs))*
          smoothstep(.035,.11,side)*(1.-smoothstep(.36,.49,side));
        float visible=1.-smoothstep(.07,.20,max(across,lengthAA));
        float root=.78+.22*smoothstep(.02,.43,leaf.y);
        diffuseColor.rgb*=root*(1.+visible*(center*.25+veins*.075-.06*smoothstep(.31,.5,side)));
      }else if(finish>5.5){
        // The authored petal gradients remain; this fine matte surface
        // helps small flowers read as soft tissue rather than glossy plastic.
        diffuseColor.rgb*=1.+(planterHash(floor(local*165.))-.5)*.07*(1.-smoothstep(.002,.007,px));
      }
    `)
    .replace('#include <lights_physical_pars_fragment>',leafLighting)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(vPlanterFinish.x<1.5)roughnessFactor=clamp(.88+clayRoughness,.04,1.);
      else if(vPlanterFinish.x<2.5)roughnessFactor=.98;
      else if(vPlanterFinish.x<3.5)roughnessFactor=clamp(.69+clayRoughness,.04,1.);
      else if(vPlanterFinish.x<4.5)roughnessFactor=.55;
      else if(vPlanterFinish.x<5.5)roughnessFactor=.73;
      else roughnessFactor=.78;
    `);
 };
 return material;
}
