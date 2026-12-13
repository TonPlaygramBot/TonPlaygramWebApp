import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {NINE_STOREY_IDS,nineStoreyBays} from '../tirana-city-source/oldTownExterior.mjs';
import type {OldTownFixture} from './oldTownPublicRealm.mjs';
import type {StreetLifeData} from '../tirana-street-life/registry.mjs';
import {OldTownParts,type XYZ} from './OldTownParts';

const ink=0x243033,alloy=0x9ca7a2,ivory=0xe6d6b5;
type Block={id:string;p:number[][];h:number};
type Clearance=(x:number,z:number,pad:number)=>boolean;
type Site={x:number;z:number;yaw:number};

function transform({x,z,yaw}:Site){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return (u:number,y:number,v:number):XYZ=>[x+u*c+v*s,y,z-u*s+v*c];
}

/** Extra relief follows the exact upper balconies in ReferenceFacades.
 * Restrict it to the west-facing Dibra elevations, above the shop bands. */
export function dibraElevations(buildings:Block[]){
 const parts=new OldTownParts();
 for(const block of buildings){
  const ordinal=NINE_STOREY_IDS.indexOf(block.id);
  if(ordinal<0)continue;
  for(const e of facadeEdges(block.p)){
   if(e.length<6||e.nx>-.42)continue;
   for(const bay of nineStoreyBays(e.length,block.h,ordinal)){
    if(!bay.n)continue;
    const {n,y,width,story}=bay;
    const p=transform({x:e.a[0]+e.ux*bay.u,z:e.a[1]+e.uz*bay.u,yaw:e.yaw});
    const box=(color:number,u:number,h:number,v:number,w:number,d:number,depth:number,pitch=0)=>
     parts.box(color,...p(u,h,v),w,d,depth,e.yaw,pitch);
    const id=Math.round(bay.u+e.length)+ordinal*17+n*13;
    if(!bay.balcony){
     if(id%4!==1)continue;
     const drop=.35+(id%3)*.16;
     box(0xc2baa4,0,y+.76-drop/2,.188,width,drop,.045);
     for(let k=0;k<drop-.04;k+=.118)box(0x847e73,0,y+.71-k,.215,width,.018,.009);
     continue;
    }
    const sill=n*story+.4;
    // Individual steel stanchions rise above the original infill panels.
    box(0x5c605e,0,sill+.94,.555,width+.41,.046,.064);
    for(const u of [-.91,-.46,0,.46,.91])box(0x656964,u,sill+.73,.55,.033,.42,.039);
    if(bay.awning){
     const canvas=[0x5c897e,0xa2563c,0xbf8542,0x416d82][(id+ordinal)%4];
     for(let i=-4;i<=4;i++){
      const color=i%2?ivory:canvas;
      box(color,i*.18,y+1.01,.423,.18,.041,.65,.36);
      box(color,i*.18,y+.854,.722,.18,.112,.045);
     }
    }else if(id%5===0){
     // A few louvred balcony enclosures and older exterior sun shades.
     for(let i=0;i<6;i++)box(0xd6c9ad,0,y+.83-i*.108,.505,width+.24,.083,.056,-.12);
    }
    if(id%3===1){
     box(0x974e36,.19,sill+.63,.62,.87,.19,.17);
     for(let k=0;k<4;k++){
      const u=k*.193-.1;
      parts.bulb(k%2?0x576b35:0x486137,...p(u,sill+.78,.63),.146,.12,.103,e.yaw);
      if(k!==1)parts.bulb(id%2?0xb83d39:0xe1a43e,...p(u,sill+.88,.691),.052,.051,.05);
     }
    }
   }
  }
 }
 return parts.build('9 Katëshet · balcony gardens and shades');
}

// Side elevation shared between bikes on the mapped rack and the mounted
// display. Wheels, spokes, frame and bars are separate solid details.
function bicycle(parts:OldTownParts,site:Site,base:number,color:number){
 const local=transform(site);
 const p=(x:number,y:number,z=0)=>local(x,base+y,z);
 const spoke=(a:XYZ,b:XYZ,w:number,c:number)=>parts.beam(c,a,b,w);
 const rear=p(-.49,.337),front=p(.49,.337);
 for(const x of [-.49,.49]){
  parts.ring(ink,p(x,.337),site.yaw,.316);
  parts.ring(alloy,p(x,.337),site.yaw,.291);
  for(let i=0;i<7;i++){
   const dx=.289*Math.cos(i*Math.PI/7),dy=.289*Math.sin(i*Math.PI/7);
   spoke(p(x-dx,.337-dy),p(x+dx,.337+dy),.008,alloy);
  }
 }
 const hub=p(-.074,.32),top=p(-.18,.75),head=p(.34,.72);
 for(const [a,b] of [[rear,hub],[hub,top],[rear,top],[top,head],[head,hub],[head,front]])spoke(a,b,.037,color);
 spoke(top,p(-.22,.916),.029,alloy);
 parts.box(0x633e26,...p(-.22,.918),.222,.06,.112,site.yaw);
 spoke(head,p(.28,.979),.026,alloy);
 spoke(p(.28,.979,-.168),p(.28,.979,.168),.024,ink);
 spoke(p(-.18,.22),p(.025,.43),.024,ink);
 // Place the sprocket, chainring and both chain runs on the same side.
 parts.ring(alloy,p(-.49,.337,.043),site.yaw,.043);
 parts.ring(0x586365,p(-.074,.32,.043),site.yaw,.098);
 for(const sign of [-1,1])spoke(p(-.49,.337+sign*.043,.043),p(-.074,.32+sign*.098,.043),.009,ink);
}

