import {wallSegmentDistance} from '../tirana-environment/perimeterWallCore.mjs';
import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

// Tirana's retained OSM locations, © OpenStreetMap contributors, ODbL 1.0.
// Offset and material choices are original game art. The generic shop near
// Vila 52 is a local interpretation, not an identification of an OSM tenant.
export const TODI_KINGS_ID='node/7699528589';
const grand='548100908';
const venues=[
 {key:'shard',id:'node/7864214122',name:'Shard Lounge',buildingId:grand,edge:[1520.59,453.02],width:7.42,depth:2.74},
 {key:'wash',id:'node/9128749739',name:'Lavazh',buildingId:'548698887',edge:[1493.07,419.16],width:4.18,depth:.166,t:.275},
 {key:'vila',id:'node/6824109986',name:'Vila 52',width:7.42,depth:2.68},
 {key:'isok',id:'todi-local/is-ok',name:'IS OK',buildingId:'620567499',edge:[1294.18,299.94],width:4.28,depth:.39,estimated:true}
];

const steel=0x223036,brass=0xc8914a,cream=0xf4e3c4,walnut=0x7a4933;
function shop(site) {
 const parts=[],signs=[];
 const box=(color,x,y,z,w,h,d,pitch=0)=>parts.push({shape:'box',color,p:[x,y,z],s:[w,h,d],pitch});
 const light=(x,y,z,w)=>{box(0xffdfa0,x,y,z,w,.038,.042);parts.at(-1).awningGlow=true;};
 const pole=(color,x,y,z,r,h)=>parts.push({shape:'cylinder',color,p:[x,y,z],s:[r,h,r]});
 const glass=(x,y,z,w,h)=>parts.push({shape:'glass',color:0x96bbbe,p:[x,y,z],s:[w,h,.022]});
 const sign=(text,bg,fg,x,y,z,w,h)=>{
  signs.push({text,bg,fg,p:[x,y,z],s:[w,h,1],yaw:0,plain:true,todiMark:site.key});
 };
 const stoolPair=(x,z,seat)=>{
  pole(walnut,x,.76,z,.373,.06);
  pole(steel,x,.38,z,.045,.72);
  pole(steel,x,.052,z,.234,.06);
  pole(cream,x,.858,z,.052,.134);
  for(const side of [-1,1]){
   const centre=x+side*.715;
   box(seat,centre,.462,z,.446,.083,.44);
   for(const end of [-.17,.17]){
    box(steel,centre+side*.185,.429,z+end,.037,.854,.04);
    box(steel,centre-side*.168,.237,z+end,.033,.446,.04);
   }
   for(const y of [.72,.825])box(seat,centre+side*.193,y,z,.052,.075,.412);
  }
 };
 const planter=(x,z)=>{
  box(0x765048,x,.235,z,.524,.47,.45);
  box(0xb97659,x,.456,z,.569,.076,.488);
  for(const i of [-1,0,1])pole(i===0?0x536b36:0x374f34,x+.133*i,.72,z+.052*i,.13,.51-.13*i);
 };
 const model={...site,type:'todi-venue',parts,signs};
 return {model,box,light,pole,glass,sign,stoolPair,planter};
}

function shard(site) {
 const {model,box,glass,light,pole,sign,stoolPair,planter}=shop(site);
 // Dark metal garden room on the east-facing return of Grand. The
 // frontage is clear of the pharmacy and Kings on the northern wall.
 box(0x837770,0,-.01,1.38,7.4,.16,2.7);
 box(0x243436,0,1.55,.185,7.28,3.01,.31);
 for(let i=-3;i<=3;i++){
  const x=i*1.017;
  box(0x405455,x,1.355,.35,.978,2.43,.09);
  box(0x243538,x,.64,.403,.898,.85,.025);
  box(0xb38f65,x,2.22,.405,.91,.065,.022);
  glass(x,1.355,.448,.955,2.39);
  box(steel,x-.486,1.374,.483,.066,2.478,.056);
 }
 for(const side of [-1,1]){
  box(brass,side*.124,1.32,.538,.029,.69,.039);
  for(const z of [.62,2.48])pole(steel,side*3.55,1.38,z,.062,2.62);
  for(let j=0;j<10;j++)box(j%2?0xa86842:walnut,side*3.54,1.345,.805+j*.167,.068,2.59,.08);
  stoolPair(side*1.914,1.573,0xb2784a);
  planter(side*3.218,2.37);
 }
 box(steel,0,2.728,1.405,7.4,.181,2.57);
 // Taut canvas panels over the existing terrace, inside the existing
 // canopy envelope; the fascia and warm practical lights stay untouched.
 for(let j=0;j<7;j++){
  const x=(j-3)*1.04;
  box(j%2?0x3b5450:0x415b54,x,2.93,1.385,1.04,.052,2.443,-.035);
 }
 for(let j=-3;j<=3;j++)box(0x80938a,j*1.04-.52,2.963,1.385,.024,.022,2.443,-.035);
 // Expose the canvas below the opaque fascia, within the existing
 // canopy footprint. The top meets the fascia underside; the separate
 // warm light and original title remain in front and above the fabric.
 for(let j=0;j<14;j++)box(j%2?0x667e72:0x7c9585,(j-6.5)*.52,2.42,2.57,.522,.225,.035);
 box(0xadb9a8,0,2.308,2.578,7.31,.027,.03);
 box(0x122d2a,0,2.852,2.636,7.4,.644,.134);
 box(brass,0,3.176,2.623,7.4,.04,.185);
 light(0,2.52,2.638,7.08);
 for(const x of [-2.54,-1.75,1.75,2.54]){
  pole(steel,x,2.467,1.42,.012,.34);
  pole(brass,x,2.301,1.42,.087,.149);
  light(x,2.217,1.42,.122);
 }
 sign('SHARD BAR KAFE','#122d2a','#f6d6a3',0,2.86,2.719,3.98,.584);
 return model;
}

