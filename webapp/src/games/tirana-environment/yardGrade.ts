import {CITY_GRID,cityAltitude} from '../tirana-east/cityTerrain.mjs';
import type {paintYard} from './YardArt';

type Box=Parameters<typeof paintYard>[2];

// CityRelief lifts box vertices, but a long rail drawn between two endpoints
// can bridge a dip or sink through a crest. Find the exact terrain triangle
// boundaries on its centreline. Reuse scratch for the lifetime of the block.
export function onYardGrade(box:Box,near:boolean,maxSpan=Infinity):Box {
  const cuts:number[]=[];
  const {x:west,z:north,step}=CITY_GRID;
  const tolerance=near ? .006 : .025;
  function crossings(origin:number,axis:number,w:number){
    if(Math.abs(axis)<1e-8)return;
    const delta=Math.abs(axis)*w*.5;
    for(let k=Math.floor((origin-delta)/step)+1;k*step<origin+delta;k++){
      cuts.push((k*step-origin)/axis);
    }
  }
  return (x,y,z,w,h,d,yaw,color,roll=0)=>{
    if(!Number.isFinite(x+z+w+yaw))return;
    if(roll || w<1)return box(x,y,z,w,h,d,yaw,color,roll);
    const ux=Math.cos(yaw),uz=-Math.sin(yaw);
    cuts.length=0;
    crossings(x-west,ux,w);
    crossings(z-north,uz,w);
    // Ground triangles share the NE–SW diagonal in each square.
    crossings(x-west+z-north,ux+uz,w);
    if(!cuts.length && w<=maxSpan)return box(x,y,z,w,h,d,yaw,color);

    // Both lines are affine between successive cuts. Split at the largest
    // deviation until the rail follows the ground within the LOD tolerance.
    // No decorative posts or new draw calls at these internal joints.
    function span(start:number,end:number){
      if(cuts.length){
        const a=cityAltitude(x+ux*start,z+uz*start),b=cityAltitude(x+ux*end,z+uz*end);
        let error=tolerance,cut=start;
        for(const u of cuts){
          if(u-start<.005 || end-u<.005)continue;
          const rise=cityAltitude(x+ux*u,z+uz*u)-a-(b-a)*(u-start)/(end-start);
          if(Math.abs(rise)>error){error=Math.abs(rise);cut=u;}
        }
        if(cut!==start){span(start,cut);span(cut,end);return;}
      }
      const along=(start+end)*.5;
      box(x+ux*along,y,z+uz*along,end-start,h,d,yaw,color);
    }
    const count=Math.max(1,Math.ceil(w/maxSpan)),length=w/count;
    for(let i=0;i<count;i++)span(i*length-w*.5,(i+1)*length-w*.5);
  };
}
