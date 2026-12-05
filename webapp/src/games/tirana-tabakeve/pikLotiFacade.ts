import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {PIK_LOTI_ID,PIK_LOTI_PHOTO,pikLotiVolume} from './pikLotiVolume.mjs';
type Building={id:string;p:number[][];h:number;neighbourhood?:boolean};
export function mountPikLotiFacade(buildings:Building[],offTrack:((x:number,z:number,r:number)=>boolean)|undefined,materials:T.Material[],textures:T.Texture[]){
 const v=pikLotiVolume(buildings),host=buildings.find(b=>b.id===PIK_LOTI_ID);if(!v||!host)return null;
 const [a,b,c]=v.p;
 const width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(c[0]-b[0],c[1]-b[1]),x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
 if(offTrack?.(x,z,width/2+.6))return null;
 const node=new T.Group();node.name='Hotel Pik Loti — reviewed exterior';node.userData={source:PIK_LOTI_PHOTO,approximate:true};
 node.position.set(x,buildingGround(host),z);node.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);
 const parts:T.BufferGeometry[]=[];
 function box(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,pitch=0){
  const g=new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z),c=new T.Color(hex);const rgb=new Float32Array(g.getAttribute('position').count*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
  g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
 }
 const stone=0x525b60,trim=0xc1c1b6;
 box(0,1.62,.045,width,3.18,.11,stone);
 box(-2.52,1.35,.126,1.34,2.44,.04,0x324a4a);
 box(-2.52,1.35,.156,.095,2.45,.03,trim);
 for(let i=0;i<4;i++){
  const x=(i-1.1)*1.13;
  box(x,1.61,.119,1.02,1.95,.045,i===3?0x696255:0x3d5354);
  box(x-.545,1.61,.15,.045,1.97,.035,trim);
 }
 for(const [i,y] of [4.85,7.8,10.93].entries()){
  const ww=width+(i===2?.47:0),glaze=i===2?2.1:2.51;
  box(0,y,.043,ww,glaze,.14,trim);
  for(let j=0;j<6;j++){
   const x=(j-2.5)*ww/6,c=j===5?0x929078:([0x617d8b,0x566f80,0x68879a][(i+j)%3]);
   box(x,y,.13+(i===2?.1:0),ww/6-.062,glaze-.085,.05,c);
  }
  box(0,y-.22,.184+(i===2?.1:0),ww,.055,.045,trim);
  box(0,y-glaze/2-.15,.14,ww+.13,.31,.34,stone);
 }
 const slope=.095,halfDepth=(depth+.55)/2,slant=halfDepth/Math.cos(slope),eaves=v.h+.09;
 box(0,eaves+Math.tan(slope)*halfDepth/2,.25-halfDepth/2,width+.62,.13,slant,0x644739,slope);
 box(0,eaves+Math.tan(slope)*halfDepth/2,.25-halfDepth*1.5,width+.62,.13,slant,0x694b3a,-slope);
 box(0,eaves+Math.tan(slope)*halfDepth,.25-halfDepth,width+.47,.14,.20,0x543b31);
 box(0,eaves,.225,width+.62,.12,.27,0x3f3329);
 const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());if(!geometry)return null;
 const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.73});materials.push(finish);const face=new T.Mesh(geometry,finish);face.receiveShadow=true;node.add(face);
 const cv=document.createElement('canvas');cv.width=512;cv.height=64;const ctx=cv.getContext('2d');
 if(ctx){
  ctx.fillStyle='#b6b5aa';ctx.fillRect(0,0,512,64);ctx.fillStyle='#695a47';ctx.textAlign='center';ctx.font='bold 47px sans-serif';ctx.fillText('HOTEL PIK LOTI',256,48,480);
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;textures.push(t);
  const m=new T.MeshStandardMaterial({map:t,roughness:.84});materials.push(m);
  const sign=new T.Mesh(new T.PlaneGeometry(width*.82,.55),m);sign.position.set(0,3.11,.35);node.add(sign);
 }
 return node;
}