function wash(site){
 const {model,box,light,sign}=shop(site);
 // Only a few decimetres between this wall and the mapped carriageway.
 // Compress the roller bay into layers of relief, with nothing on the road.
 const blue=0x144c74,aqua=0x54d6e1;
 box(0x0d202a,0,1.495,.073,4.175,2.99,.029);
 box(0x304956,0,1.17,.091,2.794,2.29,.014);
 for(const side of [-1,1]){
  box(blue,1.864*side,1.195,.108,.431,2.39,.072);
  box(aqua,1.668*side,1.195,.128,.074,2.39,.058);
  box(steel,1.828*side,1.283,.148,.196,.458,.019);
  for(let i=0;i<3;i++)box([0x59d185,0x7a7250,0x70262b][i],1.828*side,1.155+i*.133,.159,.101,.083,.009);
  for(let j=0;j<15;j++)box([0x208dbd,0x388ebe,0x1c678b,0x7dcad9][j%4],
    1.31*side,.188+j*.134,.12,.487-(j%3)*.035,.12,.039);
  box(0x6f7c82,.67*side,.236,.116,.095,.454,.019);
 }
 for(let i=0;i<4;i++)box(0x9ba7ae,0,2.088+i*.072,.124,3.12,.064,.024);
 light(0,2.359,.131,3.24);
 box(blue,0,2.687,.108,4.175,.625,.069);
 sign('LAVAZH','#144c74','#ecfdff',0,2.69,.148,3.45,.562);
 return model;
}

function vila(site){
 const {model,box,light,pole,sign,stoolPair,planter}=shop(site);
 // Open dining pergola centred on the restaurant pin. No mapped house
 // occupies this space. House number 52 further east is unrelated.
 const green=0x274838;
 box(0x9b8070,0,-.016,0,7.41,.157,5.33);
 for(const x of [-3.429,-1.076,1.076,3.429]){
  for(const z of [-2.255,2.248]){
   box(0xd7b890,x,.37,z,.348,.735,.35);
   box(cream,x,.733,z,.406,.086,.403);
   box(walnut,x,1.789,z,.188,2.07,.182);
  }
  box(walnut,x,2.729,0,.162,.213,5.135);
 }
 for(const z of [-2.333,2.333]){
  box(walnut,0,2.629,z,7.248,.17,.17);
  for(const x of [-2.25,2.25]){
   box(0x9b6648,x,.59,z,2.126,.126,.12);
   for(const i of [-3,-2,-1,0,1,2,3])box(0x915638,x+i*.282,.341,z,.046,.501,.06);
  }
 }
 for(const side of [-1,1]){
  for(const z of [-1.247,1.313])stoolPair(side*2.12,z,0xb37245);
  for(const x of [1.09,3.345])planter(side*x,0);
  for(let i=0;i<18;i++){
   box(i%2?green:0xeadbc0,(i-8.5)*.407,2.972,side*1.299,.41,.082,2.688,side*.178);
   box(i%2?green:0xeadbc0,(i-8.5)*.407,2.628,side*2.607,.409,.219,.044);
  }
  for(const z of [-1.21,1.21]){
   pole(walnut,side*2.145,2.558,z,.014,.42);
   pole(0xc59a64,side*2.145,2.331,z,.154,.161);
   light(side*2.145,2.24,z,.226);
  }
 }
 box(0x372e24,0,3.224,0,7.411,.133,.14);
 box(0x653f2e,0,2.856,2.579,3.719,.772,.137);
 box(cream,0,3.262,2.563,3.828,.069,.189);
 sign('VILA 52','#6c412f','#ffe5c1',0,2.864,2.656,3.613,.689);
 return model;
}

