import type {ShopPaint} from './observedShops';
import type {StreetPart} from './streetModels.mjs';

// © OpenStreetMap contributors. See docs/tirana-lana-fascias.md for each
// Panoramax view, partial matches and the separate map-only display pass.
export const lanaBays:readonly ShopPaint[] = [
  {id:"district/node/14200632000",host:"1197160392",name:"Worldflex",
    x:-859.441,z:568.445,yaw:0.236,width:4.15,
    bg:"#252324",fg:"#f4eadb",edge:"#353031",style:"wave",caps:true},
  {id:"node/9128751921",host:"1197160394",name:"Berlin Texx",
    x:-751.072,z:539.194,yaw:0.188,width:4.8,
    bg:"#39833c",fg:"#f7f5e5",edge:"#28392c",caps:true,outline:true},
  {id:"node/10865763747",host:"414666915",name:"Inter-Office",
    x:-738.184,z:541.676,yaw:-0.562,width:4.8,
    bg:"#232328",fg:"#f7f4fd",edge:"#4b756e",caps:true,style:"light"},
  {id:"node/4527237290",host:"414668129",name:"Vodafone",
    x:-476.41,z:483.313,yaw:1.77,width:4.8,
    bg:"#c51a37",fg:"#fff9f2",edge:"#ac1a2a",label:"vodafone",style:"roundel",subtitle:"Rr. Sami Frashëri"},
  {id:"arterial/node/6811662809",host:"1184340342",name:"Vodafone",
    x:-1603.921,z:805.971,yaw:-2.903,width:4.15,
    bg:"#c51835",fg:"#fffaf7",edge:"#e4e2df",label:"vodafone",style:"roundel",subtitle:"Blv. Bajram Curri"},
  {id:"node/9124938763",host:"404081113",name:"Roma",
    x:-182.782,z:505.953,yaw:-2.939,width:4.8,
    bg:"#593e39",fg:"#f6eacf",edge:"#a37a47",canvas:"#77534e",style:"serif"},
  {id:"node/12071374677",host:"404081121",name:"Gena Nail's",
    x:-164.108,z:502.216,yaw:-2.945,width:4.8,
    bg:"#302f33",fg:"#e0bf82",edge:"#423e39",style:"light"},
  {id:"node/12071389490",host:"404081113",name:"AmiEvent",
    x:-227.477,z:515.153,yaw:-2.939,width:4.8,
    bg:"#e4dfdb",fg:"#746157",edge:"#cec9bf",caps:true,style:"serif"},
];

// Only the mapped uses are known along this block. Keep its existing colours,
// names and glass, and fit the original lettering and the fixed display panes.
const samiHosts=new Set(['361451883','414668352','414668129','331543903']);
type Bay={type:string;parts:StreetPart[];trim?:StreetPart[];signs:{text:string;fitted?:boolean;caption?:string;arcade?:string}[]};
type Site={id:string;buildingId:string;name:string|null;width:number};
export function fitLanaShop(model:Bay,site:Site,paint?:ShopPaint){
  const face=model.signs[0];
  if(!face||face.arcade||face.text!==site.name)return;
  const observed=paint&&lanaBays.includes(paint);
  if(!observed&&!samiHosts.has(site.buildingId))return;
  if(!face.caption)face.fitted=true;
  if(model.type==='arterial-storefront'){
    // Wrap existing transoms, uprights and sills around the same panes.
    if(observed)for(const p of model.parts){
      const [w,h]=p.s;
      if((w===.042&&h===2.317)||h===.05||h===.047||h===.21)
        p.color=parseInt(paint.edge.slice(1),16);
    }
    return;
  }
  if(model.type!=='storefront')return;
  const trim=model.trim??=[];
  // The entry uses a shorter, recessed pane. Derive each reveal directly
  // from the window to respect both narrow and shallow-mounted shops.
  for(const pane of model.parts){
    if(pane.shape!=='glass'||pane.p[1]===1.4)continue;
    const [x,y,z]=pane.p,[w,h,d]=pane.s;
    const front=z+d/2;
    const edge=observed?parseInt(paint.edge.slice(1),16):0x59524a;
    const reveal=(color:number,dx:number,dy:number,width:number,height:number,depth:number)=>{
      trim.push({shape:'box',color,p:[x+dx,y+dy,front+depth/2],s:[width,height,depth]});
    };
    reveal(edge,0,h/2-.26,w-.04,.038,.025);
    reveal(edge,0,-h/2+.075,w-.04,.15,.023);
    reveal(0xc1b7a2,0,-h/2+.16,w-.04,.019,.032);
    for(const side of [-1,1]){
      reveal(edge,side*w*.278,h/2-.125,.028,.231,.023);
    }
  }
}
