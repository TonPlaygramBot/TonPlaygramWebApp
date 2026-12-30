// Offline CC0 bake, see tirana-city-completion/fittings/SOURCES.md.
// Only the named outer meshes contribute. Exclude graffiti, lights and backgrounds.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';

const dir=fileURLToPath(new URL('../src/games/tirana-city-completion/fittings/',import.meta.url));
const files=JSON.parse(await fs.readFile(path.join(dir,'inputs.json'),'utf8'));
const source=process.argv[2];
if(!source)throw Error('Provide a download cache directory');
await fs.mkdir(source,{recursive:true});
async function get(file){
  const [url,hash]=files[file];
  const dest=path.join(source,file);
  try{await fs.access(dest);}catch{
    execFileSync('curl',['-fsSL','--retry','2','--max-time','90','-o',dest,url]);
  }
  const data=await fs.readFile(dest);
  if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Unexpected asset '+file);
  return data;
}
async function surface(name) {
  const load=async part=>sharp(await get(name+'_'+part+'_1k.jpg')).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const [base,arm]=await Promise.all([load('diff'),load('arm')]);
  const {width,height}=base.info;
  if(width!==arm.info.width||height!==arm.info.height)throw Error('Incompatible maps');
  return function write(pixels,j,u,v){
    const k=3*(Math.floor((u-Math.floor(u))*width)+width*Math.floor((v-Math.floor(v))*height));
    // Bake small-scale AO only. Colour stays sRGB. Alpha stores linear roughness.
    const occlusion=.6+.4*arm.data[k]/255;
    for(let c=0;c<3;c++)pixels[j+c]=Math.round(occlusion*base.data[k+c]);
    pixels[j+3]=Math.max(22,arm.data[k+1]);
  };
}

async function bake(name,node,w,h,box){
  const doc=JSON.parse(await get(name+'_1k.gltf'));
  const bytes=await get(name+'.bin');
  const prim=doc.meshes[doc.nodes.find(n=>n.name===node).mesh].primitives[0];
  function read(id){
    const a=doc.accessors[id],b=doc.bufferViews[a.bufferView];
    const C={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    if(!C||b.byteStride||a.sparse)throw Error('Unexpected glTF layout');
    return new C(bytes.buffer,bytes.byteOffset+(b.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,SCALAR:1}[a.type]));
  }
  const index=read(prim.indices),pos=read(prim.attributes.POSITION),uv=read(prim.attributes.TEXCOORD_0);
  const sample=await surface(name);
  const pixels=Buffer.alloc(4*w*h),depth=new Float32Array(w*h).fill(-Infinity);
  const [left,bottom,width,height]=box;
  // Front orthographic bake in model metres, +Y up, camera looking down -Z.
  const vertex=i=>[(pos[3*i]-left)*w/width-.5,h-.5-(pos[3*i+1]-bottom)*h/height,pos[3*i+2],uv[2*i],uv[2*i+1]];
  for(let n=0;n<index.length;n+=3){
    const a=vertex(index[n]),b=vertex(index[n+1]),c=vertex(index[n+2]);
    const ab=b[0]-a[0],ac=c[0]-a[0],dy=b[1]-a[1],ey=c[1]-a[1],det=ab*ey-ac*dy;
    if(Math.abs(det)<1e-7)continue;
    const lo=i=>Math.max(0,Math.ceil(Math.min(a[i],b[i],c[i])));
    const hi=i=>Math.min((i?h:w)-1,Math.floor(Math.max(a[i],b[i],c[i])));
    const xe=hi(0),ye=hi(1);
    for(let y=lo(1);y<=ye;y++)for(let x=lo(0);x<=xe;x++){
      const s=((x-a[0])*ey-(y-a[1])*ac)/det,t=((y-a[1])*ab-(x-a[0])*dy)/det;
      if(s< -1e-6||t< -1e-6||s+t>1.000001)continue;
      const at=k=>a[k]*(1-s-t)+s*b[k]+t*c[k];
      const j=x+y*w,z=at(2);
      if(z>depth[j]){depth[j]=z;sample(pixels,4*j,at(3),at(4));}
    }
  }
  if(depth.some(z=>!Number.isFinite(z)))throw Error('Gap in '+name+' '+depth.filter(z=>!Number.isFinite(z)).length);
  return pixels;
}
async function write(name,w,h,pixels){
  // Avoid premultiplying colour by an unrelated physical channel during filtering.
  const image=sharp(pixels,{raw:{width:w,height:h,channels:4}});
  const {size}=await image.webp({quality:87,alphaQuality:80,effort:5}).toFile(path.join(dir,name+'.webp'));
  console.log(name,w,h,size);
}
// Crop the rolling leaves below their fixed head boxes. Side jambs already
// exist in the game. Keep texture joins away from visible pane edges.
const door=await bake('rollershutter_door','rollershutter_door',192,448,[-.464,.024,.928,2.048]);
const glass=await bake('rollershutter_window_01','rollershutter_window_01',384,448,[-.967,.024,1.934,1.5]);
const leaves=Buffer.alloc(576*448*4);
for(let row=0;row<448;row++){
  door.copy(leaves,row*576*4,row*192*4,(row+1)*192*4);
  glass.copy(leaves,(row*576+192)*4,row*384*4,(row+1)*384*4);
}
await write('leaves',576,448,leaves);
await write('zinc',64,384,await bake('modular_metal_gutter','modular_metal_gutter_section',64,384,[-.069,.018,.138,.935]));
const plank=await surface('blue_painted_planks'),wood=Buffer.alloc(256*256*4);
for(let y=0;y<256;y++)for(let x=0;x<256;x++)plank(wood,4*(x+y*256),(x+.5)/256,(y+.5)/256);
await write('timber',256,256,wood);