function isok(site){
 const {model,box,light,glass,sign}=shop(site);
 const blue=0x14405a,orange=0xf7924e;
 box(0x344657,0,1.29,.09,4.23,2.59,.148);
 for(const x of [-1.407,-.47]){
  for(const y of [.52,1,1.48,1.96]){
   box(steel,x,y,.186,.94,.068,.044);
   for(let j=0;j<5;j++)box([0xd7925e,0x92bb95,0x8cb4c7,0xd4be8f,0xa76145][(j+Math.floor(y*3))%5],
     x-.341+j*.17,y+.15,.203,.119,.216,.054);
  }
 }
 glass(0,1.304,.25,4.1,2.511);
 for(const x of [-2.048,-.926,.044,1.052,2.048])box(blue,x,1.28,.283,.071,2.541,.093);
 for(const y of [.404,2.31])box(orange,0,y,.27,4.189,.059,.043);
 box(cream,.91,1.247,.337,.042,.56,.051);
 box(blue,0,2.764,.186,4.264,.587,.297);
 light(0,2.454,.282,4.027);
 sign('IS OK','#14405a','#fff4e5',0,2.766,.352,2.904,.529);
 return model;
}

// Keep the existing café GLB, glass, entrance and awning. Move its single
// nameplate in front of the valance and add brass fascia and carved trim.
export function kingsTrim(s){
 if(s.id!==TODI_KINGS_ID||s.buildingId!==grand||s.name!=='Bar Kings'||s.model!=='cafe'||s.width!==5)return null;
 const {model,box,sign}=shop({key:'kings'});
 const dark=0x2c2125;
 box(dark,0,2.786,1.579,5.104,.566,.083);
 for(const y of [2.496,3.082])box(brass,0,y,1.595,5.106,.035,.115);
 for(const side of [-1,1]){
  box(dark,side*2.395,1.236,1.437,.115,2.472,.131);
  for(const y of [.14,.234,2.272,2.362])box(brass,side*2.395,y,1.436,.162,.046,.178);
  for(const i of [0,1,2])box(brass,side*(2.141+.101*i),2.792,1.637,.036,.216-.048*i,.022);
 }
 sign('BAR KINGS','#2c2125','#f8d092',0,2.785,1.634,3.12,.524);
 return model;
}

function placement(site,world){
 const mapped=!site.estimated&&world.places.find(p=>p.id===site.id);
 if(!site.estimated&&!mapped)return;
 if(site.key==='vila'){
  if(mapped.name!=='Vila 52'||mapped.tags.amenity!=='restaurant')return;
  return {x:mapped.point[0],z:mapped.point[1],yaw:Math.atan2(-6.87,5.41)};
 }
 const b=world.buildings.find(b=>String(b.id)===site.buildingId);
 if(!b?.p||b.h<3.17)return;
 const edge=facadeEdges(b.p).find(e=>e.a[0]===site.edge[0]&&e.a[1]===site.edge[1]);
 const t=site.t??.5;
 if(!edge||Math.min(t,1-t)*edge.length<site.width/2+.12)return;
 if(mapped && (segmentDistance(...mapped.point,edge.a,edge.b)>4.5 ||
   (site.key==='wash'?mapped.tags.amenity!=='car_wash':mapped.name!==site.name)))return;
 return {x:edge.a[0]+t*(edge.b[0]-edge.a[0]),z:edge.a[1]+t*(edge.b[1]-edge.a[1]),yaw:edge.yaw};
}

