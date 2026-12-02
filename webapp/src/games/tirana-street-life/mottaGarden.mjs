import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';
// Public merchant location, not Google map geometry. Original game furniture.
const LOCATION=[41.3257421811102,19.82998944931134];
export function mottaGardenModels(world,{clear,blocked=()=>false,avoid=()=>false}){
 if(!world.origin||world.origin[0]!==41.3275||world.origin[1]!==19.8188||
    !world.buildings.some(b=>String(b.id)==='1227869701')) return [];
 const [lat,lon]=world.origin,dx=111320*Math.cos(lat*Math.PI/180);
 const x=(LOCATION[1]-lon)*dx,z=(lat-LOCATION[0])*111320,r=1.22;
 const walkways=world.roads.filter(q=>q.walk&&segmentDistance(x,z,q.a,q.b)<16);
 return [-2.45,0,2.45].flatMap((a,i)=>{
  const p={x:x+a,z:z-.8};
  if(!clear(p,r)||blocked(p.x,p.z,r)||avoid(p.x,p.z,r)||
     walkways.some(q=>segmentDistance(p.x,p.z,q.a,q.b)<(q.w??2.4)/2+r))return [];
  const parts=[];
  const part=(shape,color,pos,scale)=>parts.push({shape,color,p:pos,s:scale});
  part('box',0x986747,[0,.76,0],[.66,.065,.63]);
  part('cylinder',0x4c3d32,[0,.39,0],[.04,.74,.04]);
  part('cylinder',0x736053,[0,1.19,0],[.032,2.33,.032]);
  part('cone',0xe2d2aa,[0,2.34,0],[1.02,.25,1.02]);
  for(const side of [-1,1]){
   part('box',0xa3754e,[0,.45,side*.68],[.45,.065,.43]);
   part('box',0xa3754e,[0,.66,side*.86],[.45,.35,.045]);
   for(const xx of [-.17,.17])for(const zz of [-.15,.15])
    part('cylinder',0x564331,[xx,.23,side*.68+zz],[.027,.40,.027]);
  }
  return [{...p,id:'motta-garden-review/'+i,yaw:.1,type:'cafe-outdoor',parts,signs:[]}];
 });
}
