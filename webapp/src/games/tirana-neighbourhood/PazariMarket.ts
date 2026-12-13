import * as T from 'three';
import {marketExterior} from '../tirana-city-source/oldTownExterior.mjs';
import {OldTownParts,type XYZ} from './OldTownParts';

const steel=0x354951,steelLight=0x72888b,cream=0xf4dcb2,oak=0xb67e42;
const greens=[0x405d23,0x65863d,0x56712e];
const produce=[
 [0xbf3930,0xe3502a,0x942721],[0xd76411,0xff9431,0xef7720],
 [0x91a938,0x7a912b,0xb3b63b],[0xe5a82a,0xf6cc43,0xeabe39],
 [0x74354b,0x59364f,0x904960],[0x648139,0x447138,0x9dad43]
];
const stallWords=['MOLLË','PORTOKALLE','DARDHË','LIMONË','KUMBULLA','PERIME'];
const covers=[0x446e57,0xb64931,0xbd8233,0x356974];
type Sign={p:XYZ;yaw:number;w:number;h:number;index:number};

// One shared inscription sheet. All lettering and the fruit motif are drawn
// locally. These are produce labels rather than fictional vendor identities.
function labels(sites:Sign[]){
 if(typeof document==='undefined')return;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const words=['PAZARI I RI','FRUTA  •  PERIME',...stallWords];
 words.forEach((name,i)=>{
  ctx.save();ctx.translate(0,i*128);
  ctx.fillStyle=i<2?'#163e43':'#293931';ctx.fillRect(0,0,512,128);
  ctx.lineWidth=3;ctx.strokeStyle='#ddbd74';ctx.strokeRect(8,8,496,112);
  ctx.fillStyle='#f7dfab';ctx.font=i<2?'bold 59px Georgia':'bold 60px Arial';
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(name,285,67,395);
  ctx.fillStyle=i===3?'#f49340':'#cd5637';ctx.beginPath();ctx.arc(53,71,23,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#b3c67c';ctx.beginPath();ctx.ellipse(62,39,16,7,-.56,0,Math.PI*2);ctx.fill();ctx.restore();
 });
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const geo=new T.BufferGeometry(),positions:number[]=[],uv:number[]=[];
 for(const s of sites){
  const [x,y,z]=s.p;
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   positions.push(x+(u-.5)*s.w*Math.cos(s.yaw),y+(v-.5)*s.h,z-(u-.5)*s.w*Math.sin(s.yaw));
   uv.push(.004+.992*u,1-(s.index+1-.016-v*.968)/8);
  }
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map:tex,roughness:.78,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.19}));
 mesh.name='Pazari i Ri · hanging signs';return mesh;
}

/** Match the exact four panel ridges and the existing sixteen interior
 * tables. Everything is inside way 623438669, including the eave details. */
