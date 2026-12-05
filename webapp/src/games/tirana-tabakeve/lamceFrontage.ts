import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
export const LAMCE_ID='node/11769866127';
const HOST='443994764';
type Building={id:string;p:number[][];h:number};
type Shop={id:string;buildingId:string;x:number;z:number;yaw:number};
// Original simplified models. Dated view validates the visible bakery awning,
// green exterior steps and blue kiosk in this order, not exact dimensions,
// kiosk brand or walkability. No imagery is included in the application.
const PHOTO='https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj9oGWBg&heading=4&pitch=8';
export function mountLamceFrontage(buildings:Building[],shops:Shop[],blocked:((x:number,z:number,r:number)=>boolean)|undefined,materials:T.Material[],textures:T.Texture[]){
 const b=buildings.find(b=>b.id===HOST),s=shops.find(s=>s.id===LAMCE_ID&&s.buildingId===HOST);
 if(!b||!s||![s.x,s.z,s.yaw].every(Number.isFinite)||blocked?.(s.x+2,s.z+1.2,6.2))return null;
 const g=new T.Group();g.name='Lamçe / kioska pranë shkallëve';g.position.set(s.x,buildingGround(b),s.z);g.rotation.y=s.yaw;
 g.userData={source:PHOTO,visualOnly:true};
 const parts:T.BufferGeometry[]=[];
 function box(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,angle=0){
  const a=new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z),c=new T.Color(hex);
  const rgb=new Float32Array(a.getAttribute('position').count*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
  a.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(a);
 }
 box(0,1.37,.021,4.55,2.65,.042,0x96826f);
 for(let i=0;i<3;i++)box((i-1)*1.38,1.41,.057,1.29,2.11,.035,i===1?0x495b52:0x677569);
 for(const x of [-2.25,-.71,.71,2.25])box(x,1.42,.083,.10,2.38,.068,0xb4a996);
 box(0,2.83,.45,4.65,.15,.94,0xb8a08c,.13);
 box(0,2.72,.91,4.65,.18,.028,0xb09781);
 box(2.97,.095,1.80,.92,.19,.31,0x52705f);
 for(let i=1;i<8;i++)box(2.97,.106*(i+1)/2,1.79-i*.20,.92,.106*(i+1),.21,i%2?0x385c48:0x43634e);
 for(const x of [2.48,3.46]){
  for(const [y,z] of [[.45,1.86],[1.20,.32]])box(x,y,z,.038,.80,.039,0xd4d2c8);
  box(x,1.22,1.05,.043,.045,1.72,0xd4d2c8,.43);
 }
 const k=4.74,kz=1.19,blue=0x3a5262;
 box(k,1.15,kz,2.10,2.3,1.70,blue);
 box(k,2.31,kz,2.24,.11,1.85,0x3e4e53);
 for(let i=0;i<3;i++)box(k+(i-1)*.61,1.47,kz+.858,.56,1.20,.025,i===1?0x59716f:0x536567);
 box(k,.43,kz+.861,1.95,.54,.025,0x6a7272);
 box(k,1.30,kz+.890,2.0,.05,.065,0x6d7778);
 // In the street photograph, the bakery is below a shaded gallery. Keep the
 // gallery distinct from the bakery awning and leave adjacent tenant names out.
 // Rear and side returns remain inside the mapped property; this decoration
 // doesn't introduce a new shell, roof collider, or accessible floor.
 const veranda=1.94,w=8.62,back=-1.20;
 box(veranda,4.49,back,w,2.57,.16,0xc2bcae);
 for(const x of [veranda-w/2+.08,veranda+w/2-.08])
  box(x,4.49,-.65,.16,2.57,1.12,0xb4aea1);
 box(veranda,5.79,-.57,w+.10,.17,1.43,0xc3bdb1);
 for(let i=0;i<4;i++){
  const x=veranda+(i-1.5)*1.83;
  box(x,4.92,back+.11,1.57,.94,.06,0xaca998);
  box(x,4.92,back+.146,1.43,.81,.03,i%2?0x6e7975:0x65726d);
  box(x,4.92,back+.172,.042,.9,.032,0xb9b4a5);
 }
 box(veranda,3.24,-.36,w,.16,1.48,0xb2a58e);
 box(veranda,3.36,.39,w,.23,.08,0x8e8778);
 for(const x of [-2.28,-.17,1.94,4.05,6.16])
  box(x,4.31,.38,.062,1.79,.061,0xc8c2b2);
 box(veranda,4.05,.39,w,.064,.054,0x82897b);
 for(let i=0;i<26;i++)box(veranda-w/2+.2+i*.325,3.73,.386,.026,.56,.041,0x777e73);
 for(let i=0;i<3;i++){
  const x=veranda+(i-1)*(w/3);
  box(x,5.28,.44,w/3-.032,.066,1.37,0x83504f,.14);
  box(x,5.11,1.104,w/3-.032,.17,.042,0x985b57);
  box(x,5.09,1.128,w/3-.05,.045,.038,0x743b3b);
 }
 const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());if(!geometry)return null;
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.85});materials.push(material);g.add(new T.Mesh(geometry,material));
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=40;const ctx=canvas.getContext('2d');
 if(ctx){
  ctx.fillStyle='#ab927e';ctx.fillRect(0,0,256,40);ctx.fillStyle='#e8dfd5';ctx.font='bold 24px sans-serif';ctx.textAlign='center';ctx.fillText('FURRË BUKË LAMÇE',128,28,232);
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;textures.push(t);
  const m=new T.MeshStandardMaterial({map:t,roughness:.85});materials.push(m);
  const sign=new T.Mesh(new T.PlaneGeometry(4.3,.28),m);sign.position.set(0,2.79,.922);g.add(sign);
 }
 return g;
}
