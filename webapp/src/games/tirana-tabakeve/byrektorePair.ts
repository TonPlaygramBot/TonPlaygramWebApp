import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {petroMarketSteps,type MarketBay} from './petroMarketRow.mjs';

// Artwork drawn from the four supplied street and stairwell references.
// Atlas rectangles are in pixels, measured from the top-left of the sheet.
type Rect=readonly [number,number,number,number];
const bakerySign:Rect=[2,2,508,126], officeSign:Rect=[2,134,508,62];
const film:Rect=[2,202,240,136], sell:Rect=[2,344,252,44], buy:Rect=[258,344,252,44];
const emblem:Rect=[2,396,152,104], vent:Rect=[164,396,104,104];
const counter:Rect=[248,202,262,136];
const blank:Rect=[374,439,8,8];

function makeSheet(){
 const c=document.createElement('canvas');
 c.width=c.height=512;
 const ctx=c.getContext('2d')!;
 const fill=(rect:Rect,color:string)=>{ctx.fillStyle=color;ctx.fillRect(...rect);};
 fill([0,0,512,512],'#10121a');
 fill([284,398,224,110],'#ffffff');
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.shadowColor='#ffcd4a';ctx.shadowBlur=8;
 fill([25,20,60,88],'#fffaf0');
 ctx.shadowBlur=0;
 for(let i=0;i<6;i++)fill([29+27*(i%2),24+27*Math.floor(i/2),24,25],'#ffb929');
 ctx.font='900 58px sans-serif';ctx.lineWidth=5;ctx.strokeStyle='#fffef6';
 ctx.shadowColor='#52d6ff';ctx.shadowBlur=7;ctx.strokeText('BYREKTORE',296,66,373);
 ctx.shadowBlur=0;ctx.fillStyle='#58cdf9';ctx.fillText('BYREKTORE',296,66,373);
 ctx.font='bold 36px sans-serif';ctx.fillStyle='#f5e7ba';
 ctx.fillText('CENTURY 21 WEST',256,167,474);
 const gold='#c8b691';
 const mark=(x:number,y:number,k:number)=>{
  ctx.strokeStyle=gold;ctx.lineWidth=k*1.9;ctx.beginPath();
  ctx.arc(x,y,9*k,.24*Math.PI,1.76*Math.PI);ctx.stroke();
  ctx.fillStyle=gold;ctx.font='bold '+(10*k)+'px sans-serif';
  ctx.fillText('21',x+6*k,y+.5*k);
 };
 fill(film,'#15171a');
 for(let i=0;i<3;i++)for(let j=0;j<6;j++)mark(16+j*40,225+i*44,1.55);
 // Painted light falloff on the rear wall and floor. The table and
 // chairs in front are real geometry within the existing facade depth.
 for(let i=0;i<136;i++){
  const light=i<14?.48:i<94?1-(i-14)*.004:.52+(i-94)*.009;
  fill([248,202+i,262,1],`rgb(${234*light},${196*light},${140*light})`);
 }
 ctx.shadowBlur=12;ctx.shadowColor='#ffde9f';
 fill([299,213,160,3],'#fff7ce');ctx.shadowBlur=0;
 // Receding reveals and narrow joints in the tiles.
 const line=(x:number,y:number,u:number,v:number,color:string,w:number)=>{
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
 };
 for(const side of [-1,1]){
  for(let i=0;i<36;i++){
   const x=379+side*(130-i);
   line(x,203+i*.48,x,337-i*1.16,side<0?'#876045':'#785037',1.1);
  }
 }
 for(let i=-2;i<=2;i++)line(379+35*i,296,379+63*i,337,'#78614c',1);
 for(const y of [296,305,319])line(249,y,509,y,'#78614c',1);
 fill([286,270,186,26],'#644834');
 fill([286,269,186,2],'#8e6244');
 fill([286,293,186,3],'#473527');
 for(let i=0;i<5;i++)fill([288+36*i,272,1,21],'#8b654a');
 fill(emblem,'#25272b');mark(66,447,4.3);
 for(const [i,r] of [sell,buy].entries()){
  fill(r,'#232429');ctx.fillStyle=gold;ctx.font='bold 29px sans-serif';
  ctx.fillText(i?'SALE':'SHITJE',r[0]+126,r[1]+23);
 }
 fill(vent,'#a9abb0');
 ctx.fillStyle='#252e38';ctx.beginPath();ctx.arc(216,448,45,0,Math.PI*2);ctx.fill();
 for(let i=0;i<15;i++)fill([170+6.5*i,401,2,94],'#c7cdd1');
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

function mapRect(geo:T.BufferGeometry,[x,y,w,h]:Rect){
 const uv=geo.getAttribute('uv');
 for(let i=0;i<uv.count;i++){
  uv.setXY(i,(x+uv.getX(i)*w)/512,1-(y+(1-uv.getY(i))*h)/512);
 }
 return geo;
}

/** Shared atlas, one solid batch and one lit sign per level. Local +Z
 * faces the pavement. All dimensions retain the shallow game wall budget. */
export function createByrektorePair(materials:T.Material[],textures:T.Texture[]){
 const map=makeSheet();
 const shell=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.7});
 const lit=new T.MeshBasicMaterial({map,toneMapped:false});
 textures.push(map);materials.push(shell,lit);
 function mount(group:T.Group,bay:MarketBay){
  const bakery=bay.name==='BYREKTORE',steps=petroMarketSteps(bay);
  const parts:T.BufferGeometry[]=[];
  const add=(g:T.BufferGeometry,color:number,rect=blank)=>{
   const c=new T.Color(color),attr=g.getAttribute('position');
   const rgb=new T.BufferAttribute(new Float32Array(attr.count*3),3);
   for(let i=0;i<attr.count;i++)rgb.setXYZ(i,c.r,c.g,c.b);
   g.setAttribute('color',rgb);parts.push(mapRect(g,rect));
  };
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,tilt=0)=>{
   const g=new T.BoxGeometry(w,h,d);
   if(tilt)g.rotateX(tilt);
   add(g.translate(x,y-bay.y,z),color);
  };
  const print=(x:number,y:number,z:number,w:number,h:number,rect:Rect,yaw=0)=>{
   const g=new T.PlaneGeometry(w,h).rotateY(yaw).translate(x,y-bay.y,z);
   add(g,0xffffff,rect);
  };
  const {width,base,height}=bay;
  const top=base+height;
  const slate=0x222932,red=0x8c2924,ivory=0xe0e1db;
  const entry=steps[0];
  const centre=bakery?entry.x:0;
  box(0,bay.y,.155,width,height,.307,bakery?0x647487:ivory);

  if(bakery){
   // Dark shop frames, recessed centre, two glazed side lights, warm
   // counter and a partly raised roller shutter as in the open view.
   const x=entry.x;
   box(x,.796,.324,2.02,1.148,.025,slate);
   print(x,.691,.343,.868,.934,counter);
   box(x,base+.361,.407,.362,.028,.116,0x383433);
   box(x,base+.17,.41,.032,.34,.032,0x282728);
   box(x,base+.009,.41,.151,.018,.071,0x3d3029);
   for(const side of [-1,1]){
    const u=x+side*.695;
    box(u,.756,.359,.484,1.025,.069,side<0?0x34414c:0x465054);
    for(const v of [-.26,.26])box(u+v,.755,.409,.044,1.052,.064,slate);
    box(u,.598,.413,.488,.042,.049,slate);
    box(u,.259,.41,.49,.074,.079,slate);
    const chair=x+side*.263;
    for(const leg of [-.079,.079]){
     for(const z of [.399,.483])
      box(chair+leg,base+.115,z,.012,.23,.012,0x372d23);
     box(chair+leg,base+.334,.484,.011,.236,.011,0x5b4c35);
    }
    box(chair,base+.235,.436,.19,.025,.119,0x87402a);
    box(chair,base+.41,.486,.19,.117,.019,0xb7783d);
    box(chair,base+.472,.486,.2,.016,.024,0xe7ac68);
   }
   for(let i=0;i<5;i++)box(x,1.196+i*.049,.416,2.04,.045,.075,i===0?0x404b55:0x66727c);
   box(x,1.46,.365,2.075,.065,.11,0x424e5a);
   // Tiled cheeks, shaded landing and the left condenser in the recess.
   for(const side of [-1,1]){
    const u=x+side*1.023;
    box(u,.923,.607,.078,1.694,.598,side===-1?0xd3dadc:0x656b72);
    for(let row=0;row<4;row++)for(let col=0;col<3;col++)
     box(u,.191+row*.221,.463+col*.222,.089,.214,.219,(row+col)%2?red:0x80231f);
   }
   box(-1.278,1.27,.603,.303,.27,.335,0xc4ccd1);
   print(-1.278,1.27,.772,.274,.258,vent);
   for(let i=0;i<6;i++)box(x+(i-2.5)*.324,base/2,.461,.32,base,.202,i%2?0xa97558:0xaf7e63);
   const lip=steps[steps.length-1].top;
   box(x,lip/2,.988,entry.w,lip,.058,0x948d80);
   for(let i=0;i<7;i++)box(x+(i-3)*.28,lip-.064,.996,.276,.12,.064,i%2?0xb9af9e:0xc4bcae);
   box(x,lip-.011,.99,entry.w,.025,.068,0xd1c8b5);
  }else{
   // Printed privacy film on the office windows and the door beside them.
   box(0,2.357,.327,3.19,1.087,.036,slate);
   for(let col=0;col<4;col++){
    const u=col===3?entry.x:-1.183+col*.712;
    const w=col===3?.83:.671;
    box(u,2.366,.359,w,1.014,.033,col===3?0x18262c:0x374454);
    print(u,2.09,.38,w,.405,film);
    box(u,2.828,.389,w,.029,.024,0x84919a);
   }
   box(.779,2.28,.408,.032,.255,.058,0xb7aea1);
   box(0,1.803,.36,width,.035,.166,ivory);
   box(entry.x,base-.04,.423,entry.w,.08,.124,0x8e897e);
   const last=steps[steps.length-1];
   const dy=last.top-entry.top,dz=entry.z-last.z;
   const angle=Math.atan2(dy,dz),length=Math.hypot(dy,dz);
   const y=(last.top+entry.top)/2,z=(entry.z+last.z)/2;
   // Solid dark side panel above the red divider and a continuous top rail.
   for(const side of [-1,1]){
    const u=entry.x+side*(entry.w/2+.029);
    for(const t of [entry,last])box(u,t.top+.202,t.z,.039,.408,.036,slate);
    box(u,y+.204,z,.042,.105,length+.028,slate,angle);
    box(u,y+.411,z,.05,.035,length+.047,0xb3afa4,angle);
   }
   const logo=new T.PlaneGeometry(.206,.136).rotateY(-Math.PI/2).rotateX(angle);
   add(logo.translate(.593,y+.204-bay.y,z),0xffffff,emblem);
  }

  for(const [i,s] of steps.entries()){
   const previous=i?steps[i-1].top:bakery?base:.08;
   box(s.x,s.top*.5,s.z,s.w,s.top,s.depth,bakery?0x707884:0x454143);
   const edge=s.z+(bakery?-1:1)*(s.depth/2-.006);
   box(s.x,s.top-.007,edge,s.w,.016,.013,bakery?0x9da7af:0xded8c6);
   if(!bakery){
    print(s.x,(s.top+previous)/2,s.z+s.depth/2+.001,s.w*.76,.096,i%2?sell:buy);
   }
  }
  const y=top-.19,w=bakery?1.31:3.04,h=bakery?.327:.30;
  box(centre,y,.392,w+.032,h+.022,.166,0x11141b);
  const board=new T.Mesh(mapRect(new T.PlaneGeometry(w,h),bakery?bakerySign:officeSign),lit);
  board.position.set(centre,y-bay.y,.4785);
  const trim=mergeGeometries(parts)!;
  parts.forEach(p=>p.dispose());
  group.add(new T.Mesh(trim,shell),board);
 }
 return {mount};
}
