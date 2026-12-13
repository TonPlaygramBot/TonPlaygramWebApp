import * as T from 'three';
import {MATERIALS,type ModelData} from './nativeModels.mjs';

/** Use the same tile at two physical scales. Dark mortar is barely visible
 * on the large limestone panels, with finer joints on the relief tesserae. */
export function museumTile(){
  const n=256,pixels=new Uint8Array(n*n*4);
  let seed=1979;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const blocks=Float32Array.from({length:64},rand);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4,a=x%32,b=y%32;
    const cloud=Math.sin((x+y)*Math.PI/32+Math.sin(x*Math.PI/16));
    const wash=198+blocks[(x>>5)+(y>>5)*8]*19+rand()*16+cloud*6;
    const value=!a||!b ? 123 : a===1||b===31 ? 247 : wash;
    pixels[i]=pixels[i+1]=pixels[i+2]=value;
    pixels[i+3]=255;
  }
  const texture=new T.DataTexture(pixels,n,n);
  texture.name='Museum:stone-and-tesserae';
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function museumMaterial(name:string,texture:T.Texture){
  const props=MATERIALS[name];
  const material=new T.MeshStandardMaterial({
    vertexColors:true,map:texture,roughness:name==='glass' ? .33 : props.roughness,
    metalness:name==='glass' ? .16 : name==='gold' ? .23 : props.metalness
  });
  material.name='Museum:'+name;
  return material;
}

/** Original artwork gets a palette per triangle. Non-art surfaces use the
 * existing landmark palettes, with baked soffit occlusion and sky tint. */
export function museumFinish(geometry:T.BufferGeometry,part:ModelData['meshes'][number],distant=false){
  const {positions:p,normals:n,material,tints}=part;
  const color=new T.Color(),uv=new Float32Array(p.length/3*2),rgb=new Uint8Array(p.length);
  const stone=material==='pale'||material==='stone';
  for(let i=0,k=0;i<p.length;i+=3,k+=2){
    const x=p[i],y=p[i+1],z=p[i+2];
    const tint=tints?.[Math.floor(i/9)];
    let light=1;
    if(distant){
      if(n[i+2]>.999&&z>=30){
        uv[k]=(x+47)*scale/width;uv[k+1]=y*scale/height;
        color.setHex(0xf7f7f7);
      }else{
        // The unused white top row leaves the other elevations unmodified.
        uv[k]=.5;uv[k+1]=.999;
        color.setHex(MATERIALS[material].color);
      }
    }else if(tint!==undefined){
      color.setHex(tint);
      uv[k]=x/.74;uv[k+1]=y/.74;
      light=1.12;
    }else{
      if(stone){
        uv[k]=(Math.abs(n[i])>.7?z:x)/14.4;
        uv[k+1]=(Math.abs(n[i+1])>.7?z:y)/8;
      }else{
        // Sample one texel for glass, dark metal and pulls.
        uv[k]=uv[k+1]=.06;
      }
      color.setHex(MATERIALS[material].color);
      if(material==='glass'){
        color.setHex(0x527887);
        const reflection=z>30?Math.min(1,Math.max(0,(y-.92)/4.6)):((y+.9)%5)/5;
        light=.51+reflection*.76;
      }else if(stone){
        if(y<6.21&&z>30&&Math.abs(x)<26.6)light=.72+Math.min(1,(z-30)/3.5)*.28;
        if(n[i+1]<-.5)light*=.74;
      }
    }
    rgb[i]=Math.min(255,color.r*light*255);
    rgb[i+1]=Math.min(255,color.g*light*255);
    rgb[i+2]=Math.min(255,color.b*light*255);
  }
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
}

const scale=8,width=94*scale,height=20*scale;

/** Bake the original south elevation on the inexpensive mesh too. Battery
 * mode can select this LOD even when the player is still on the steps. The
 * software projection is built once, only for front-facing planar triangles.
 * No readback from the GPU, offscreen camera, canvas or network dependency. */
export function museumDistanceMaterial(model:ModelData){
  const pixels=new Uint8Array(width*height*4).fill(255);
  const depth=new Float32Array(width*height);
  for(const {positions:p,normals:n,material,tints} of model.meshes){
    const surface=material==='glass'?0x486976:MATERIALS[material].color;
    for(let i=0;i<p.length;i+=9){
      if(n[i+2]<.999||p[i+2]<30)continue;
      const a=(p[i]+47)*scale,b=p[i+1]*scale,z=p[i+2];
      const c=(p[i+3]+47)*scale,d=p[i+4]*scale;
      const e=(p[i+6]+47)*scale,f=p[i+7]*scale;
      const l=Math.max(0,Math.floor(Math.min(a,c,e))),r=Math.min(width,Math.ceil(Math.max(a,c,e)));
      const lo=Math.max(0,Math.floor(Math.min(b,d,f))),hi=Math.min(height,Math.ceil(Math.max(b,d,f)));
      const tint=tints?.[i/9]??surface;
      for(let row=lo;row<hi;row++)for(let col=l;col<r;col++){
        const k=row*width+col;
        if(depth[k]>z)continue;
        const x=col+.5,y=row+.5;
        if((x-a)*(d-b)>(y-b)*(c-a)||(x-c)*(f-d)>(y-d)*(e-c)||(x-e)*(b-f)>(y-f)*(a-e))continue;
        depth[k]=z;
        pixels[k*4]=tint>>16;pixels[k*4+1]=tint>>8;pixels[k*4+2]=tint;
      }
    }
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name='Museum:distant-south-elevation';
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return new T.MeshStandardMaterial({name:'Museum:distance',map,vertexColors:true,roughness:.78});
}
