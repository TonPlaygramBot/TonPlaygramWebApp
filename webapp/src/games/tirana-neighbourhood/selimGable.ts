import {Color,Vector3} from 'three';
import {REVIEWED_BUILDING_HEIGHTS} from '../tirana-city-source/reviewedBuildingHeights.mjs';

// The two Selim Brahja views in docs/tirana-reviewed-street-fronts.md show a grey
// gable facing edge zero. The rise is a visual estimate above the two floors.
export const SELIM_GABLE_RISE=2.4;
const id='480743939';
const review=REVIEWED_BUILDING_HEIGHTS[id];

export function hasSelimGable(b:any):boolean{
 return b.id===id&&review.method==='street'&&b.reviewedWall===review.wall&&b.visualLevels===2&&b.h===6.4&&
  b.originalHeight===review.previous&&b.visualHeightSource===review.photo&&
  b.heightSource==='unknown'&&b.levels==null&&!b.minHeight&&!b.part&&!b.special&&
  !b.holes?.length&&!b.polygons?.length&&b.tags?.building===review.use&&
  b.roofHeight==null&&b.roofShape==null&&b.tags['building:colour']==null&&b.tags['building:material']==null&&
  b.tags.height==null&&b.tags['building:levels']==null&&
  !Object.keys(b.tags).some(k=>k==='roof'||k.startsWith('roof:')||k.startsWith('building:roof'))&&
  b.p?.length===4&&b.p.every(([x,z]:number[],i:number)=>x===review.cm[2*i]/100&&z===review.cm[2*i+1]/100);
}

export function selimGable(b:any){
 if(!hasSelimGable(b))return null;
 const [x,z]=b.p[0],height=b.h+SELIM_GABLE_RISE;
 const [a,frontRight,backRight,backLeft]=b.p.map(([u,v]:number[])=>new Vector3(u-x,b.h,v-z)) as Vector3[];
 const front=a.clone().lerp(frontRight,.5);
 // The rear edge is slightly skewed. Intersect it with the street normal
 // to keep the ridge perpendicular and both ends flush with their walls.
 const across=frontRight.clone().sub(a),rear=backRight.clone().sub(backLeft);
 const t=front.clone().sub(backLeft).dot(across)/rear.dot(across);
 const back=backLeft.clone().lerp(backRight,t);
 front.y=back.y=height;
 const p:number[]=[],n:number[]=[],c:number[]=[];
 const grey=new Color(0x818b92),cream=new Color(b.reviewedWall);
 function face(u:Vector3,v:Vector3,w:Vector3,color:Color){
  const normal=v.clone().sub(u).cross(w.clone().sub(u)).normalize();
  for(const point of [u,v,w]){
   p.push(point.x,point.y,point.z);
   n.push(normal.x,normal.y,normal.z);
   c.push(color.r,color.g,color.b);
  }
 }
 face(a,front,frontRight,cream);
 face(backRight,back,backLeft,cream);
 face(a,backLeft,front,grey);
 face(backLeft,back,front,grey);
 face(frontRight,front,backRight,grey);
 face(backRight,front,back,grey);
 return {anchor:{x,z,height},mesh:{p,n,c}};
}
