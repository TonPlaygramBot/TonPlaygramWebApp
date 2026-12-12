import {hash} from '../tirana-city-completion/placementCore.mjs';
import {facadeEdges,type FacadeEdge} from '../tirana-city-source/sourceCore.mjs';
import {OBSERVED_HEIGHTS} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight} from '../tirana-neighbourhood/wallWindows.mjs';

// © OpenStreetMap contributors, ODbL 1.0. Street-facing edges selected on
// the retained footprints. Each entry pins the way, level tag and face
// centres. A zero level tag denotes the already height-corrected Vjosa host.
const anchors:[string,number,number[][]][]=[
 // Petro Nini Luarasi
 ["551323414",6,[[690.795,252.065]]],
 ["405351523",12,[[710,226.73]]],
 ["577564285",9,[[744.095,240.045],[760.58,243.595]]],
 ["577564284",2,[[773.645,240.62],[781.17,245.915]]],
 ["577565738",4,[[827.525,235.99]]],
 ["577565737",5,[[843.24,236.115]]],
 ["651919189",0,[[897.745,225.195],[908.695,223.905],[919.645,221.07],[937.11,215.525]]],
 ["736721579",9,[[1270.275,186.195],[1284.685,196.74],[1295.45,184.705]]],
 ["736721580",9,[[1311.395,181.685],[1329.86,188.93],[1349.29,186.71]]],
 // Todi Shkurti
 ["620367062",2,[[1156.74,307.62]]],
 ["620367063",9,[[1164.805,288.44],[1149.325,291.985]]],
 ["577569386",2,[[1224.225,339.32]]],
 ["620567499",5,[[1295.6,302.365],[1294.965,311.075]]],
 ["577569394",5,[[1269.61,364.42]]],
 ["548699301",3,[[1282.625,415.385]]],
 ["577569390",5,[[1304.53,329.32]]],
 ["548345165",9,[[1336.215,366.53]]],
 ["548698885",2,[[1405.205,388.64]]],
 ["548338282",2,[[1425.805,416.13]]],
 ["548608757",3,[[1625.68,405.23]]],
 ["548010356",2,[[1648.85,434.195]]],
 ["548010397",3,[[1660.81,416.65]]],
 ["548010389",2,[[1666.765,439.68]]],
 ["548608755",2,[[1677.445,416.25]]],
 ["548006881",3,[[1728.215,429.68]]],
 ["548006888",2,[[1743.775,432.37]]],
 ["548451318",3,[[1759.88,415.205]]],
 ["548006889",2,[[1760.115,431.16]]],
 ["548006885",2,[[1778.415,430.02]]],
 ["548006884",2,[[1793.82,429.365]]],
 ["548451322",3,[[1807.775,412.05]]],
 ["547973691",2,[[1809.84,427.645]]],
 ["547973689",2,[[1828.99,428.32]]],
 ["548404114",4,[[1833.75,411.145]]],
 ["548007852",2,[[1846.925,434.12]]],
 ["548450364",3,[[1866.16,367.835]]],
 ["548450373",3,[[1864.09,347.67]]],
 ["548007855",2,[[1866.34,429.22]]],
 ["548450365",3,[[1877.075,391.385],[1868.1,399.37]]],
 ["548007859",2,[[1888.435,421.28],[1895.515,421.71]]],
 ["548404101",3,[[1894.355,380.83]]],
 ["548404103",2,[[1915.135,387.67]]],
 ["547973694",3,[[1984.59,430.92]]],
 ["548450384",3,[[2009.58,415.34]]],
 ["548005280",3,[[2027.355,432.485]]],
 ["548450380",3,[[2042.635,414.2]]],
 ["548404108",3,[[2062.14,394.83]]],
];
type Building={id:string;h:number;p:number[][];tags?:Record<string,string>;minHeight?:number};
export type Front=ReturnType<typeof eastFronts>[number];
export type Blocked=(x:number,z:number,pad:number)=>boolean;
export const VJOSA_HOST='651919189';