export function pazariMarket(ring:number[][]){
 const model=marketExterior(ring);if(!model)return;
 const [a,b,,d]=ring,dx=b[0]-a[0],dz=b[1]-a[1],width=Math.hypot(dx,dz),length=Math.hypot(d[0]-a[0],d[1]-a[1]);
 const yaw=-Math.atan2(dz,dx),c=Math.cos(yaw),s=Math.sin(yaw);
 const pos=(x:number,y:number,z:number):XYZ=>[a[0]+x*c+z*s,y,a[1]-x*s+z*c];
 const structure=new OldTownParts(),detail=new OldTownParts(),signs:Sign[]=[];
 const beam=(color:number,p:XYZ,q:XYZ,r:number)=>structure.beam(color,pos(...p),pos(...q),r);
 const truss=(u:number,v:number,h:number,t:number)=>beam(steel,[u,4.48,t],[v,h,t],.075);
 // Exposed transverse lattice, suspended lighting rails and bargeboards.
 // Derive every slope from the current roof mesh, not the generic block.
 for(const [i,panel] of model.roof.entries()){
  const distance=([x,,z]:XYZ)=>Math.hypot(x-a[0],z-a[1]);
  const lo=distance(panel[0]),hi=distance(panel[3]),h0=panel[0][1],h1=panel[3][1];
  const lower=(k:number)=>lo+.085+(hi-lo-.17)*k/6;
  const roof=(k:number)=>h0+(h1-h0)*k/6-.13;
  for(const v of [.012,.4,.6,.988]){
   const z=v*length;
   beam(steel,[lower(0),4.48,z],[lower(6),4.48,z],.14);
   beam(steelLight,[lower(0),roof(0),z],[lower(6),roof(6),z],.124);
   for(let j=0;j<6;j++){
    truss(lower(j),lower(j),roof(j),z);
    truss(lower(j%2?j:j+1),lower(j%2?j+1:j),roof(j%2?j+1:j),z);
   }
  }
  for(let j=1;j<20;j++){
   const z=j*length/20;
   if(j%4)beam(steelLight,[lower(0),roof(0)+.115,z],[lower(6),roof(6)+.115,z],.045);
  }
  if(i===1||i===3)beam(steel,[lo,h0-.07,.12],[lo,h0-.07,length-.12],.17);
 }
 for(const side of [-1,1]){
  const end=side<0?.88:length-.88,angle=side<0?yaw+Math.PI:yaw;
  for(const i of [0,1]){
   const x=width*(i?.746:.246),w=i?4.2:4.62,y=3.61,h=.93;
   for(const sign of [-1,1])beam(steel,[x+sign*w*.37,4.5,(side<0?.012:.988)*length],[x+sign*w*.37,y+.35,end],.038);
   structure.box(0x684c34,...pos(x,y,end),w+.12,h+.1,.098,yaw);
   signs.push({p:pos(x,y,end+side*.062),yaw:angle,w,h,index:i});
  }
  for(let j=0;j<4;j++){
   const x=width*[.151,.337,.643,.844][j],z=side<0?2.22:length-2.22;
   const local=(u:number,y:number,v:number)=>pos(x+u,y,z+side*v);
   const part=(color:number,u:number,y:number,v:number,w:number,h:number,d:number)=>
    structure.box(color,...local(u,y,v),w,h,d,yaw);
   const accent=covers[(j+(side<0?1:0))%4],crop=(j+(side<0?2:0))%6;
   // Stepped counters, timber slats and narrow striped valances.
   for(const k of [-1,1]){
    // Both supports embed 6 mm in the existing .083-metre sett floor.
    part(steel,k*1.26,1.402,-.49,.07,2.65,.07);part(steel,k*1.26,.472,.48,.07,.79,.07);
    beam(steel,[x+1.26*k,2.16,z-side*.49],[x+1.26*k,2.64,z+side*.61],.041);
   }
   part(0x62432b,0,.47,.46,2.57,.72,.11);
   for(let k=0;k<5;k++)part(k%2?oak:0x966334,0,.19+k*.137,.544,2.53,.116,.062);
   for(const k of [-1,0,1])part(0x734830,k*1.19,.47,.591,.065,.69,.03);
   for(let k=0;k<13;k++){
    const u=(k-6)*.216,color=k%2===0?accent:cream;
    structure.box(color,...local(u,2.78,0),.217,.05,1.56,yaw,side*.15);
    part(color,u,2.565,.763,.218,.213,.038);
   }
   part(oak,0,.836,0,2.77,.11,1.31);
   part(0x654638,0,.503,.655,1.14,.34,.057);
   signs.push({p:local(0,.503,.69),yaw:angle,w:1.09,h:.285,index:crop+2});
   for(let row=0;row<2;row++)for(let q=0;q<4;q++){
    const u=(q-1.5)*.65,v=.31-row*.62,y=.915+row*.165;
    part(row?0x805537:0x96603f,u,y-row*.074,v,.635,.067+row*.165,.601);
    for(const dir of [-1,1]){
     part(oak,u+.299*dir,y+.072,v,.033,.155,.596);
     part(0xca9965,u,y+.072,v+dir*.279,.582,.136,.035);
    }
    const variety=(crop+row+(q>1?1:0))%6;
    for(let k=0;k<13;k++){
     const size=.079+((k+q+j)%3)*.003,seed=j*47+k*13+q*7+row*31;
     const px=u+(k<9?k%3-1:(k-9)%2-.5)*.172;
     const pz=v+(k<9?Math.floor(k/3)-1:Math.floor((k-9)/2)-.5)*.16;
     const py=y+.102+(k<9?0:.103);
     detail.bulb(produce[variety][seed%3],...local(px,py,pz),size,size*(variety===2?1.24:1),size,yaw);
     if(k>=9&&seed%3===0)detail.bulb(greens[q%3],...local(px+.034,py+.078,pz),.06,.014,.029,yaw+seed);
    }
   }
   // Suspended scale with three chains and a shallow bowl.
   const pivot=local(-1.11,2.2,.22);
   detail.beam(steel,pivot,local(-1.11,2.7,.22),.015);
   detail.bulb(accent,...pivot,.135,.135,.079,yaw);
   detail.bulb(cream,...local(-1.11,2.2,.295),.107,.107,.017,yaw);
   detail.beam(steel,local(-1.11,2.2,.315),local(-1.07,2.274,.315),.012);
   for(const t of [0,2.095,4.19])detail.beam(steelLight,local(-1.11,2.07,.22),local(-1.11+.17*Math.cos(t),1.71,.22+.17*Math.sin(t)),.012);
   detail.bulb(0x9caba9,...local(-1.11,1.68,.22),.22,.042,.22,yaw);
  }
 }
 // Fill the free corners round the current three pieces per interior tray.
 for(const [i,[color,p]] of model.produce.entries())if(i%3===0){
  const u=(p[0]-a[0])*c-(p[2]-a[1])*s+.08,v=(p[0]-a[0])*s+(p[2]-a[1])*c+.14;
  for(const [x,z] of [[.08,.14],[-.08,0],[.08,0],[0,-.216],[0,.216],[0,0]]){
   detail.bulb(color,...pos(u+x,z===0&&x===0?.936:.86,v+z),.061,.06,.064,yaw);
  }
 }
 const hall=structure.build('Pazari i Ri · trusses and counters');
 const sheet=labels(signs);if(sheet)hall.add(sheet);
 return {hall,display:detail.build('Pazari i Ri · stacked produce and scales')};
}
