import * as T from 'three';
import type {ShopOpening} from '../tirana-regional-detail/layout';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

export const BIG_LONDON_BUILDING='443994901';
export const BIG_LONDON_TENANT='node/11386381423';
const FRONT_WIDTH=11.6;
// Reserve the real two-storey frontage rather than the narrow tenant pin.
// Use the mounted pose so an excluded race ribbon keeps its usual fallback.
export function bigLondonClearance(node:T.Group|undefined,ordinary:ShopOpening):ShopOpening{
 if(!node?.visible)return ordinary;
 const {x,z}=node.position,s=Math.sin(node.rotation.y),c=Math.cos(node.rotation.y);
 const upper:ShopOpening=(id,u,v,nx,nz,width)=>{
  if(String(id)!==BIG_LONDON_BUILDING||nx*s+nz*c<.99)return false;
  const dx=u-x,dz=v-z;
  return Math.abs(dx*s+dz*c)<.6&&Math.abs(dx*c-dz*s)<(FRONT_WIDTH+width)/2+.06;
 };
 const ground:ShopOpening=(...args)=>upper(...args)||ordinary(...args);
 return Object.assign(ground,{upper});
}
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
 const wall=0xb7b1a9;const w=FRONT_WIDTH;
 box(0,2.95,0,w,5.85,.14,wall);
 box(0,.25,.08,w,.50,.06,0x865d4e);
 box(-1.95,1.45,.10,7.35,1.86,.08,0xd1d6d8);
 box(-1.95,.67,.16,7.35,.56,.06,0xa5272d);
 box(-1.95,1.96,.167,7.30,.23,.05,0x354d70);
 box(3.72,1.45,.14,3.52,2.32,.06,0x283a42);
 // Retain the reviewed red and blue wraps, three white display bays and
 // paired doors. The former independent pillar grid crossed the panes,
 // one pull and both signs. Set the stiles from the pane divisions instead.
 const aluminium=0xbabcb6,stone=0xd8d4ca,seal=0x364042;
 for(const x of [-5.72,1.84,5.63])box(x,1.52,.14,.16,2.44,.21,stone);
 for(const x of [-5.60,-3.22,-.82,1.60])box(x,1.425,.197,.075,1.93,.078,aluminium);
 for(const [y,colour] of [[.453,aluminium],[.966,stone],[1.82,stone],[2.364,aluminium]]){
  box(-2,y,.20,7.26,.047,.062,colour);
 }
 box(-2,2.48,.101,7.36,.18,.09,stone);
 box(-2,2.315,.21,7.26,.05,.07,0x8b8e85);
 // The wall-side edges of the door furniture are joined to the glass.
 // Keep the threshold within the existing cornice projection.
 for(const x of [2.10,3.72,5.34])box(x,1.45,.198,.071,2.29,.067,aluminium);
 for(const y of [.33,2.28,2.58])box(3.72,y,.201,3.30,.062,.071,aluminium);
 for(const x of [3.58,3.86]){
  for(const y of [1.158,1.449])box(x,y,.209,.043,.039,.096,seal);
  box(x,1.304,.256,.035,.324,.039,0xe0e0d5);
 }
 box(3.72,.069,.32,3.48,.138,.49,0x9b9184);
 box(3.72,.206,.218,3.42,.137,.28,stone);
 box(3.72,.276,.284,3.20,.014,.106,seal);
 for(const x of [2.91,4.53])box(x,.454,.189,1.553,.132,.045,aluminium);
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
  box(x,4.37,.111,1.49,1.92,.083,n%3===0?0x637d8b:0x6f8288);
  box(x,4.36,.165,1.50,.045,.052,aluminium);
  box(x+.77,4.37,.166,.065,1.98,.060,aluminium);
 }
 box(-5.39,4.37,.166,.065,1.98,.060,aluminium);
 for(const y of [3.37,5.37])box(0,y,.153,10.86,.046,.168,seal);
 box(0,5.47,.15,w,.11,.19,0xb2aaa1);
 box(0,3.22,.30,w,.13,.55,0xc7b7a2);
 box(0,3.145,.253,w,.035,.414,0x615f56);
 box(0,3.22,.575,w,.135,.022,stone);
 // Support the labels on solid sign boxes, ahead of rail and door trim.
 const labels=[
  {x:-1.72,y:5.68,w:6.80,z:.210,start:0,end:660},
  {x:3.66,y:2.861,w:3.65,z:.270,start:664,end:1024},
 ];
 for(const label of labels){
  box(label.x,label.y,(.06+label.z)/2,label.w+.052,.391,label.z-.06,0x635f57);
  box(label.x,label.y-.184,label.z,label.w+.052,.023,.022,0x8b8579);
 }
 const mesh=new T.Mesh(mergeGeometries(geometry),new T.MeshStandardMaterial({vertexColors:true,roughness:.78}));
 geometry.forEach(g=>g.dispose());materials.push(mesh.material);mesh.receiveShadow=true;node.add(mesh);
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
 const ctx=canvas.getContext('2d');
 if(ctx){
  // Reuse the 1024 × 128 sign atlas. The lower strip carries small,
  // original sky/interior value gradients behind the physical frames.
  // They contain no borrowed imagery or extra names.
  ctx.fillStyle='#e9e6de';ctx.fillRect(0,0,1024,64);
  ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.font='bold 48px sans-serif';ctx.fillStyle='#293d4f';ctx.fillText('DHOMA BRITANIKE',330,33,610);
  ctx.fillStyle='#b2232c';ctx.fillText('BIG',735,33,113);
  ctx.fillStyle='#283f71';ctx.font='bold 38px sans-serif';ctx.fillText('MARKET',904,33,196);
  const panes:T.BufferGeometry[]=[];
  function plane(x:number,y:number,z:number,w:number,h:number,u:number,v:number,dx:number,dy:number){
   const p=new T.PlaneGeometry(w,h).translate(x,y,z),uv=p.getAttribute('uv');
   for(let i=0;i<uv.count;i++)uv.setXY(i,(u+uv.getX(i)*dx)/1024,1-(v+(1-uv.getY(i))*dy)/128);
   panes.push(p);
  }
  for(const l of labels)plane(l.x,l.y,l.z+.003,l.w,.35,l.start+2,3,l.end-l.start-4,58);
  for(let i=0;i<12;i++){
   const u=i*84,door=i>=7&&i<9,wrap=i>=9;
   const gradient=ctx.createLinearGradient?.(0,64,0,128);
   gradient?.addColorStop(0,wrap?'#c4cace':door?'#2c3e49':'#40535c');
   gradient?.addColorStop(.31,wrap?'#e0e1dc':door?'#506472':'#8298a1');
   gradient?.addColorStop(.70,wrap?'#d9dbd6':door?'#35494f':'#596d6f');
   gradient?.addColorStop(1,wrap?'#acb5b6':door?'#213337':'#334547');
   ctx.fillStyle=gradient??(wrap?'#d9dbd6':'#51666a');ctx.fillRect(u,64,84,64);
   // Continue reflections across adjacent panes rather than stamping
   // the same diagonal in each opening.
   const pane=wrap?i-9:door?i-7:i;
   const streaks=wrap?[.61,2.82]:door?[1.08,1.62]:[.58,1.07,2.04,3.78,5.64,6.2];
   ctx.save();ctx.beginPath();ctx.rect(u,64,84,64);ctx.clip();
   for(const [j,x] of streaks.entries()){
    const a=u+3+(x-pane)*78,w=j%2?8:45;
    ctx.fillStyle=j%2?'rgba(244,250,255,.065)':'rgba(244,250,255,.115)';
    ctx.beginPath();ctx.moveTo(a,64);ctx.lineTo(a+w,64);
    ctx.lineTo(a+w-30,128);ctx.lineTo(a-30,128);ctx.fill();
   }
   ctx.restore();
   if(i<7){
    ctx.fillStyle='rgba(30,43,52,.32)';
    for(let n=0;n<3+i%4;n++)ctx.fillRect(u,65+3*n,84,2);
    plane((i-3)*1.54,4.37,.155,1.48,1.91,u+3,66,78,60);
   }else if(door){
    plane(i===7?2.91:4.53,1.38,.174,1.55,1.74,u+3,66,78,60);
   }else{
    plane((i-10)*2.40-2,1.39,.145,2.33,.82,u+3,66,78,60);
   }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const material=new T.MeshStandardMaterial({map:tex,roughness:.60,emissive:0x45484b,emissiveIntensity:.25,emissiveMap:tex});
  materials.push(material);textures.push(tex);
  const detail=new T.Mesh(mergeGeometries(panes),material);
  detail.receiveShadow=true;node.add(detail);panes.forEach(p=>p.dispose());
 }
 return node;
}
