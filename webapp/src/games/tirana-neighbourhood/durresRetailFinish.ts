// Visual reference only: two 13 February 2026 photographs by IrdiIs
// (Panoramax). No photo pixels are included. See the review note.
const ARCHIVED_RING=[-45881,-28055,-45392,-29102,-40117,-26642,-39458,-26335,-39717,-25781,-39946,-25289,-40628,-25606];
export const DURRES_RETAIL_PLASTER=0xd3b376;

export function durresRetailStreetWall(b:{id:unknown;h:number;p:number[][];holes?:unknown[];tags?:Record<string,unknown>;reviewedWall?:unknown},edge:number){
 return edge===6&&String(b.id)==='478329154'&&b.h===16&&!b.holes?.length&&b.reviewedWall==null&&b.p?.length*2===ARCHIVED_RING.length&&
   !['building:colour','building:color','building:material','facade:colour','facade:color','facade:material'].some(k=>b.tags?.[k]!=null)&&
   b.p.every(([x,z],i)=>Math.round(x*100)===ARCHIVED_RING[i*2]&&Math.round(z*100)===ARCHIVED_RING[i*2+1]);
}

// Shader input is the original world-metre coordinate, not the sidewalk's
// local paving UV. Use a softly bounded ~70m span to keep both streamed road
// segments continuous. Style 4 remains the authority outside this slice.
export const DURRES_RETAIL_SURFACE_WEIGHT_GLSL=`
 float durresRetailSurfaceWeight(vec2 metres, float style){
  if(abs(style-4.)>.5)return 0.;
  vec2 local=metres-vec2(-481.,-280.14);
  float along=dot(local,vec2(.9072,.4207));
  float across=abs(dot(local,vec2(-.4207,.9072)));
  return smoothstep(0.,8.,along)*(1.-smoothstep(67.,77.,along))*(1.-smoothstep(7.,9.,across));
 }
`;
