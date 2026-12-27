import {PavingMasks} from './pavingPartition';
import {isConvex,type Road} from './roadSurfaceCore.mjs';
import {WALL_CELL,type WallPanel} from './perimeterWallCore.mjs';
import {POST_WIDTH} from './fenceProfile.mjs';

export type PanelGrid=ReadonlyMap<string,readonly WallPanel[]>;

// The clipped wall index uses span midpoints. Its longest valid panel is
// 8.02 m. Include both sides of a tile seam, without inventing a connection
// between independent panels at a gate or on a custom race ribbon.
export function footingsForCell(grid:PanelGrid|undefined,[x,z,X,Z]:number[]){
  if(!grid)return;
  let masks:PavingMasks|undefined;
  for(let i=Math.floor((x-5)/WALL_CELL);i<=Math.floor((X+5)/WALL_CELL);i++)
    for(let j=Math.floor((z-5)/WALL_CELL);j<=Math.floor((Z+5)/WALL_CELL);j++){
      const panels=grid.get(i+':'+j);
      if(!panels)continue;
      for(const p of panels){
        const [ax,az]=p.a,[bx,bz]=p.b;
        if(Math.max(ax,bx)+p.depth<x||Math.min(ax,bx)-p.depth>X||
           Math.max(az,bz)+p.depth<z||Math.min(az,bz)-p.depth>Z)continue;
        const dx=bx-ax,dz=bz-az;
        function pad(t:number,u:number,depth:number){
          const a=ax+dx*t,b=az+dz*t,c=ax+dx*u,d=az+dz*u;
          const offX=dz*depth/(2*p.len),offZ=-dx*depth/(2*p.len);
          (masks??=new PavingMasks()).add([[
            [a+offX,b+offZ],[c+offX,d+offZ],[c-offX,d-offZ],[a-offX,b-offZ]
          ]]);
        }
        if(p.style==='masonry'||p.style==='stone'||p.style==='concrete'){
          // The shaft, never the overhanging coping.
          pad(0,1,p.depth);
        }else{
          // Leave the strip under the open rail intact. The two LODs have
          // a common 73% post core and half posts at the clipped ends.
          const count=Math.ceil(p.len/1.85);
          for(let k=0;k<=count;k++)pad(Math.max(0,k-POST_WIDTH)/count,
            Math.min(count,k+POST_WIDTH)/count,Math.min(.2,p.depth)*.73);
        }
      }
    }
  return masks;
}

// Intersect only the outer fifth on either side of an at-grade street.
// Interpolate the real mitred ends rather than offsetting the centreline.
// Keep at least 2.4 m in the centre even on a narrow service road.
export function carriagewayEdgeCuts(r:Road,ring:number[][],ground:PavingMasks){
  if(r.walk||r.bridge||r.tunnel||r.cycle||r.w<=2.4||Number(r.layer??r.tags?.layer??0)!==0||
     ['covered','bridge','tunnel','ford'].some(k=>r.tags?.[k]&&r.tags[k]!=='no')||
     ring.length!==4||!isConvex(ring))return;
  const t=Math.min(.2,(r.w-2.4)/(2*r.w));
  return ground.edgeCuts(ring,t);
}