export function eastFronts(buildings:readonly Building[],blocked?:Blocked|null){
 const wanted=new Set(anchors.map(a=>a[0]));
 const hosts=new Map<string,Building>();
 for(const b of buildings)if(wanted.has(b.id))hosts.set(b.id,b);
 return anchors.flatMap(([id,levels,points])=>{
  const b=hosts.get(id);
  if(!b?.p?.length||b.minHeight||b.tags?.construction||b.tags?.amenity||
    !['yes','apartments'].includes(b.tags?.building??'')||
    Number(b.tags?.['building:levels']??0)!==levels)return [];
  const special=id===VJOSA_HOST;
  const high=special?OBSERVED_HEIGHTS[VJOSA_HOST].height:b.h;
  if(special?b.h!==3.2:Math.abs(high-levels*3.2)>.01)return [];
  const source={...b,h:high},base=buildingGround(source);
  const character=cityFacadeCharacter(source);
  // Match both the distant painted bays and the close glass. Never place
  // generic trims over raised shop entrances or first-floor signs.
  const rows=windowRows(source).filter(row=>row.y>4.45&&row.y+1.32<high)
    .map(row=>({y:row.y+base,height:regionalWindowHeight(row.height,character)}));
  if(!rows.length)return [];
  const edges=facadeEdges(source.p);
  return points.flatMap(([x,z])=>{
   const edge=edges.find(e=>Math.hypot(e.x-x,e.z-z)<.001);
   if(!edge||edge.length<5)return [];
   // Check the complete strip, including corners. A large circular test
   // around its midpoint also rejected clear houses along the racing line.
   const samples=Math.ceil(edge.length);
   for(let i=0;blocked&&i<=samples;i++){
    const u=i*edge.length/samples;
    if(blocked(edge.a[0]+edge.ux*u+edge.nx*.49,edge.a[1]+edge.uz*u+edge.nz*.49,.72))return [];
   }
   const {columns,glassWidth}=regionalWindowBayDimensions(edge.length,character);
   if(!columns)return [];
   const number=b.tags?.['addr:housenumber'];
   const address=number&&/^\d{1,3}$/.test(number)&&points[0][0]===x&&
     ['Rruga Petro Nini Luarasi','Rruga Todi Shkurti'].includes(b.tags?.['addr:street']??'')?number:null;
   return [{id,edge,x,z,base,high,rows,columns,glassWidth,address,seed:hash(id),low:levels>0&&levels<=3}];
  });
 });
}

export type Piece={x:number;y:number;z:number;w:number;h:number;d:number;color:number;yaw:number;tilt:number};
const colors=[
 // stucco, metal and shutter pairs
 [0xd6b391,0x393c37,0x467269],[0xdbc8ad,0x3e504c,0x6e858b],
 [0xbf8770,0x42322d,0x775349],[0xd2cbb4,0x41444c,0x536783],
 [0xbfc5ad,0x454338,0x65765b],[0xd0ac6d,0x42383c,0x758796]
];
export function facePoint(e:FacadeEdge,u:number,offset:number){
 return {x:e.a[0]+e.ux*u+e.nx*offset,z:e.a[1]+e.uz*u+e.nz*offset};
}

/** Original local relief on the measured wall plane. Dimensions, occupancy
 * of balconies and finish colours are illustrations, not survey data. */
