import * as THREE from 'three';

type MeshPart = {positions:ArrayLike<number>;normals:ArrayLike<number>};
const SIZE=512;
const GUARD=16;
// Exterior stone reference, not a texture source:
// Steffen Schmitz / Wikimedia Commons / CC BY-SA 4.0, 21 Oct 2024.
// https://commons.wikimedia.org/wiki/File:Tirana,_Xhamia_e_Et%27hem_Beut,_2024-10_CN-01.jpg
// https://commons.wikimedia.org/wiki/File:Tirana,_Xhamia_e_Et%27hem_Beut,_2024-10_CN-04.jpg
export function mosqueMasonryTile(){
  const bytes=new Uint8Array(SIZE*SIZE*4);
  const mortar=.8;
  const hash=(x:number,y:number)=>((Math.imul(x+967,151261303)^Math.imul(y+1567,1300271))>>>0)%2047/2046;
  const clamp=(v:number)=>Math.max(0,Math.min(1,v));
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const i=(y*SIZE+x)*4;
    if(y<GUARD){
      bytes.fill(255,i,i+4);
      continue;
    }
    const py=y-GUARD;
    const shift=Math.sin(x*.041)*.9+Math.sin(x*.103)*.32;
    const ry=(py+shift)/13;
    const row=Math.floor(ry);
    const stagger=(row%2)*12+(hash(row,5)-.5)*10;
    const rx=(x+stagger+Math.sin(y*.18)*.86)/24;
    const col=Math.floor(rx);
    const edge=Math.min(ry-row,1-(ry-row))*13;
    const join=Math.min(rx-col,1-(rx-col))*24;
    const top=Math.min(edge,join);
    const grit=hash(x,y)*.052+hash(x>>2,y>>2)*.036;
    const tone=hash(col,row);
    const block=.88+(tone-.5)*.19+grit;
    const mix=clamp((top-.42)*.77);
    const seam=(edge<join&&ry-row<.5?-1:1)*(1-clamp(top-1))*.028;
    const gray=(mortar+(block-mortar)*mix+seam)*255;
    bytes[i]=Math.min(255,gray+tone*3);bytes[i+1]=Math.min(255,gray+2);bytes[i+2]=Math.min(255,gray+4);
    bytes[i+3]=255;
  }
  const map=new THREE.DataTexture(bytes,SIZE,SIZE);
  map.name="Tirana:mosque:exterior-stone";
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Only the four original wall planes receive the masonry. Every other
// triangle in this shared material batch samples the neutral strip.
export function mosqueMasonryUV(part:MeshPart){
  const {positions:p,normals:n}=part;
  const uv=new Float32Array(p.length/3*2);
  for(let t=0;t<p.length;t+=9){
    const axis=Math.abs(n[t])>.99?0:Math.abs(n[t+2])>.99?2:-1;
    const face=axis>=0 && [0,3,6].every(i=>
      Math.abs(Math.abs(p[t+i+axis])-7)<.001 &&
      Math.abs(p[t+i+axis]-p[t+axis])<.001 &&
      p[t+i+1]>=.349 && p[t+i+1]<=7.451
    );
    for(let i=0;i<9;i+=3){
      const o=(t+i)/3*2;
      if(!face){uv[o]=.5;uv[o+1]=GUARD/2/SIZE;continue;}
      const h=p[t+i+(axis===0?2:0)]*(p[t+axis]<0?-1:1);
      uv[o]=(1+(h+7)/14*(SIZE-2))/SIZE;
      uv[o+1]=(GUARD+1+(p[t+i+1]-.35)/7.1*(SIZE-GUARD-2))/SIZE;
    }
  }
  return new THREE.BufferAttribute(uv,2);
}
