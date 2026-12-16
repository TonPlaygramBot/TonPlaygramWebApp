import type {ShopPaint} from './observedShops';

// The mapped identity and the photographed wording can differ. Use the
// reviewed pose only. See docs/tirana-elbasan-bays.md for dates and credits.
export const elbasanBays:readonly ShopPaint[] = [
  {id:"node/4568794865",host:"562087857",name:"Artisti",
    x:484.668,z:440.578,yaw:1.792,width:4.8,
    bg:"#242326",fg:"#d74751",edge:"#363331",canvas:"#363734",style:"script",badge:"24 H"},
  {id:"district/node/4709682889",host:"551282000",name:"Vjola",
    x:520.946,z:409.755,yaw:-1.754,width:4.15,
    bg:"#14513f",fg:"#f4f7ef",edge:"#646b68",style:"cross",mark:"#77eb96",
    label:"FARMACI",subtitle:"VIOLA",accent:"#f5b0a6"},
  {id:"commercial-frontage/node/4640070389",host:"344111201",name:"Sophie caffe and snacks",
    x:765.669,z:917.278,yaw:-.43,width:4.8,
    bg:"#392a26",fg:"#f7eee1",edge:"#544039",canvas:"#553831",label:"SOPHIE CAFFE",style:"light"},
  {id:"node/7692153976",host:"788695898",name:"KFC",
    x:886.991945,z:1010.223488,yaw:-2.430035,width:5,
    bg:"#923b3e",fg:"#fff6ef",edge:"#4b2f33",style:"italic",
    panels:["#873132","#67363a","#913336","#583134","#9b3f39"]},
  {id:"node/7799347942",host:"788695898",name:"Europa Caffe",
    x:934.471767,z:1029.695137,yaw:3.006168,width:5,
    bg:"#212328",fg:"#faf6ec",edge:"#2d3034",caps:true,subtitle:"SINCE 1920"},
];
