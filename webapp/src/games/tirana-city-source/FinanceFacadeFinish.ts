import * as T from 'three';
import { buildingSurfaceUV } from '../tirana-environment/buildingSurfaceUV.mjs';

const classicalStyles=new Set(['interior','infrastructure','agriculture','education']);
type Finish='plaster'|'trim'|'shutter'|'limestone';
// Material-only refinement for the existing classical ministry ensemble.
// Neither the geometric shapes nor the existing paint colors are changed.
export function isMinistryPaintFinish(style:string,kind:Finish|undefined){
  return (style==='finance'||classicalStyles.has(style))&&(kind==='plaster'||kind==='trim');
}
const ministryPaintResponse={grain:.13,broad:.075,min:.79,max:.98} as const;
export function ministryPaintRoughness(base:number,grain:number,broad:number,fade:number){
  return Math.min(ministryPaintResponse.max,Math.max(ministryPaintResponse.min,
    base+(grain-.5)*ministryPaintResponse.grain*fade+(broad-.5)*ministryPaintResponse.broad));
}
/** The same painted stucco and shutter kit is also used by four other ministries.
 * Neither their reference colours nor the glazing are re-authored. */
export function financeFinishKind(style:string,color:number,wall:number,trim:number,civic=false):Finish|undefined{
  if(style!=='finance'&&(!civic||!classicalStyles.has(style)))return undefined;
  if(style==='education'&&color===0x8f9590)return 'plaster';
  if(color===0x355545)return 'shutter';
  if(color===trim)return 'trim';
  if(color===wall||color===0xdfc782)return 'plaster';
  return undefined;
}

export function financeFinishTile(){
  const n=256,pixels=new Uint8Array(n*n*4);
  const hash=(x:number,y:number)=>{
    let i=Math.imul(x+111,2246822519)^Math.imul(y+79,3266489917);
    i=Math.imul(i^(i>>>16),668265263);
    return ((i^(i>>>13))>>>0)/4294967295;
  };
  const field=(x:number,y:number,p:number)=>{
    const sx=x*p/n,sy=y*p/n,i=Math.floor(sx),j=Math.floor(sy),u=sx-i,v=sy-j;
    const a=u*u*(3-2*u),b=v*v*(3-2*v),at=(a:number,b:number)=>hash(a%p,b%p);
    return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),a),T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),a),b)-.5;
  };
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k+=4){
    const grains=field(x,y,39),soft=field(x,y,11),coarse=field(x,y,5);
    const salt=hash(x,y);
    pixels[k]=T.MathUtils.clamp(128+68*grains+50*soft+(salt-.5)*19-(salt<.035?21:0),55,202);
    pixels[k+1]=128+136*coarse+44*soft;
    pixels[k+2]=128+90*(grains+soft*.38);
    pixels[k+3]=255;
  }
  const texture=new T.DataTexture(pixels,n,n);
  texture.name='Tirana:painted-render-response';
  texture.colorSpace=T.NoColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
  return texture;
}

export function financeFinishUV(geometry:T.BufferGeometry){
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
  const out=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const uv=buildingSurfaceUV(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),1);
    out[i*2]=uv[0];out[i*2+1]=uv[1];
  }
  geometry.setAttribute('uv',new T.BufferAttribute(out,2));
}

export function financeFinishMaterial(color:number,kind:Finish,tile?:T.DataTexture,ministryPaint=false){
  const shutter=kind==='shutter',trim=kind==='trim';
  const refined=!!tile&&ministryPaint&&(trim||kind==='plaster');
  const material=new T.MeshStandardMaterial({color,roughness:shutter?.71:.89,
    bumpMap:shutter?null:tile??null,bumpScale:refined?(trim?.0105:.022):(trim?.009:.019)});
  material.name='Tirana:finance:'+kind;
  material.customProgramCacheKey=()=> 'tirana-finance-finish-v1:'+kind+(refined?':ministry-paint-v1':'');
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 vFinanceMetres;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFinanceMetres=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vFinanceMetres;');
    if(shutter){
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float phase=vFinanceMetres.y/.091;
        float spread=max(fwidth(phase),.004);
        float shutterDepth=1.-smoothstep(.14,.42,spread);
        float slat=fract(phase);
        float joint=1.-smoothstep(.085-spread*.45,.085+spread*.45,slat);
        float catchLight=smoothstep(.11,.17,slat)*(1.-smoothstep(.24,.39,slat));
        diffuseColor.rgb*=1.+shutterDepth*(.17*catchLight-.55*joint);
      `);
    }else if(tile){
      shader.uniforms.tiranaFinanceRender={value:tile};
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D tiranaFinanceRender;')
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 m=vFinanceMetres;
          vec2 footprint=fwidth(m);
          float fade=1.-smoothstep(.04,.29,max(footprint.x,footprint.y));
          vec3 grain=texture2D(tiranaFinanceRender,m).rgb;
          float broad=texture2D(tiranaFinanceRender,m*vec2(.19,.36)+vec2(.32,.23)).g;
          float oldPaint=mix(grain.r-.5,grain.g-.5,.22)*(${trim?'.24':'.40'}*fade)+${trim?'.13':'.30'}*(broad-.5);
          diffuseColor.rgb*=1.+oldPaint;
          ${kind==='limestone'?`
          // Pale running bond on the Polytechnic. Keep mortar at a fixed
          // world size, attenuating it before it becomes subpixel.
          vec2 unit=vec2(.49,.23);
          vec2 block=m/unit;
          block.x+=.5*mod(floor(block.y),2.);
          float variation=texture2D(tiranaFinanceRender,(floor(block)+.5)/31.).b;
          vec2 edge=abs(fract(block+.5)-.5)*unit;
          vec2 aa=max(vec2(.0006),footprint*.45);
          vec2 face=smoothstep(vec2(.010)-aa,vec2(.010)+aa,edge);
          float seam=1.-min(face.x,face.y);
          float lip=1.-smoothstep(.002,.012,abs(edge.y-.021));
          float resolve=1.-smoothstep(.045,.19,max(footprint.x,footprint.y));
          diffuseColor.rgb*=vec3(.94,.99,1.035)*(1.+resolve*((variation-.5)*.52-.43*seam+.11*lip));
          `:''}
        `);
      // Reuse the existing two texture samples. Do not allocate a second
      // map or add a sample; micro-roughness and fine grain fade together.
      if(refined)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+
          (grain.b-.5)*${ministryPaintResponse.grain}*fade+
          (broad-.5)*${ministryPaintResponse.broad},
          ${ministryPaintResponse.min},${ministryPaintResponse.max});
      `);
    }
  };
  return material;
}
