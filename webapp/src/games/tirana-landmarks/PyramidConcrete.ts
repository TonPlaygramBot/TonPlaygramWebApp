import * as T from 'three';
import type {ModelData} from './nativeModels.mjs';

// Representative light aggregate on the as-built public stair/roof concrete.
// Original tile, not a crop of the reference photo. Integer periodic fields
// make continuous grit, softer finishing patches and flecks of exposed stone.
export function pyramidConcreteTile() {
  const size=256, pixels=new Uint8Array(size*size*4);
  const hash=(x:number,y:number)=>{
    let h=Math.imul(x+137,2246822519)^Math.imul(y+31,3266489917);
    h=Math.imul(h^(h>>>16),668265263);
    return ((h^(h>>>13))>>>0)/4294967295;
  };
  const noise=(x:number,y:number,period:number)=>{
    const u=x/size*period,v=y/size*period,i=Math.floor(u),j=Math.floor(v);
    const sx=u-i,sy=v-j,dx=sx*sx*(3-2*sx),dy=sy*sy*(3-2*sy);
    const at=(a:number,b:number)=>hash(a%period,b%period);
    return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),dx),
      T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),dx),dy)-.5;
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const coarse=noise(x,y,5), fine=noise(x,y,37), grit=noise(x,y,91);
    const spark=hash(x,y), gritDark=spark<.065?3+15*(1-spark/.065):0;
    const tone=T.MathUtils.clamp(225+17*coarse+24*fine+11*grit-gritDark,183,247);
    const at=(x+y*size)*4;
    pixels.set([tone,tone-2,tone-5,255],at);
  }
  const tile=new T.DataTexture(pixels,size,size);
  tile.name='Tirana:Piramida:cast-concrete';
  tile.colorSpace=T.SRGBColorSpace;
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter;
  tile.generateMipmaps=true;tile.anisotropy=4;tile.needsUpdate=true;
  return tile;
}

export function pyramidConcreteUV({positions:p,normals:n}:ModelData['meshes'][number]){
  const out=new Float32Array(p.length/3*2), metres=1.55;
  for(let i=0,j=0;i<p.length;i+=3,j+=2){
    // Use horizontal world distances for roofs/treads. Plumb risers use
    // projected travel along the face plus true elevation, without stretching.
    const ax=Math.abs(n[i]),ay=Math.abs(n[i+1]),az=Math.abs(n[i+2]);
    if(ay>=Math.max(ax,az)){out[j]=p[i]/metres;out[j+1]=p[i+2]/metres;}
    else {out[j]=(ax>az?p[i+2]:p[i])/metres;out[j+1]=p[i+1]/metres;}
  }
  return new T.BufferAttribute(out,2);
}

/** Low-cost sky sheen for the existing sloped glazing. No scene capture:
 * the reflection is an environment approximation, not a reflected photograph. */
export function pyramidGlazing(defaults:T.MeshStandardMaterialParameters){
  const glass=new T.MeshStandardMaterial({...defaults,roughness:.27,metalness:.25});
  const gain={value:.16};
  const weather={value:new T.Vector2()};
  glass.userData.pyramidSkyGain=gain;
  glass.userData.pyramidSkyWeather=weather;
  glass.customProgramCacheKey=()=> 'tirana-pyramid-glazing-sky-v2';
  glass.onBeforeCompile=shader=>{
    shader.uniforms.tiranaPyramidSkyGain=gain;
    shader.uniforms.tiranaPyramidSkyWeather=weather;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float tiranaPyramidSkyGain;\nuniform vec2 tiranaPyramidSkyWeather;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // The sloping weather enclosure is neutral glazing. Vertical
        // pavilion fronts and the coloured architectural inserts stay authored.
        float roofGlass=smoothstep(.25,.62,inverseTransformDirection(normal,viewMatrix).y);
        float cloudGlass=smoothstep(.2,.92,tiranaPyramidSkyWeather.x);
        float nightGlass=tiranaPyramidSkyWeather.y;
        float glassTone=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        float neutralMix=roofGlass*(.32+.52*max(cloudGlass,nightGlass));
        vec3 neutralGlass=glassTone*vec3(.95,1.,1.07);
        diffuseColor.rgb=mix(diffuseColor.rgb,neutralGlass,neutralMix)
          *(1.-roofGlass*nightGlass*.38);
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 skyRayView=reflect(-normalize(vViewPosition),normal);
        vec3 skyRay=inverseTransformDirection(skyRayView,viewMatrix);
        float skyMix=smoothstep(-.16,.64,skyRay.y);
        vec3 lightSky=mix(vec3(.18,.22,.24),vec3(.53,.66,.82),skyMix);
        lightSky=mix(lightSky,vec3(dot(lightSky,vec3(.2126,.7152,.0722))),roofGlass*cloudGlass*.8);
        float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float fresnel=.035+.38*pow(1.-facing,5.);
        reflectedLight.indirectSpecular+=lightSky*fresnel*tiranaPyramidSkyGain;
      `);
  };
  return glass;
}
