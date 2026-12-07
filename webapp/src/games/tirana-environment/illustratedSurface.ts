import * as T from 'three';

export function illustratedSurfaceFamily(asset:string){
 if(/asphalt/i.test(asset))return 'asphalt';
 if(/grass|soil|ground_cover/i.test(asset))return 'grass';
 if(/brick/i.test(asset))return 'brick';
 if(/roof|terracotta|clay[_ .-]?tile/i.test(asset))return 'roof';
 if(/stone[_ .-]?wall|masonry|limestone|sandstone/i.test(asset))return 'wallstone';
 if(/pavement|paving|tile|stone/i.test(asset))return 'paving';
 return 'plaster';
}
const range=(n:number,d:number)=>(n%d+d)%d;
/** Original tile patterns: no raster photo, extra geometry or new rendering pass. */
export function createIllustratedSurfaceTexture(asset:string){
 const family=illustratedSurfaceFamily(asset), size=64,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const cellX=x>>3,cellY=y>>3,hash=(cellX*23+cellY*71+cellX*cellY*11)%17;
  let rgb=[239,214,182];
  if(family==='brick'){
    const row=y>>3,u=range(x+(row%2)*8,16);
    const light=(Math.floor((x+(row%2)*8)/16)*19+row*13)%19;
    rgb=(y%8<1||u<1)?[233,176,119]:[191+light,107+light,66+light];
  }else if(family==='roof'){
    const row=y>>3,u=range(x+(row%2)*4,8),rim=y%8;
    const shade=(Math.floor(range(x+(row%2)*4,64)/8)*11+row*7)%19;
    rgb=rim===0?[135+shade,58+shade,37+shade]:u===0?[151+shade,68+shade,44+shade]:
      [183+shade+((3-Math.abs(u-4))*3),86+shade,51+shade];
  }else if(family==='wallstone'){
    const row=y>>3,u=range(x+(row%2)*8,16);
    const shade=(Math.floor(range(x+(row%2)*8,64)/16)*11+row*13)%19;
    rgb=(y%8<1||u<1)?[175,161,142]:[213+shade,196+shade,170+shade];
  }else if(family==='paving'){
    const row=y>>4,u=range(x+(row%2)*8,16);
    const edge=y%16<1||u<1;
    rgb=edge?[177,147,116]:[226+hash,199+hash,164+hash];
  }else if(family==='asphalt'){
    const fleck=(x*13+y*19+x*y*7)%127<2?13:0;
    rgb=[154+Math.round(hash/4)+fleck,163+Math.round(hash/4)+fleck,175+Math.round(hash/4)+fleck];
  }else if(family==='grass'){
    const patch=(Math.floor((x+y*.35)/12)+cellY*3)%4;
    rgb=[[139,175,78],[155,188,88],[149,184,80],[133,168,74]][patch];
  }else{
    const mottling=Math.floor(hash/2);
    rgb=[236+mottling,222+mottling,205+mottling];
  }
  const i=(y*size+x)*4;pixels[i]=rgb[0];pixels[i+1]=rgb[1];pixels[i+2]=rgb[2];pixels[i+3]=255;
 }
 const result=new T.DataTexture(pixels,size,size);
 result.name='Tirana illustrated: '+family;result.colorSpace=T.SRGBColorSpace;
 result.wrapS=result.wrapT=T.RepeatWrapping;result.magFilter=T.LinearFilter;
 result.minFilter=T.LinearMipmapLinearFilter;result.generateMipmaps=true;result.needsUpdate=true;
 return result;
}
