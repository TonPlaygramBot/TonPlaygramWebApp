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
 function append(input:T.BufferGeometry,hex:number){
  const g=input.index?input.toNonIndexed():input;if(g!==input)input.dispose();
  const c=new T.Color(hex),rgb=new Float32Array(g.getAttribute('position').count*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
  g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,pitch=0){
  append(new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z),hex);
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
 // Public street image: a narrow independent entrance, pale transom grid,
 // two globe sconces, planter row below the display. Keep details wall-mounted.
 box(-2.52,.29,.17,1.31,.27,.065,0x4b4442);
 for(const x of [-3.18,-1.85])box(x,1.42,.18,.058,2.42,.058,trim);
 for(const y of [.40,2.59])box(-2.52,y,.176,1.31,.05,.055,trim);
 box(-2.05,1.11,.213,.058,.20,.064,0xaca99b);
 box(-.32,2.76,.119,5.12,.46,.045,0x536667);
 for(const x of [-2.86,-1.65,-.45,.75,1.95])box(x,2.76,.164,.055,.45,.05,trim);
 for(const y of [2.51,2.99])box(-.32,y,.167,5.12,.064,.057,trim);
 for(const x of [-3.36,2.63]){
  box(x,2.47,.14,.20,.20,.09,0x42464a);
  append(new T.SphereGeometry(.108,8,5).translate(x,2.47,.234),0xe1dece);
 }
 box(.48,.69,.18,3.81,.10,.28,0xa8a397);
 for(let i=0;i<4;i++){
  const x=-.96+i*.91;
  box(x,.83,.222,.48,.17,.23,0x9a5946);
  box(x,.92,.219,.50,.05,.25,0xb57258);
  for(let j=0;j<3;j++)append(new T.IcosahedronGeometry(.10,0).scale(.9,1,.70).translate(x+(j-1)*.13,.984+(j%2)*.035,.218),j%2?0x587445:0x4b633d);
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