export function cycleDisplays(racks:OldTownFixture[],streets:StreetLifeData,blocked:Clearance,pavement:(x:number,z:number)=>number){
 const parts=new OldTownParts();
 for(const site of racks){
  if(site.id!=='node/6847572247'||site.count!==4||site.capacity!==8||blocked(site.x,site.z,1.52))continue;
  const at=transform(site);
  for(const [i,u] of [-.585,.386].entries()){
   const [x,,z]=at(u,0,0);
   bicycle(parts,{x,z,yaw:site.yaw+(i?1:-1)*Math.PI/2},Math.max(.081,pavement(x,z)),i?0x2a7f89:0xb04630);
  }
 }
 const shop=streets.storefronts.find(s=>s.id==='node/4464782049'&&s.shop==='bicycle'&&s.buildingId==='1197088779');
 if(shop&&!blocked(shop.x,shop.z,2.25)){
  const p=transform(shop),[x,,z]=p(-1.105,0,.526);
  for(const u of [-1.59,-.61])parts.box(ink,...p(u,1.31,.41),.06,.066,.31,shop.yaw);
  bicycle(parts,{x,z,yaw:shop.yaw},.976,0xc46129);
 }
 return parts.build('Ushtari i Panjohur – 9 Katëshet · bicycles');
}

export function tahsinForecourt(streets:StreetLifeData,blocked:Clearance){
 const parts=new OldTownParts();
 const site=streets.fuel.find(s=>s.id==='way/735269860'&&s.canopy&&s.street==='Rruga Hoxha Tahsin');
 if(site&&!blocked(site.x,site.z,Math.hypot(site.width,site.depth)/2)){
  // Local heights align with StreetLifeLayer's existing canopy and pumps.
  const p=transform(site);
  const box=(color:number,u:number,y:number,v:number,w:number,h:number,d:number)=>
    parts.box(color,...p(u,y+.12,v),w,h,d,site.yaw);
  const green=0x256453;
  for(let k=-6;k<=6;k++)box(0xabb6af,k*.497,4.0,0,.036,.043,site.depth-.04);
  for(const i of [-1,1]){
   const u=site.width*.29*i;
   box(green,i*(site.width/2-.014),4.24,0,.036,.18,site.depth);
   box(0xcd9f4d,0,4.094,i*(site.depth/2-.007),site.width-.028,.03,.047);
   for(const side of [-1,1]){
    const v=side*site.depth*.325;
    box(0x586460,u,3.962,v,1.48,.079,.33);
    box(0xffedc1,u,3.911,v,1.34,.041,.23);
    box(0xf2ecdf,u+side*.22,1.292,.286,.102,.152,.017);
    for(let k=0;k<4;k++)box(0x6f827f,u+side*.22,1.345-.035*k,.303,.079,.012,.009);
    box(0x415550,u,.577,side*.253,.556,.36,.025);
    for(let k=0;k<5;k++)box(0x9aa9a3,u,.45+.06*k,side*.268,.508,.024,.015);
    // The original unit has straight risers. Add flexible curved returns
    // and couplings inside its existing raised concrete island.
    const lx=u+side*.45;
    let last=p(lx,1.57,0);
    for(let k=1;k<=12;k++){
     const t=k/12;
     const next=p(lx+side*.17*Math.sin(t*Math.PI),1.57-.47*t-.87*Math.sin(t*Math.PI),t*.268);
     parts.beam(ink,last,next,.036);last=next;
    }
    parts.beam(green,last,p(lx-side*.096,1.298,.26),.068);
    box(0x97a3a4,lx,1.319,0,.102,.038,.097);
   }
  }
 }
 return parts.build('Rruga Hoxha Tahsin · Bolv-Oil soffit and island details');
}

// Continue the existing plinth's seven stone courses round the ungrooved
// sides. Retain the sculpture, the already-modelled relief face and its joints.
export function monumentSides(monuments:readonly (Site&{id:string;plinth:{w:number;h:number;d:number}})[],blocked:Clearance){
 const parts=new OldTownParts(),site=monuments.find(s=>s.id==='unknown-partisan');
 if(site&&!blocked(site.x,site.z,1.5)){
  const {w,h,d}=site.plinth;
  const p=transform(site),stone=[0xc1b49f,0xc5b9a3,0xbfb098,0xcabbab];
  for(const side of [-1,1]){
   for(let row=0;row<7;row++){
    const count=row%2?3:2;
    for(let k=0;k<count;k++){
     const t=(k+.5)/count-.5;
     const y=(row+.5)*h/7;
     parts.box(stone[(row*7+k)%4],...p(side*(w/2+.009),y,t*d),.021,h/7-.017,d/count-.014,site.yaw);
     if(side===1)parts.box(stone[(row+3*k)%4],...p(t*w,y,d/2+.01),w/count-.016,h/7-.017,.024,site.yaw);
    }
   }
  }
  for(const [y,t,c] of [[.28,.09,0xae9f8e],[h-.14,.035,0x9a8a75],[h-.066,.095,0xcebfab]])
   parts.box(c,...p(0,y,0),w+.086,t,d+.086,site.yaw);
 }
 return parts.build('Ushtari i Panjohur · plinth stonework');
}
