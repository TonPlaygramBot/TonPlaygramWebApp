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
        const face=material==='pale'&&wing(x,z,n[i],n[i+2]);
        if(face){
          // Negative U selects the monochrome wing projection. All three
          // vertices of a wall face use the same side of the atlas.
          uv[k]=-(face.u+(x*face.nz-z*face.nx)*wingScale)/width;
          uv[k+1]=(face.v+y*wingScale)/height;
          color.setHex(0xffffff);
        }else{
          // A white row above the south elevation leaves the roof and
          // undecorated faces in their original vertex colours.
          uv[k]=.5;uv[k+1]=.999;
          color.setHex(MATERIALS[material].color);
        }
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

const scale=8,width=94*scale,height=20*scale,wingScale=scale/2;
const south={nx:0,nz:1,d:0,u:width/2,v:0};
// Use the spare alpha channel of the opaque south atlas for four 376×80
// wall projections. Both side elevations share the same exterior bay
// layout in museumModel, mirrored in local space. Each slot has gutters.
const wings=[
  {nx:0,nz:-1,d:30,u:188,v:4},
  {nx:1,nz:0,d:46,u:564,v:4},
  {nx:-1,nz:0,d:46,u:564,v:4},
  {nx:0,nz:1,d:-15,u:188,v:84},
  {nx:0,nz:-1,d:-13,u:564,v:84}
];
function wing(x:number,z:number,nx:number,nz:number){
  for(const face of wings){
    if(face.nx*nx+face.nz*nz<.999)continue;
    const offset=face.nx*x+face.nz*z-face.d;
    if(offset>=0&&offset<.2)return face;
  }
}

/** Bake the existing elevations once, including the battery LOD visible
 * from 35 m. Both passes reuse the same depth buffer and GPU texture. */
export function museumDistanceMaterial(model:ModelData){
  const pixels=new Uint8Array(width*height*4).fill(255);
  const depth=new Float32Array(width*height);
  function project(front:boolean){
    const ppm=front?scale:wingScale;
    for(const {positions:p,normals:n,material,tints} of model.meshes){
      const surface=material==='glass'?0x486976:MATERIALS[material].color;
      const tone=material==='shadow'?0:material==='glass'?28:material==='stone'?170:255;
      for(let i=0;i<p.length;i+=9){
        const face=front?(n[i+2]>=.999&&p[i+2]>=30?south:undefined):wing(p[i],p[i+2],n[i],n[i+2]);
        if(!face)continue;
        const {nx,nz,u,v}=face;
        const z=nx*p[i]+nz*p[i+2]-face.d;
        const a=u+(nz*p[i]-nx*p[i+2])*ppm,b=v+p[i+1]*ppm;
        const c=u+(nz*p[i+3]-nx*p[i+5])*ppm,d=v+p[i+4]*ppm;
        const e=u+(nz*p[i+6]-nx*p[i+8])*ppm,f=v+p[i+7]*ppm;
        const l=Math.max(0,Math.floor(Math.min(a,c,e))),r=Math.min(width,Math.ceil(Math.max(a,c,e)));
        const lo=Math.max(0,Math.floor(Math.min(b,d,f))),hi=Math.min(height,Math.ceil(Math.max(b,d,f)));
        const tint=tints?.[i/9]??surface;
        for(let row=lo;row<hi;row++)for(let col=l;col<r;col++){
          const k=row*width+col;
          if(depth[k]>z)continue;
          const x=col+.5,y=row+.5;
          if((x-a)*(d-b)>(y-b)*(c-a)||(x-c)*(f-d)>(y-d)*(e-c)||(x-e)*(b-f)>(y-f)*(a-e))continue;
          depth[k]=z;
          if(front){
            pixels[k*4]=tint>>16;pixels[k*4+1]=tint>>8;pixels[k*4+2]=tint;
          }else pixels[k*4+3]=tone;
        }
      }
    }
  }
  project(true);
  depth.fill(0);
  project(false);
  const map=new T.DataTexture(pixels,width,height);
  map.name='Museum:distant-south-elevation';
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const material=new T.MeshStandardMaterial({name:'Museum:distance',map,vertexColors:true,roughness:.78});
  material.customProgramCacheKey=()=> 'tirana-museum-wings-v1';
  material.onBeforeCompile=shader=>{
    // Alpha stores linear reflectance, never opacity. Keep a single texture
    // sample, with normal mip filtering for shallow approaches to the walls.
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 elevation=texture2D(map,abs(vMapUv));
      vec3 limestone=mix(vec3(.034,.049,.054),vec3(.855,.784,.645),elevation.a);
      diffuseColor.rgb*=vMapUv.x<0. ? limestone : elevation.rgb;
    `);
  };
  return material;
}
