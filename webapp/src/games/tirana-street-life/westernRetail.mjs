// Existing OSM bays and names stay fixed. The different joinery and finishes
// interpret the streets rather than asserting exact tenant colours or doorways.
import {windowPlan} from './shopWindows.mjs';

const boutique=[
  [0x30292a,0xb49162,0xeadbc6],[0x60463d,0xc5a26b,0xcab4a0],
  [0x384c48,0xbfa878,0xdbcbb7],[0x713733,0xc9996b,0xddcbb8]
];
const avenue=[
  [0x253f4b,0xb7bdbb,0xd4cfc1],[0x68392f,0xb1a69c,0xd6c1a8],
  [0x38454b,0x9faeae,0xbfb6a9],[0x324d56,0xb8c6c7,0xdecfc2]
];
function finish(kind,small,seed){
  switch(kind){
    case 'pharmacy':case 'chemist':return [0x1d6656,0xdce9dd,0xdae2dc];
    case 'car_parts':case 'car':return [0x29353f,0xcc5639,0x96a4ad];
    case 'mobile_phone':case 'electronics':return [0x203d5a,0x75b7c4,0xc1ccce];
    case 'florist':return [0x355541,0xc79987,0xd6cfb9];
    default:return (small?boutique:avenue)[seed%4];
  }
}

// One existing glass atlas. The room behind the display is separate from
// the merchandise nearer the viewer. Use only the shop's actual mapped use.
const displays=new Map([
  ['clothes',[9,4]],['shoes',[9,9]],['car_parts',[11,5]],['car',[11,5]],
  ['furniture',[1,6]],['bed',[1,6]],['interior_decoration',[1,6]],
  ['art',[11,7]],['florist',[1,8]],['retail',[7,0]]
]);

export function westernRetail(site,seed){
  const small=site.street==='Rruga Myslym Shyri';
  if(!small&&site.street!=='Rruga e Kavajës')return;
  const [fascia,metal,cladding]=finish(site.kind,small,seed);
  const frame=small?0x302d2b:0x303b40;
  const plinth=small?0x786457:0x687074;
  const glass=small?0x5b534e:0x4b616b;
  const parts=[],trim=[],signs=[],w=site.width;
  const box=(color,x,y,z,width,height,depth)=>({shape:'box',color,p:[x,y,z],s:[width,height,depth]});
  const main=(...args)=>parts.push(box(...args));
  const detail=(...args)=>trim.push(box(...args));
  const pane=(x,width,bottom,top,z)=>parts.push({...box(glass,x,(top+bottom)/2,z,width,top-bottom,.026),shopGlass:true});

  // Myslym has a continuous display and a narrow off-centre entry. Kavaja
  // keeps a broad paired door between two evenly sized showroom windows.
  const jamb=small?.112:.09,inner=w/2-jamb;
  const door=small?Math.min(1.06,w*.31):Math.min(1.34,w*.255);
  const entry=small?inner-door/2-.12:0;
  const sill=small?.27:.21,lintel=small?2.37:2.28;
  const spans=small
    ? [[-inner,-door/2],[-door/2,entry-door/2]]
    : [[-inner,-door/2],[door/2,inner]];
  main(0x343b3d,0,1.445,.022,w,2.86,.041);
  main(plinth,0,sill/2,.067,w-.06,sill,.042);
  for(const [a,b] of spans){
    const x=(a+b)/2,span=b-a;
    pane(x,span-.035,sill,lintel,.073);
    main(metal,x,sill,.11,span,.049,.044);
    if(!small)main(frame,x,1.99,.106,span,.045,.028);
  }
  pane(entry,door-.033,.045,lintel,.057);
  for(const side of [-1,1]){
    main(cladding,side*(w/2-jamb/2),1.405,.078,jamb,2.77,.119);
    main(frame,entry+side*door/2,lintel/2,.096,.048,lintel,.054);
    detail(metal,side*(inner+.014),1.24,.14,.017,2.4,.012);
    // Glazing beads sit in front of each display, clear of the room plane.
    detail(frame,side*(inner-.011),1.27,.105,.026,2.23,.024);
  }
  main(metal,entry,.079,.096,door,.082,.026);
  if(small)main(frame,-door/2,1.29,.104,.038,2.17,.034);
  else main(frame,0,1.17,.093,.038,2.23,.035);
  for(const offset of small?[-door*.36]:[-.082,.082]){
    main(metal,entry+offset,1.13,.134,.028,.47,.026);
    for(const y of [.93,1.33])detail(frame,entry+offset,y,.102,.036,.032,.06);
  }
  main(frame,0,lintel,.091,w-.08,.078,.073);
  const height=small?.442:.516,centre=2.635;
  main(fascia,0,centre,.07,w-.07,height,.09);
  main(metal,0,centre+height/2,.116,w-.038,.026,.059);
  main(frame,0,centre-height/2,.115,w-.026,.058,.064);
  parts.push({...box(small?0xffdda1:0xffefcd,0,centre-height/2-.028,.138,w-.19,.021,.017),awningGlow:true});
  if(small){
    main(cladding,0,2.89,.079,w,.055,.105);
    for(const side of [-1,1])main(metal,side*(w/2-.187),centre,.12,.032,height-.095,.016);
  }else{
    detail(cladding,0,2.32,.082,w-.18,.061,.068);
    for(const side of [-1,1])main(cladding,side*(w/2-.051),.155,.098,.099,.24,.096);
  }
  // Split stone courses and warm inlays only at walking distance. Trim uses
  // spare capacity after the complete primary shop and sign have been drawn.
  for(const side of [-1,1]){
    for(const y of [.49,1.09,1.69,2.29])
      detail(plinth,side*(w/2-jamb/2),y,.14,jamb-.004,.012,.007);
  }
  if(site.name)signs.push({text:site.name,p:[0,centre,.122],s:[w-(small?.57:.33),height-.107,1],
    bg:'#'+fascia.toString(16).padStart(6,'0'),fg:small?'#f5e4c8':'#f3f6f6',yaw:0,plain:true,frontage:true});
  const exhibit=displays.get(site.kind);
  const display=windowPlan(site,parts,exhibit&&{tile:exhibit[0],fitting:exhibit[1],flip:!!(seed&32)});
  return {id:site.id,x:site.x,z:site.z,yaw:site.yaw,type:'arterial-storefront',parts,signs,trim,display};
}
