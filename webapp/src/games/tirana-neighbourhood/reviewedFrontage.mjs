import {streetElevation} from './streetElevation.mjs';
import {regionalWindowBayDimensions} from './wallWindows.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {REVIEWED_BUILDING_HEIGHTS} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const DIBRES_ROYAL_WAY='1243582165';
const DIBRES_ROYAL_ARCHIVE=REVIEWED_BUILDING_HEIGHTS[DIBRES_ROYAL_WAY];
const LIVIDA_WAY='725969177';
const LIVIDA_ARCHIVE=REVIEWED_BUILDING_HEIGHTS[LIVIDA_WAY];

// The exact archived footprint and use are checked
// by reviewedBuildingHeight before any of these visual parts can be drawn.
// See docs/tirana-reviewed-building-heights.md for photographic references.
export function reviewedFrontage(building, edge, rows, reviewedPaintResponse=false) {
 const parts=[];
 if(building.reviewedWall==null||rows.length!==building.visualLevels)return parts;
 const start=building.p.indexOf(edge.a);
 const face=building.reviewedElevation;
 if(face!=null){
  const selected=Array.isArray(face)?face.includes(start):start===face;
  return selected?streetElevation(building,edge.length,rows,start):parts;
 }
 const glass=0x4e6571, frame=0xeee5d8, metal=0x343337;
 const add=(u,y,z,w,h,d,color)=>parts.push({u,y,z,w,h,d,color});
 const length=edge.length;
 const band=(y,z,h,d,color)=>add(length/2,y,z,length-.06,h,d,color);
 const clinic=building.id==='400651071'&&(start===0||start===1);
 const bank=building.id==='1010185352'&&(start===1||start===2);
 const sport=building.id==='1196135047'&&(start===4||start===5);
 const ochre=building.id==='1196135182'&&start===2;
 const optik=building.id==='471736071'&&(start===2||start===3);
 const royal=building.id===DIBRES_ROYAL_WAY&&(start===2||start===1);
 // Only the photographed projecting corner bay receives clay detail.
 const royalBrickFinish=reviewedPaintResponse&&royal&&building.h===DIBRES_ROYAL_ARCHIVE.levels*32/10&&
  building.visualHeightSource===DIBRES_ROYAL_ARCHIVE.photo&&building.p.length===DIBRES_ROYAL_ARCHIVE.vertices&&
  building.p.every(([x,z],i)=>Math.round(x*100)===DIBRES_ROYAL_ARCHIVE.cm[i*2]&&Math.round(z*100)===DIBRES_ROYAL_ARCHIVE.cm[i*2+1])&&
  !['building:material','building:colour','building:color','facade:material','facade:colour','facade:color']
   .some(key=>building.tags?.[key]!=null);
 const livida=building.id===LIVIDA_WAY&&start===3;
 // The retained photo-derived height proves the archived identity and ordered ring.
 // Prefer any new recorded exterior finish rather than projecting over it.
 const lividaFinish=reviewedPaintResponse&&livida&&building.h===16&&
  building.visualHeightSource===LIVIDA_ARCHIVE.photo&&building.p.length===LIVIDA_ARCHIVE.vertices&&
  building.p.every(([x,z],i)=>Math.round(x*100)===LIVIDA_ARCHIVE.cm[i*2]&&Math.round(z*100)===LIVIDA_ARCHIVE.cm[i*2+1])&&
  !['building:material','building:colour','building:color','facade:material','facade:colour','facade:color']
   .some(key=>building.tags?.[key]!=null);
 const one=building.id==='725983913'&&(start===8||start===0);
 const bora=building.id==='726180756'&&start===2;
 const rossmann=building.id==='1188700754'&&(start===0||start===1);
 const alna=building.id==='725980211'&&(start===2||start===4||start===5);
 const emili=building.id==='443666780'&&(start===4||start===5);
 const east=rossmann||alna||emili;
 const mulliri=building.id==='462428113'&&(start===7||start===0);
 const sophie=building.id==='462428112'&&start===5;
 const deliu=building.id==='443666789'&&(start===0||start===3);
 // The Zonja Çurre end has a single offset stack. The ground windows
 // and the five rows on the return use the regular building geometry.
 if(building.id==='1210708942'&&start===5){
  const low=3.32,top=building.h-.08;
  band((top+low)/2,.1,top-low,.13,building.reviewedWall);
  band(top-.02,.23,.1,.5,0x726057);
  const w=length*.45,u=w/2+.16;
  for(let i=1;i<rows.length;i++){
   const y=rows[i].y;
   const depth=i===1?.26:i===4?.34:.62;
   add(u,y-.06,depth-.06,w,2.88,.16,i===1?0xc0a68b:0xbca58d);
   add(u,y,depth+.04,w-.32,1.87,.08,i===1?metal:frame);
   add(u,y,depth+.11,w-.54,1.68,.07,i===1?0x443935:glass);
   for(let j=-2;j<=2;j++)add(u+j*(w-.54)/6,y,depth+.16,.07,1.73,.04,i===1?metal:frame);
   if(i===4){
    add(u,y-.99,.8,w,.95,.16,0xe3d5c6);
    add(u,y-.48,.81,w,.08,.18,0x79675a);
   }
   if(i===2||i===5||i===4){
    const shade=i===4?.38:1.38;
    add(u,y+1-shade/2,.85,w-.44,shade,.12,i===4?0xc48b58:0xe0c8a7);
   }
  }
  return parts;
 }
 // The north face behind the Petro Nini bakery is one continuous gable
 // split at the corner of the lower retail footprint. The west section
 // carries the enclosed bays. Cover the generic glass on both blind sides.
 if(building.id==='651919188'&&(start===5||start===6)){
  const top=building.h-.06,low=3.34;
  band((top+low)/2,.09,top-low,.12,building.reviewedWall);
  for(let i=1;i<rows.length;i++){
   const y=rows[i].y;
   if(i>1)band(y-1.49,.18,.13,.08,0xd0bda4);
   if(start===6)continue;
   const w=length*.63,u=length-w/2-.12;
   add(u,y-.05,.28,w,2.88,.32,i===4?0x915c4b:0xb19b81);
   add(u,y,.48,w-.34,1.92,.12,i===1?frame:metal);
   add(u,y,.56,w-.5,1.72,.06,i===4?0x353338:glass);
   for(const side of [-1,0,1])add(u+side*(w-.5)/4,y,.61,.065,1.76,.05,i===1?frame:metal);
   add(u,y-1.42,.5,w+.1,.13,.66,0x938372);
   if(i===2||i===3){
    const h=i===2?1.32:1.66;
    add(u,y+.98-h/2,.73,w-.24,h,.09,i===2?0xb0a997:0xc2b194);
    add(u,y+1-h,.78,w-.19,.1,.12,0x786e61);
   }
  }
  return parts;
 }
 // The blind return between the cafes has no upper windows. Keep
 // the masonry visible without inventing an advertising panel.
 if(building.id==='462428112'&&start===6){
  const top=building.h-.23;
  band((top+3.3)/2,.065,top-3.3,.16,building.reviewedWall);
  return parts;
 }
 // Only the stepped upper volume carries the three tall windows.
 if(building.id==='1264125166'&&start===0&&(building.minHeight||rows.length===2)){
  const y=rows[rows.length-1].y;
  const span=length/3;
  band(building.h-.14,.17,.2,.42,frame);
  band(y-1.32,.17,.17,.45,frame);
  for(let i=0;i<3;i++){
   const u=span*(i+.5),width=span*(i===0?.63:.83);
   add(u,y-.08,.12,width,2.43,.18,frame);
   add(u,y-.08,.23,width-.29,2.18,.07,metal);
   add(u,y-.08,.28,width-.46,2.04,.045,0x384754);
   for(const k of [-1,1]){
    add(u+k*(width-.46)/6,y-.08,.32,.08,2.1,.07,metal);
    add(u,y-.08+k*.34,.32,width-.39,.083,.07,metal);
   }
  }
  return parts;
 }
 if(clinic||bank||sport||ochre||optik||royal||livida||one||bora||east||mulliri||sophie||deliu){
  // Match the window centres of the shared near and far building meshes.
  const {columns}=regionalWindowBayDimensions(length,cityFacadeCharacter(building));
  if(!columns)return parts;
  const pitch=length/columns;
  const balcony=(u,y,w,color,frontSurface)=>{
   const bottom=y-1.47;
   add(u,bottom,.41,w,.14,.87,frame);
   add(u,bottom+.54,.8,w,.98,.13,color);
   if(frontSurface)parts[parts.length-1].surface=frontSurface;
   add(u,bottom+1.07,.81,w,.07,.15,metal);
   for(const sign of [-1,1])add(u+sign*(w-.1)*.5,bottom+.54,.39,.1,.98,.77,color);
  };
  const cooler=(u,y)=>{
   add(u,y,.28,.85,.52,.42,frame);
   for(let k=-1;k<=1;k++)add(u,y+k*.115,.5,.55,.045,.035,0x76777a);
  };
  // Dibrës rows on opposite sides of Ibrahim Buzhiqi and the blocks on
  // Bardhyl, Arkitekt Kasemi and Ali Demi. Leave every shop bay free.
  if(optik||royal||livida||one||bora||east||mulliri||sophie||deliu){
   const dark=0x4d5150, eaves=optik||royal?0x714338:emili?0xdac2aa:dark;
   band(building.h-.13,.26,.22,.62,eaves);
   const top=building.h-.28;
   const upright=(u,w,d,color)=>add(u,(top+3.34)/2,d,w,top-3.34,.11,color);
   const enclosed=(u,y,w,color,clay=false)=>{
    add(u,y-.02,.29,w,2.91,.57,color);
    if(clay)parts[parts.length-1].surface=1;
    add(u,y,.61,w-.27,1.85,.1,frame);
    add(u,y,.68,w-.48,1.64,.08,glass);
    for(const dx of [-1,1])add(u+dx*(w-.42)/6,y,.74,.07,1.67,.06,frame);
    add(u,y-1,.38,w+.06,.1,.8,eaves);
   };
   if(mulliri||sophie){
    // The short shared edge between the two shops has no balconies.
    // Edges 5 and 7 both run from the south end towards the north.
    for(let i=1;i<rows.length;i++){
     const y=rows[i].y;
     if(mulliri){
      const u=1.5*pitch;
      if(i===3||(start===0&&i===2))balcony(u,y,pitch*.89,0xd5cabe);
      else enclosed(u,y,pitch*.89,i===1?0x975f50:0xb7b3ad);
      if(i===1||i===4)cooler(pitch,y-.39);
     }else{
      // Patched enclosures at the ends and canvas shades on the long face.
      for(const col of [0,2,4,6,8,9]){
       const u=(col+.5)*pitch;
       if(col===0||col===9&&i===4||i===2&&col===6){
        enclosed(u,y,pitch*.93,col===9?0xc28881:0xbab2a4);
       }else{
        balcony(u,y,pitch*.91,0xb4a491);
        add(u,y+.86,.39,pitch*.92,.13,.86,0xb4a68c);
        add(u,y+.68,.78,pitch*.92,.27,.07,0x94866f);
        for(const side of [-1,1])add(u+side*pitch*.42,y+.18,.78,.045,1.22,.045,metal);
       }
      }
     }
    }
    return parts;
   }
   if(deliu){
    // Blue cladding on the approach. The turn of the street exposes
    // the glazed shop level, bright vertical strips and recessed bays.
    const stripes=[0xc6644a,0xf2ca49,0x4c4d51];
    if(start===0){
     const y=rows[4].y;
     band(y,.105,2.91,.1,0x8fb2ce);
     for(let j=0;j<columns;j++){
      const u=(j+.5)*pitch;
      if(j>=columns-2){
       for(let i=2;i<=5;i++)balcony(u,rows[i].y,pitch*.84,0xccc2ae);
      }else{
       add(u,y,.18,1.78,1.81,.07,frame);
       add(u,y,.24,1.6,1.62,.07,glass);
       add(u,y,.29,.074,1.65,.05,frame);
      }
     }
    }else{
     for(let j=0;j<columns;j++){
      const u=(j+.5)*pitch;
      if(j<2||j===columns-2){
       for(let i=2;i<=5;i++)balcony(u,rows[i].y,pitch*.93,0xc9bfae);
      }
      add(u,rows[1].y-.08,.14,pitch-.04,2.89,.16,metal);
      add(u,rows[1].y-.08,.24,pitch-.2,2.64,.07,glass);
      add(u,rows[1].y-.08,.3,.08,2.69,.07,metal);
     }
     for(let j=0;j<24;j++){
      const w=(length-.1)/24,u=.05+(j+.5)*w;
      add(u,building.h-.38,.32,w,.74,.65,stripes[j%3]);
      if(j>=20||j===12||j===13){
       add(u,rows[2].y-1.54,.18,w,6.02,.4,stripes[j%3]);
      }
     }
    }
    return parts;
   }
   if(bora){
    // Adapting the actual Ali Demi panel grid visible above Farmaci Bora.
    // Thin painted joints stay on the wall; the existing bays retain depth.
    for(let i=1;i<rows.length-1;i++)band((rows[i].y+rows[i+1].y)*.5,.018,.035,.012,0x776b5d);
    for(let j=1;j<columns;j+=2){
     const low=rows[1].y-1.43, high=building.h-.25;
     add(j*pitch,(low+high)*.5,.017,.035,high-low,.013,0x867769);
    }
   }
   if(east){
    // Follow the existing corner reversals. These three sets of trims only
    // occupy the photographed upper elevations, never the shop tier.
    if(rossmann&&start===1)upright(length-.37,.7,.15,0x584f50);
    if(alna&&start===2)upright(length-.15,.25,.14,0xb1b5b2);
    for(let i=1;i<rows.length;i++){
     const y=rows[i].y;
     for(let col=0;col<columns;col++){
      const u=(col+.5)*pitch;
      if(rossmann){
       if(start===0&&(col===columns-1||col===2)&&i>1){
        balcony(u,y,pitch*.8,0xdad6d1);
        if(i===3||i===5)add(u,y+.79,.42,pitch*.78,.16,.9,frame);
       }else if(start===1){
        // Dark blind next to the window, kept out of the glass itself.
        add(u+1.23,y,.15,.58,1.56,.09,0x665d5a);
       }
      }else if(alna){
       if(start===2||start===5&&col===0){
        const w=Math.min(pitch*.92,4.85);
        const glazed=i===2||(start===2?i===5||i===7:i===6);
        if(glazed)enclosed(u,y,w,0xbfc3bc);
        else balcony(u,y,w,0xbebeb2);
       }else if(i===2||i===5||i===6)cooler(u-.86,y-1.03);
      }else{
       // Joined cream terraces wrap the corner over Emili. Vary the
       // enclosed bays and canvas ledges along the long return.
       const corner=start===4?col===columns-1:col===0;
       if(!corner&&(start===4?col!==1:col%3!==2))continue;
       const w=pitch*(corner ? .98 : .86);
       if(i===4&&(corner||col%2===0))enclosed(u,y,w,0xd5c2ad);
       else{
        balcony(u,y,w,0xe3cfb9);
        add(u,y-.63,.89,w,.07,.055,0x854946);
        if(i===6||i===3&&corner)add(u,y+.8,.47,w,.13,.88,0xd1b596);
       }
      }
     }
    }
    return parts;
   }
   if(livida){
    for(let col=0;col<=columns;col++)upright(.12+(length-.24)*col/columns,.21,.13,dark);
   }
   for(let i=1;i<rows.length;i++){
    const y=rows[i].y;
    if(livida)band(y-1.4,.11,.21,.25,dark);
    for(let col=0;col<columns;col++){
     const u=(col+.5)*pitch,w=pitch*.87;
     if(livida){
      if(col%3!==2){
       balcony(u,y,w,lividaFinish?0xbdbcb4:0xe0d9cf,lividaFinish?5:undefined);
       add(u,y-.89,.89,w*.72,.13,.04,lividaFinish?0xbdbcb4:0x878884);
       if(lividaFinish)parts[parts.length-1].surface=6;
      }else if(i%2===0)cooler(u+pitch*.3,y-.97);
     }else if(one){
      if(col%3===0){
       if((col+i)%3===1)balcony(u,y,w,0xbf956c);
       else enclosed(u,y,w,0xb6967b);
      }else if(col%3===2){
       add(u,y+.57,.14,1.58,.59,.09,frame);
       if(i===1||i===3)cooler(u-.88,y-1);
      }
     }else if(bora){
      if(col%3===1)enclosed(u,y,w,0xa79988);
      else {
       // Closest photographed west-end bays show white roller shutters
       // extending across their opening, not the same cap on every row.
       const closed=(col===columns-1&&(i===1||i===3))||(col===columns-2&&i===2);
       if(closed){
        add(u,y+.055,.097,1.59,1.58,.066,0xc7c0b3);
        add(u,y+.055,.134,1.43,1.43,.025,0xded9cf);
        for(let rib=0;rib<7;rib++)add(u,y-.525+rib*.192,.152,1.39,.028,.012,0xa5a196);
        add(u,y-.69,.155,1.5,.06,.052,0x7c7b72);
       }else if((col+i)%3)add(u,y+.56,.13,1.53,.5,.08,frame);
       if(col%3===0&&i%2===0)cooler(u+.9,y-.92);
      }
     }else {
      const corner=royal?(start===2?0:columns-1):(start===2?columns-1:0);
      if(col===corner||start===2&&col%4===1){
       const brick=royal?0xc68466:0xd49876;
       enclosed(u,y,w,brick,royalBrickFinish&&col===corner);
       for(let j=0;j<3;j++)add(u,y-1.17+j*.13,.59,w-.05,.026,.03,0xaa7257);
      }else if(start===2&&col%4===2){
       balcony(u,y,w,optik?0xc79178:0xa1846f);
       if(i===1)cooler(u,y-.87);
      }
     }
    }
   }
   return parts;
  }
  band(building.h-.13,.12,.21,.31,frame);
  if(bank){
   // Two different street fronts share the pink corner. The upper fascia
   // stops above the existing storefront sign.
   const lemon=0xf4dc8e;
   const bay=pitch*.91;
   const u=(start===2?columns-1.5:1.5)*pitch;
   add(u,(building.h+3.4)/2,.07,bay,building.h-3.4,.09,lemon);
   band(3.39,.18,.25,.4,lemon);
   for(let i=1;i<rows.length;i++){
    const y=rows[i].y;
    if(i<rows.length-1)balcony(u,y,bay,lemon);
    if(i<3||i===rows.length-1){
     add(u,y+.52,.72,bay-.1,1.85,.06,glass);
     for(let j=-2;j<=2;j++)add(u+j*(bay-.15)/4,y+.52,.77,.06,1.85,.05,frame);
    }
   }
  }else if(clinic){
   const tint=0xa38d99;
   for(const row of rows.slice(1)){
    band(row.y-1.48,.06,.09,.18,tint);
    for(const col of [1,columns-2])balcony((col+.5)*pitch,row.y,pitch*.83,tint);
    cooler(pitch*2,row.y-.85);
   }
   add(length-.23,(building.h+3.3)/2,.18,.11,building.h-3.3,.11,metal);
  }else if(sport){
   for(const row of rows.slice(1))band(row.y-1.37,.08,.34,.2,0xe8b1c6);
   const u=start===5?length-pitch*.55:pitch*.55;
   for(const row of rows.slice(1))balcony(u,row.y,pitch*.85,0xe8b1c6);
   if(start===5){
    const y=rows[2].y;
    add(u,y+.88,.41,pitch*.85,.12,.84,0x21877c);
    add(u,y+.44,.84,pitch*.85,.86,.07,0x3e9681);
   }
  }else{
   // Only the western section of the ochre frontage has visible panels.
   for(let j=0;j<Math.min(columns,4);j++){
    const u=pitch*(j+.5),y=rows[1].y;
    add(u,y,.16,pitch-.38,1.82,.1,frame);
    add(u,y,.24,pitch-.52,1.7,.08,j===1?0x669dc1:0x467fa6);
    add(u,y,.3,.08,1.7,.08,frame);
    if(j%2===0)cooler(u,y-1.18);
   }
  }
  return parts;
 }
 if(building.id==='1170406862'&&(start===0||start===1||start===2)){
  // Dark mullions divide the blue glazed bands over Diamond Dental.
  const bays=Math.round(length/2.9);
  const span=length/bays;
  for(const [i,row] of rows.entries()){
   if(!i)continue;
   band(row.y,.12,2.99,.08,i===4?glass:0x508aa3);
   band(row.y-1.52,.18,.22,.23,metal);
   for(let j=0;j<=bays;j++)add(.07+j*(length-.14)/bays,row.y,.2,.11,3.1,.09,metal);
   if(i<4){
    // Frosted panels alternate with the upper glazing.
    for(let j=0;j<bays;j++)add((j+.5)*span,row.y-.07,.19,span-.2,1.86,.04,
     [0x79b3c2,0x9dcdd2,0x6ba5bd][(i+j)%3]);
   }
  }
  band(building.h-.09,.21,.23,.42,metal);
  return parts;
 }

 let bays,balustrade;
 if(building.id==='1170406861'&&start===1){
  // Shops and academy share the first two levels on this side.
  bays=[.12,.32,.51,.72,.87];
  balustrade=0xd18ea6;
 }else if(building.id==='1170406860'&&start===3){
  bays=[.18,.81];
  balustrade=0x709e88;
 }else if(building.id==='1170406859'&&start===5){
  bays=[.26,.77];
  balustrade=0xc98ba2;
 }else return parts;

 const width=Math.min(length*.4,4.2);
 const first=building.id==='1170406861'?2:1;
 band(building.h-.1,.11,.15,.24,frame);
 for(let i=first;i<rows.length;i++){
  const floor=rows[i].y-1.52;
  for(const [j,f] of bays.entries()){
   const u=f*length;
   const closed=i===rows.length-1||((i+j)%3===0);
   add(u,floor,.43,width,.14,.88,frame);
   add(u,floor+.5,.86,width,.91,.10,balustrade);
   for(const direction of [-1,1])add(u+direction*(width/2-.06),floor+.5,.44,.12,.88,.84,balustrade);
   add(u,floor+.99,.87,width,.06,.12,closed?frame:metal);
   if(closed){
    add(u,floor+1.98,.82,width-.1,1.94,.07,glass);
    for(let k=0;k<5;k++)add(u+(k-2)*(width-.12)/4,floor+1.98,.88,.055,1.98,.075,frame);
    add(u,floor+2.58,.88,width,.061,.08,frame);
    add(u,floor+2.98,.46,width,.13,.93,frame);
   }
  }
 }
 return parts;
}
