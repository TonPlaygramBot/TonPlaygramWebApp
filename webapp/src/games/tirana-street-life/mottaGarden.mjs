import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';
// Public merchant pin. The July 2026 panorama shows pale fabric across the
// forecourt and warm timber seating. Sizes below are authored approximations.
const LOCATION=[41.3257421811102,19.82998944931134];
export const MOTTA_TERRACE_REFERENCE='https://www.google.com/maps/@?api=1&map_action=pano&pano=hahXsOrMsq1a2jrNYNYZvg&heading=1&pitch=6';
const OFFSETS=[-3.22,-1.07,1.07,3.22];
export function mottaGardenModels(world,{clear,blocked=()=>false,avoid=()=>false}){
 if(!world.origin||world.origin[0]!==41.3275||world.origin[1]!==19.8188||
    !world.buildings.some(b=>String(b.id)==='1227869701'))return [];
 const [lat,lon]=world.origin,dx=111320*Math.cos(lat*Math.PI/180);
 const x=(LOCATION[1]-lon)*dx,z=(lat-LOCATION[0])*111320-.8;
 const walkways=world.roads.filter(q=>q.walk&&segmentDistance(x,z,q.a,q.b)<16);
 const fits=(x,z,r)=>clear({x,z},r)&&!blocked(x,z,r)&&!avoid(x,z,r)&&
   !walkways.some(q=>segmentDistance(x,z,q.a,q.b)<(q.w??2.4)/2+r);
 const seats=OFFSETS.filter(a=>fits(x+a,z,1.22));
 const parts=(a)=> {
  const p=[];
  const add=(shape,color,pos,scale)=>p.push({shape,color,p:pos,s:scale});
  add('cylinder',0x92623f,[0,.76,0],[.69,.07,.69]);
  add('cylinder',0x45372d,[0,.40,0],[.065,.70,.065]);
  add('cylinder',0x45372d,[0,.045,0],[.43,.08,.43]);
  for(const side of [-1,1]){
   add('box',Math.abs(a)<2?0xbf8652:0xa97448,[0,.45,side*.68],[.47,.07,.44]);
   for(let j=0;j<3;j++)add('box',0xa97448,[0,.61+j*.097,side*.855],[.44,.043,.05]);
   for(const xx of [-.177,.177]){
    add('box',0x544034,[xx,.227,side*.68-.15],[.037,.445,.037]);
    add('box',0x544034,[xx,.422,side*.68+.15],[.037,.835,.037]);
   }
  }
  return p;
 };
 const rows=seats.map((a)=>({x:x+a,z,id:'motta-garden-review/'+OFFSETS.indexOf(a),yaw:0,type:'cafe-outdoor',parts:parts(a),signs:[]}));
 // Adjacent clear bays share a cloth awning; no canopy bridges an unsafe bay.
 for(let start=0;start<OFFSETS.length;){
  const a=OFFSETS[start];if(!seats.includes(a)){start++;continue;}
  let end=start;
  while(end+1<OFFSETS.length&&seats.includes(OFFSETS[end+1])&&fits(x+(OFFSETS[end]+OFFSETS[end+1])/2,z,1.18))end++;
  const centre=(a+OFFSETS[end])/2,w=OFFSETS[end]-a+2.1;
  const poles=[-1,1].flatMap(sx=>[-1,1].map(sz=>[sx*(w/2-.19),sz*.86]));
  if(poles.every(([px,pz])=>fits(x+centre+px,z+pz,.19))){
   const shell=[
    {shape:'box',color:0xdfd4b9,p:[0,2.52,0],s:[w,.075,2.08],pitch:.09},
    {shape:'box',color:0xd2c4a6,p:[0,2.31,1.025],s:[w,.22,.044]},
    {shape:'box',color:0x695848,p:[0,2.39,-.94],s:[w,.05,.063]},
   ];
   for(const [px,pz] of poles)shell.push({shape:'cylinder',color:0x574a3b,p:[px,1.19,pz],s:[.045,2.38,.045]});
   for(let j=1;j<=end-start;j++)shell.push({shape:'box',color:0xcabd9f,p:[-w/2+j*w/(end-start+1),2.568,0],s:[.021,.015,2.065],pitch:.09});
   rows.push({x:x+centre,z,id:'motta-garden-awning/'+start,yaw:0,type:'cafe-outdoor',parts:shell,signs:[]});
  }
  start=end+1;
 }
 return rows;
}
