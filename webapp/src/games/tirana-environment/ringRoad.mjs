import {DIRECTIONS, DIVIDERS} from './ringRoadData.mjs';

// Footings must use the model's local +Z and the same yaw as the printed face.
export const POST_X = 1.38;
export const POST_Z = -.115;
export const DIVIDER_HALF_WIDTH = .285;
export const DIVIDER_HEIGHT = .91;
export function directionPosts([id,x,z,yaw]){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return [-POST_X,POST_X].map((offset,i)=>({
    id:'ring-guide:'+id+':'+i, x:x+c*offset+s*POST_Z, z:z-s*offset+c*POST_Z
  }));
}

// Short collision segments are also used by Racing free roam. Both games
// retain the gaps in the compiled lines at crossings and ramps.
export function* ringObstacles(){
  for(let i=0;i<DIVIDERS.length;i++){
    const [way,,x,z,u,v]=DIVIDERS[i];
    yield {id:'median:'+way+':'+i,a:[x,z],b:[u,v],radius:DIVIDER_HALF_WIDTH,height:DIVIDER_HEIGHT,material:'concrete'};
  }
  for(const row of DIRECTIONS)for(const post of directionPosts(row))
    yield {...post,radius:.093,height:3.99,material:'metal'};
}