export function eastFrontParts(front:Front,close:boolean){
 const {edge:e,columns,glassWidth:glass,rows,seed,low}=front;
 const [stucco,iron,shutter]=colors[seed%colors.length];
 const cream=0xe9e4d8,concrete=0xc9c3b7,shade=0x696151;
 const result:Piece[]=[];
 const box=(u:number,y:number,offset:number,w:number,h:number,d:number,color:number,tilt=0)=>{
  result.push({...facePoint(e,u,offset),w,h,d,y,color,yaw:e.yaw,tilt});
 };
 const band=(u:number,y:number,w:number,h:number,d:number,color:number)=>box(u,y,d/2,w,h,d,color);
 const pitch=e.length/columns;
 const top=front.high+front.base;
 const middle=e.length/2;
 if(front.address)band(.58,front.base+3.215,.5,.35,.047,0xb6b0a2);
 // Darker drip joint below a slightly projecting cap.
 band(middle,top-.17,e.length-.16,.21,.27,stucco);
 band(middle,top-.31,e.length-.16,.065,.18,shade);
 for(const side of [-1,1]){
  const y0=rows[0].y-1.21,u=middle+side*(middle-.19);
  band(u,(y0+top)/2-.17,.21,top-y0-.34,.13,stucco);
  if(close&&side===1){
   box(u,(top+y0)/2-.14,.20,.089,top-y0-.28,.09,0x7c7b75);
   for(const {y} of rows)box(u,y,.18,.108,.076,.16,0x494a46);
  }
 }
 for(const [rowIndex,row] of rows.entries()){
  const {y,height}=row;
  const deck=y-1.16;
  band(middle,deck,e.length-.27,.155,.119,stucco);
  for(let c=0;c<columns;c++){
   const u=(c+.5)*pitch;
   const n=(rowIndex*13+c*37+seed)%233;
   const balcony=low?(columns===1||c===seed%columns):
    (columns===1||c===0||c===columns-1||((c+seed)%3===0&&columns>4));
   if(!balcony){
    band(u,y-height*.5-.064,glass+.34,.125,.28,cream);
    band(u,y+height*.5+.087,glass+.31,.145,.20,concrete);
    if(!close)continue;
    for(const side of [-1,1]){
     const a=u+side*(glass/2+.245);
     band(a,y,.395,height+.068,.126,shutter);
     for(const v of [-.39,0,.39])box(a,y+v*height,.135,.395,.053,.02,iron);
    }
    if(n%3===0){
     const drop=.31+.075*(n%6);
     box(u,y+height*.5-drop*.5,.105,glass,drop,.048,0xc5bfb4);
     for(let k=.05;k<drop;k+=.1)box(u,y+height*.5-k,.136,glass,.021,.023,0x898779);
    }
    continue;
   }
   const w=Math.min(pitch-.72,low?2.55:3.03);
   const depth=low?.70:.88;
   const closed=!low&&((n+rowIndex)%5===0||n%7===2);
   const balconyColor=low?iron:stucco;
   band(u,deck,w,.16,depth,concrete);
   box(u,deck+.08,depth-.04,w,.058,.1,cream);
   const solid=closed||(!low&&n%4!==0);
   if(solid){
    box(u,deck+.43,depth-.056,w,.67,.11,balconyColor);
    for(const side of [-1,1])band(u+side*(w/2-.05),deck+.43,.10,.67,depth-.107,balconyColor);
   }
   if(closed){
    const glassTint=[0x476476,0x7a919c,0x60747c][n%3];
    box(u,deck+1.53,depth-.045,w,1.54,.04,glassTint);
    for(const side of [-1,1])band(u+side*(w/2-.043),deck+1.53,.079,1.54,depth-.03,glassTint);
    for(const dy of [.77,2.28])box(u,deck+dy,depth,w,.077,.095,cream);
    for(const k of [-.48,-.16,.16,.48])box(u+w*k,deck+1.53,depth,.055,1.51,.079,cream);
    band(u,deck+2.37,w+.06,.12,depth+.045,concrete);
    if(close&&n%2===0)box(u,deck+1.85,depth,.98*w,.044,.08,cream);
   }else{
    const rail=deck+.96;
    box(u,rail,depth-.016,w,.068,.07,iron);
    const high=solid?.245:.82,count=solid?3:(close?11:5);
    for(let k=0;k<=count;k++)
     box(u+(k/count-.5)*(w-.07),rail-high*.5,depth-.03,.039,high,.048,iron);
    for(const side of [-1,1]){
     const post=u+side*(w*.5-.033);
     band(post,rail,.056,.066,depth,iron);
     if(close&&!solid)box(post,rail-high*.5,depth*.45,.044,high,.046,iron);
    }
    if(close){
     // Small terracotta flower box on the inner edge, tied to the rail.
     if(n%3!==1){
      const center=u+(n%2?-.43:.43);
      box(center,rail-.07,depth-.142,.71,.18,.22,0xa65a3c);
      box(center,rail+.032,depth-.14,.77,.048,.246,0xc77b50);
      for(let k=-2;k<=2;k++){
       const dx=k*.133;
       box(center+dx,rail+.115,depth-.14,.152,.185,.177,k%2?0x517446:0x436831,k*.25);
       if((k+n)%2===0)box(center+dx,rail+.211,depth-.11,.099,.075,.102,n%2?0xd94e4c:0xe0b4b2);
      }
     }
     // The balcony door frame and glass are on the wall beneath the projecting slab above.
     const door=u+(n%2?-.41:.41);
     box(door,deck+1.154,.102,.814,2.134,.082,0x3c5156);
     for(const side of [-1,1])box(door+side*.40,deck+1.154,.153,.055,2.134,.06,cream);
     for(const dy of [.126,.84,2.19])box(door,deck+dy,.153,.83,.071,.061,cream);
    }
   }
  }
 }
 return result;
}
