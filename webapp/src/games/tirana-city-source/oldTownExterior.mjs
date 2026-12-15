/** Exterior interpretation constrained to existing OSM geometry. Nothing here changes physics. */
export const MARKET_ID='623438669';
export const NINE_STOREY_IDS=Object.freeze(['682795212','682795153','682795152','470177345']);
export const MARKET_GLAZING=0x577984;

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

export function marketExterior(ring) {
 // This mapped pavilion, unlike the larger named market precinct, is a four-
 // corner outline. Do not stretch a speculative replica over a changed footprint.
 if(ring?.length!==4||ring.some(p=>p?.length!==2||!p.every(Number.isFinite)))return null;
 const width=distance(ring[0],ring[1]),length=distance(ring[0],ring[3]);
 if(width<24||width>28||length<37||length>40||
  Math.abs(distance(ring[1],ring[2])-length)>.25||
  Math.abs(distance(ring[3],ring[2])-width)>.25)return null;
 const basis=[(ring[1][0]-ring[0][0])/width,(ring[1][1]-ring[0][1])/width];
 const axisYaw=-Math.atan2(basis[1],basis[0]);
 const point=(u,v,y)=>{const p=lerp(lerp(ring[0],ring[1],u),lerp(ring[3],ring[2],u),v);return [p[0],y,p[1]];};
 const roof=[],beams=[],boxes=[],produce=[],floor=[];
 const profile=[[0,4.7],[.265,7.9],[.49,4.85],[.72,7.55],[1,4.65]];
 const steel=0x40494b;
 // The two exposed gables have deeper edge rafters. Set their full sections
 // back from the glass perimeter, including the long bars at the eaves.
 const purlin=(u,y)=>beams.push([point(u,.09/length,y-.06),point(u,1-.09/length,y-.06),.067]);
 for(let i=0;i<profile.length-1;i++){
  const [a,ya]=profile[i],[b,yb]=profile[i+1];
  roof.push([point(a,0,ya),point(a,1,ya),point(b,1,yb),point(b,0,yb)]);
  const height=u=>ya+(yb-ya)*(u-a)/(b-a);
  const left=Math.max(a,.09/width),right=Math.min(b,1-.09/width);
  for(const v of [0,.2,.4,.6,.8,1]){
   const end=v===0||v===1;
   const station=end?(v===0?.15/length:1-.15/length):v;
   const drop=end?.155:.085;
   beams.push([point(left,station,height(left)-drop),point(right,station,height(right)-drop),end?.19:.10]);
  }
  for(let step=0;step<3;step++){
   const u=Math.max(.07/width,a+(b-a)*step/3);
   purlin(u,height(u));
  }
  if(b===1)purlin(1-.07/width,height(1-.07/width));
 }
 // The post rows fall between the transverse rafters. Seat the rafters on
 // continuous steel sections, following the actual glass height at each row.
 for(const i of [0,2,4]){
  const [edge,y]=profile[i],u=edge===0?.012:edge===1?.988:edge;
  const [ridge,peak]=profile[i===0?1:3];
  const top=y+(peak-y)*(u-edge)/(ridge-edge)-.09;
  for(const v of [.055,.28,.5,.72,.945]){
   const h=Math.min(y,top-.035);
   boxes.push([steel,point(u,v,h/2),[.19,h,.19],axisYaw]);
  }
  for(const [offset,w,h] of [[.018,.24,.036],[.125,.07,.18],[.232,.24,.036]]){
   boxes.push([steel,point(u,.5,top-offset),[w,h,length-.24],axisYaw]);
  }
 }
 // Generic market furniture authored in metres, not surveyed vendors or
 // product placement. All work stays inside the existing pavilion owner.
 const wood=0x765b43, crate=0x9f7854;
 for(const [rank,u] of [.20,.36,.64,.81].entries())for(const [bay,v] of [.16,.33,.66,.83].entries()){
  const local=(du,dv,y)=>point(u+du/width,v+dv/length,y);
  const part=(color,du,dv,y,w,h,d)=>boxes.push([color,local(du,dv,y),[w,h,d],axisYaw]);
  part(wood,0,0,.735,1.48,.098,.82);
  for(const side of [-1,1])for(const end of [-1,1])part(steel,side*.58,end*.30,.36,.055,.72,.055);
  part(steel,0,0,.21,1.2,.038,.042);
  for(const [tray,x] of [-.47,0,.47].entries()){
   const y=.79,h=.088,w=.43,d=.66,lip=.032;
   part(wood,x,0,y,w,.035,d);
   for(const side of [-1,1]){
    part(crate,x+side*(w-lip)/2,0,y+h/2,lip,h,d);
    part(crate,x,side*(d-lip)/2,y+h/2,w-2*lip,h,lip);
   }
   // Three fruits per crate read as volume from the aisle; restrained hues
   // are reused across all stalls for four total produce draw batches.
   for(let item=0;item<3;item++){
    const seed=rank*61+bay*31+tray*13+item*5;
    const palette=[0xc97748,0x8f9a53,0xc4a24d,0x9c5b46];
    const radius=.057+(seed%5)*.004;
    produce.push([palette[(rank+bay+tray)%palette.length],
     local(x+((item%2)-.5)*.16+((seed%7)-3)*.006,(Math.floor(item/2)-.5)*.28,.811+radius*.69),
     [radius,radius*(.76+(seed%4)*.1),radius*(1.1+(seed%3)*.12)]]);
   }
  }
 }
 // Short housings beneath existing roof framing add another scale cue without
 // projectors, scene lights or extra per-frame work.
 for(const [u,peak] of [profile[1],profile[3]])for(const v of [.2,.4,.6,.8]){
  for(const end of [-.35,.35])boxes.push([steel,point(u,v+end/length,(7.05+peak-.07)/2),[.032,peak-.07-7.05,.032],axisYaw]);
  boxes.push([steel,point(u,v,6.97),[.14,.16,1.04],axisYaw]);
  boxes.push([0xc3b8a2,point(u,v,6.878),[.102,.025,.92],axisYaw]);
 }
 // Shared muted terracotta and cream setts, confined to the roof footprint and
 // generated without an image. A narrow seam remains between each tile.
 for(let u=0;u<13;u++)for(let v=0;v<19;v++){
  const a=(u+.018)/13,b=(u+.982)/13,c=(v+.018)/19,d=(v+.982)/19;
  const color=([0xa0907a,0x967863,0xac8d74,0x8a6b57,0xaaa08b])[(u*3+v*7+(u+v)%3)%5];
  floor.push([color,[point(a,c,.083),point(a,d,.083),point(b,d,.083),point(b,c,.083)]]);
 }
 return {roof,beams,boxes,produce,floor};
}

export function nineStoreyBays(edgeLength,height,ordinal) {
 if(!Number.isFinite(edgeLength)||edgeLength<3.4||!Number.isFinite(height)||height<25||height>32)return [];
 const count=Math.max(1,Math.round(edgeLength/3.25)),pitch=edgeLength/count,story=height/9,out=[];
 for(let n=0;n<9;n++)for(let bay=0;bay<count;bay++){
  const balcony=n>0&&edgeLength>=6&&(bay+ordinal)%3!==2,u=(bay+.5)*pitch;
  out.push({u,n,y:story*(n+(n===0?.55:.52)),story,
   width:Math.min(pitch-.60,n===0?2.27:balcony?1.44:1.22),balcony,
   awning:balcony&&(n*3+bay+ordinal)%7===2});
 }
 return out;
}
