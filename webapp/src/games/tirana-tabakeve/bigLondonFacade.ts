import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

export const BIG_LONDON_BUILDING='443994901';
export const BIG_LONDON_TENANT='node/11386381423';
type Host={id:string;p:number[][];h:number;minHeight?:number;holes?:number[][][]};
type Shop={id:string;buildingId:string;x:number;z:number;yaw:number};
export function mountBigLondonFacade(buildings:Host[],storefronts:Shop[],blocked:((x:number,z:number,r:number)=>boolean)|undefined,materials:T.Material[],textures:T.Texture[]){
 const host=buildings.find(b=>b.id===BIG_LONDON_BUILDING);
 const shop=storefronts.find(s=>s.id===BIG_LONDON_TENANT&&s.buildingId===BIG_LONDON_BUILDING);
 if(!host||!shop||!(Number.isFinite(shop.x)&&Number.isFinite(shop.z)&&Number.isFinite(shop.yaw))||blocked?.(shop.x,shop.z,6))return null;
 const node=new T.Group();node.name='Big London / Dhoma Britanike';
 node.userData={source:'https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj9oG-UA&heading=10&pitch=8',visualOnly:true};
 const ny=Math.sin(shop.yaw),nz=Math.cos(shop.yaw);
 // Existing shop anchor projects 0.22m in front of the mapped wall. Locate
 // the trim directly there without changing sidewalk, roads, or shop pose.
 node.position.set(shop.x+ny*.06,buildingGround(host),shop.z+nz*.06);node.rotation.y=shop.yaw;
 const geometry:T.BufferGeometry[]=[];
 function box(x:number,y:number,z:number,w:number,h:number,d:number,hex:number){
  const g=new T.BoxGeometry(w,h,d).translate(x,y,z),color=new T.Color(hex);
  const rgb=new Float32Array(g.getAttribute('position').count*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=color.r;rgb[i+1]=color.g;rgb[i+2]=color.b;}
  g.setAttribute('color',new T.BufferAttribute(rgb,3));geometry.push(g);
 }
 const wall=0xb7b1a9;const w=11.6;
 box(0,2.95,0,w,5.85,.14,wall);
 box(0,.25,.08,w,.50,.06,0x865d4e);
 box(-1.95,1.45,.10,7.35,1.86,.08,0xd1d6d8);
 box(-1.95,.67,.16,7.35,.56,.06,0xa5272d);
 box(-1.95,1.96,.167,7.30,.23,.05,0x354d70);
 box(3.72,1.45,.14,3.52,2.32,.06,0x283a42);
 for(const x of [-5.8,-3.17,-.36,2.02,3.68,5.80])box(x,1.52,.18,.12,2.44,.11,0xbab7ae);
 // Distinct tall white shop window wraps and silver mullions flank the
 // recessed entry in the dated photo. Retain existing authored outline.
 for(const x of [-5.60,-3.22,-.82,1.60])box(x,1.44,.202,.061,1.91,.043,0xc0c4bd);
 for(const x of [2.10,3.77,5.34])box(x,1.45,.201,.075,2.29,.06,0xb9b9ad);
 box(3.72,2.28,.209,3.28,.061,.06,0xc7c3b8);
 box(3.72,.33,.210,3.28,.075,.055,0xc1bdb2);
 for(const x of [3.62,3.90])box(x,1.31,.245,.052,.27,.068,0xb3b2a7);
 box(3.72,2.44,.163,3.28,.37,.06,0x546467);
 // Low gray roof edge rail and brick courses: original color geometry.
 for(let i=0;i<28;i++){
  const x=-5.47+.405*i;
  box(x,.18,.117,.37,.017,.025,0x92756a);
  if(x<1.6)box(x+.12,.31,.115,.37,.017,.025,0xa38271);
 }
 for(const y of [5.61,5.82])box(0,y,.115,11.56,.039,.057,0xa9aaa1);
 for(let i=0;i<21;i++)box(-5.70+.57*i,5.715,.12,.023,.222,.031,0xa6a8a0);
 for(let n=0;n<7;n++){
  const x=(n-3)*1.54;
  box(x,4.37,.111,1.45,1.92,.050,n%3===0?0x637d8b:0x6f8288);
  box(x,4.36,.155,1.5,.041,.046,0xabaca8);
  box(x+.75,4.37,.155,.065,1.98,.060,0xa3aab0);
 }
 box(0,5.47,.15,w,.11,.19,0xb2aaa1);
 box(0,3.22,.30,w,.13,.55,0xc7b7a2);
 const mesh=new T.Mesh(mergeGeometries(geometry),new T.MeshStandardMaterial({vertexColors:true,roughness:.78}));
 geometry.forEach(g=>g.dispose());materials.push(mesh.material);mesh.receiveShadow=true;node.add(mesh);
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
 const ctx=canvas.getContext('2d');
 if(ctx){
  ctx.fillStyle='#ddd9cc';ctx.fillRect(0,0,1024,128);
  ctx.font='bold 54px sans-serif';ctx.fillStyle='#415b6d';ctx.fillText('DHOMA BRITANIKE',26,78,625);
  ctx.fillStyle='#aa282e';ctx.fillText('BIG',677,80);ctx.fillStyle='#304a75';ctx.font='bold 40px sans-serif';ctx.fillText('MARKET',781,80);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map:tex,roughness:.81,emissive:0x45484b,emissiveIntensity:.25,emissiveMap:tex});materials.push(material);textures.push(tex);
  const sign=(x:number,y:number,width:number,start:number,end:number,m:T.Material)=>{
   const p=new T.PlaneGeometry(width,.35),uv=p.getAttribute('uv');
   for(let i=0;i<uv.count;i++)uv.setX(i,start+(end-start)*uv.getX(i));
   const s=new T.Mesh(p,m);s.position.set(x,y,.197);node.add(s);
  };
  sign(-1.72,5.68,6.8,0,.65,material);sign(3.66,2.82,3.65,.65,1,material);
 }
 return node;
}
