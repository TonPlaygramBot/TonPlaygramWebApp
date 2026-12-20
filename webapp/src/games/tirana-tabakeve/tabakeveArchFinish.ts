import * as T from 'three';

// Original grain and narrow pale mortar edges. The historic arch reads as
// distinct, matte dressed stones against the denser irregular wall masonry.
export function tabakeveArchTexture(){
 const size=64,data=new Uint8Array(size*size*4);
 const noise=(x:number,y:number)=>((Math.imul(x+23,73856093)^Math.imul(y+43,19349663))>>>0)%101/100;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*(y*size+x),edge=Math.min(x,y,size-1-x,size-1-y);
  const stone=224+10*Math.sin(x*.24+y*.08)+8*Math.cos(y*.31-x*.13)+14*noise(x,y);
  const tone=Math.round(edge<2?Math.min(253,stone+13):stone);
  data[i]=tone;data[i+1]=tone;data[i+2]=tone;data[i+3]=255;
 }
 const tex=new T.DataTexture(data,size,size);
 tex.name='Ura e Tabakëve · dressed arch stone';
 tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 return tex;
}

const tones=[0xaba696,0xc0b4a0,0xc2bbaa,0xb5ad99,0xb5b1a7,0xc8bca6];
export function tintTabakeveArchStone(box:T.BufferGeometry,arch:number,stone:number){
 const n=box.getAttribute('position').count,colors=new Uint8Array(n*3);
 const tone=new T.Color(tones[(stone*13+Math.floor(stone/5)+arch*3)%tones.length]);
 for(let i=0;i<n;i++){colors[i*3]=Math.round(tone.r*255);colors[i*3+1]=Math.round(tone.g*255);colors[i*3+2]=Math.round(tone.b*255);}
 box.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
}
