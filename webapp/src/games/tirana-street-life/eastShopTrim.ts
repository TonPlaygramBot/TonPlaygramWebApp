import type {StreetPart} from './streetModels.mjs';
import type {ShopFace} from './ReviewedShopFinish';
import type {ShopPaint} from './observedShops';

type Site={id:string;buildingId:string;name:string|null;width:number;x:number;z:number;yaw:number};
type Model={type:string;signs:ShopFace[];parts:StreetPart[];trim?:StreetPart[]};

// These mapped windows have no confirmed branch artwork. Keep the tenant,
// category palette and opening. Fit the existing kit to its shallow reveal.
const windows = [
  ['6824109985','682723386','Servis Kompjuteri',1194.122,245.895,1.338,4.8],
  ['9124938929','548716847','Kleo',909.044,443.544,-.698,4.8],
  ['6977725829','548345171','Zana Rruplli',1111.23,477.339,-1.354,4.8],
  ['7890561600','550120584','Rock Tirana Climbing Gym',914.218,518.881,-1.09,4.8],
  ['4630841500','542599465','Furra e Durresit',1300.522,683.789,-1.743,4.24],
  ['4630841692','542599465','Vodafone',1293.342,680.58,-.1,4.777],
  ['6808361634','548699300','Kancelari Denis',1267.067,421.642,-2.751,4.8],
] as const;
const byId=new Map(windows.map(row=>['commercial-frontage/node/'+row[0],row]));

export function fitEastShop(site:Site,model:Model,paint?:ShopPaint){
  const face=model.signs[0];
  if(!face||face.arcade||face.text!==site.name||face.yaw!==0)return;
  if(model.type==='arterial-storefront'){
    if(!paint)return;
    // Refinish the existing rails. Never cover the glass or change its size.
    const chemist=paint.id==='arterial/node/9128749877';
    if(!chemist&&paint.id!=='arterial/node/11678989435'&&paint.id!=='arterial/node/12104265632')return;
    for(const part of model.parts){
      if(part.shape!=='box'||part.shopGlass)continue;
      const [x,y]=part.p;
      if(y===.51&&chemist){
        part.color=0x285848;part.s[1]=.33;part.p[1]=.55;
      }else if(chemist&&y===.29&&x!==0){
        // The corridor profile adds lower casing below the display panels.
        // Keep the photographed continuous green base, rather than a beige
        // break between it and the glass. Do not recolor the door.
        part.color=0x285848;
      }else if(y===1.30||y===2.366||y===1.34||
        (chemist&&((y===.16&&x===0)||(x!==0&&y>=1.98&&y<=2.29&&part.s[1]===.05)))){
        part.color=0x404d50;
      }
    }
    return;
  }
  const naty=paint?.id==='commercial-frontage/node/6808361633';
  if(!naty){
    const row=byId.get(site.id);
    if(!row||row[1]!==site.buildingId||row[2]!==site.name||row[3]!==site.x||
      row[4]!==site.z||row[5]!==site.yaw||row[6]!==site.width||paint)return;
  }
  const pane=model.parts.find(part=>part.shape==='glass');
  if(!pane||model.type!=='storefront'||pane.p[0]>=0)return;
  const [x,,z]=pane.p,w=pane.s[0]-.12;
  const trim=model.trim??=[];
  const frame=(color:number,dx:number,y:number,width:number,h:number,dz:number)=>{
    trim.push({shape:'box',color,p:[x+dx,y,z+pane.s[2]/2+dz],s:[width,h,.006]});
  };
  // The district mesh uses a .62 depth scale. Work from its actual glazing
  // and keep every seam off both the room surface and the generic crossbar.
  const edge=naty?0xc9c5be:0x626965;
  frame(edge,0,2.195,w,.054,.021);
  frame(0x363e40,0,2.152,w,.023,.021);
  for(const side of [-1,1])frame(edge,side*w*.31,2.38,.032,.317,.019);
  if(naty){
    // Folded blue vertical blinds, an aluminium sill and a short lintel.
    // The sign is centred over the aperture, the existing entrance stays put.
    const board=model.parts.find(p=>p.p[1]===face.p[1]&&p.s[1]===.48);
    if(board){board.s[0]=3.05;face.s[0]=2.98;}
    for(let i=0;i<12;i++)frame(i%2?0x677d9a:0x728cad,w*((i+.5)/12-.5),1.33,w/12-.004,1.56,.012);
    frame(0xdfd8cd,0,.51,w,.069,.022);
  }else{
    // Match the exposed casing to the original sign, avoiding the grey
    // strip left around lighter bakery faces. Leave all copied text intact.
    const board=model.parts.find(p=>p.p[1]===face.p[1]&&p.s[1]===.48);
    if(board)board.color=parseInt(face.bg.slice(1),16);
    if(!face.caption){face.plain=true;face.fitted=true;}
    frame(0x827e76,0,.302,w,.076,.019);
    frame(0x464745,0,.253,w,.019,.019);
  }
}