export function todiVenues(world,occupied,{clear,blocked,avoid}){
 if(world.origin?.[0]!==41.3275||world.origin?.[1]!==19.8188)return [];
 const fronts=[];
 for(const site of venues){
  const pose=placement(site,world);
  if(!pose)continue;
  const {x,z,yaw}=pose,sn=Math.sin(yaw),cs=Math.cos(yaw);
  const radius=Math.hypot(site.width/2,site.depth)+.12;
  if(blocked?.(x,z,radius))continue;
  if(occupied.some(s=>s.id===site.id||s.id==='commercial-frontage/'+site.id||
     (Math.hypot(s.x-x,s.z-z)<(s.width??4)/2+site.width/2+.1)))continue;
  if(site.key==='vila' && (!clear({x,z},radius)||avoid(x,z,radius)))continue;
  // Test all four edges, including oblique crossings. The wash is shallow
  // wall relief because the game's carriageway almost touches the façade.
  const half=site.width/2, back=site.key==='vila'?-site.depth:0;
  const corners=[[-half,back],[half,back],[half,site.depth],[-half,site.depth]]
   .map(([u,v])=>[x+u*cs+v*sn,z-u*sn+v*cs]);
  const contains=([a,b])=>Math.abs((a-x)*cs-(b-z)*sn)<=half&&
   (a-x)*sn+(b-z)*cs>=back&&(a-x)*sn+(b-z)*cs<=site.depth;
  const intersects=world.roads.some(r=>{
   if(r.tunnel||r.bridge)return false;
   const pad=r.w/2+(site.key==='wash'?.036:.15),reach=radius+pad;
   if(Math.min(r.a[0],r.b[0])>x+reach||Math.max(r.a[0],r.b[0])<x-reach||
      Math.min(r.a[1],r.b[1])>z+reach||Math.max(r.a[1],r.b[1])<z-reach)return false;
   return contains(r.a)||contains(r.b)||
    corners.some((a,i)=>wallSegmentDistance(a,corners[(i+1)%4],r.a,r.b)<pad);
  });
  if(intersects)continue;
  const model={shard,wash,vila,isok}[site.key]({...site,...pose});
  fronts.push(model);
 }
 return fronts;
}

// Commercial facade continuity only: shallow, unlettered game-art cladding
// along the mapped Grand perimeter between the two existing public venues.
// Never bridge a roadway or span between polygon edges, invent another
// occupied shop, extend the host footprint, or add collision.
export function todiGrandConnectors(world,occupied,shard,kings,blocked){
 if(!shard||!kings||kings.id!==TODI_KINGS_ID||kings.buildingId!==grand)return [];
 const hosts=world.buildings.filter(b=>String(b.id)===grand);
 if(hosts.length!==1)return [];
 const edges=facadeEdges(hosts[0].p);
 const start=edges.findIndex(e=>e.a[0]===venues[0].edge[0]&&e.a[1]===venues[0].edge[1]);
 const end=edges.findIndex(e=>segmentDistance(kings.x,kings.z,e.a,e.b)<.12&&
   Math.abs(Math.sin(e.yaw-kings.yaw))<.01&&Math.cos(e.yaw-kings.yaw)>.99);
 if(start<0||end<=start||end-start>22)return [];
 const out=[];
 for(let i=start;i<=end;i++){
  const e=edges[i],from=i===start?(e.length+shard.width)/2+.12:.02;
  const to=i===end?((kings.x-e.a[0])*e.ux+(kings.z-e.a[1])*e.uz)-kings.width/2-.12:e.length-.02;
  const width=to-from;if(width<.35)continue;
  const u=(from+to)/2,x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u,depth=.10;
  if(blocked?.(x,z,Math.hypot(width/2,depth)+.12))continue;
  const a=[e.a[0]+e.ux*from+e.nx*depth,e.a[1]+e.uz*from+e.nz*depth],
    b=[e.a[0]+e.ux*to+e.nx*depth,e.a[1]+e.uz*to+e.nz*depth];
  if(world.roads.some(r=>!r.bridge&&!r.tunnel&&
     Math.min(r.a[0],r.b[0])<x+width/2+r.w/2+1&&Math.max(r.a[0],r.b[0])>x-width/2-r.w/2-1&&
     Math.min(r.a[1],r.b[1])<z+width/2+r.w/2+1&&Math.max(r.a[1],r.b[1])>z-width/2-r.w/2-1&&
     wallSegmentDistance(a,b,r.a,r.b)<r.w/2+.15))continue;
  if(occupied.some(s=>s.id!==shard.id&&s.id!==kings.id&&
     segmentDistance(s.x,s.z,a,b)<(s.width??3)/2+.20))continue;
  const {model,box}=shop({id:'todi-grand-commercial-link/'+i,key:'link',x,z,yaw:e.yaw,width,depth});
  // Preserve openings as currently modeled: high matching cornice plus
  // low plinth and restrained, narrow vertical seam at each free bay.
  box(0x837770,0,.14,.035,width,.27,.055);
  box(0x243436,0,2.78,.038,width,.36,.07);
  box(0xb38f65,0,2.575,.067,width,.036,.058);
  for(let j=0;j<=Math.floor(width/2);j++){
   const pos=(j/(Math.floor(width/2)+1)-.5)*width+.08;
   box(0x837770,pos,1.35,.035,.055,2.13,.05);
  }
  out.push(model);
 }
 return out;
}
