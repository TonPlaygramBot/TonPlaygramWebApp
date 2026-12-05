import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

export const LEJ_LAJ_ID='node/9124938665';
const HOST='728217060', EDGE=[[861.94,240.92],[861.2,229.99]];
const ROAD='229347225', WIDTH=5.10;
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export const isLejLajWall=(buildingId,e)=>String(buildingId)===HOST&&
 ((equal(e.a,EDGE[0])&&equal(e.b,EDGE[1]))||(equal(e.b,EDGE[0])&&equal(e.a,EDGE[1])));

/** July 2026 Street View, pB9aQmDiicyXt8Na8puvfA facing about 97°.
 * The image informs style only; mount and clearance use retained map data.
 * Use the existing wall, not outdoor seating, geometry inferred from photos
 * or a second mesh for the same business.
 */
export function lejLajFrontage(world,blocked){
 const tenant=world.storefronts.find(s=>s.id===LEJ_LAJ_ID&&s.buildingId===HOST);
 const host=world.buildings.find(b=>String(b.id)===HOST);
 if(!tenant||!host?.p||host.h<2.95) return null;
 const edge=facadeEdges(host.p).find(e=>
  (equal(e.a,EDGE[0])&&equal(e.b,EDGE[1]))||(equal(e.a,EDGE[1])&&equal(e.b,EDGE[0])));
 if(!edge||edge.nx>-.98||edge.length<WIDTH+1) return null;
 const along=(tenant.x-edge.a[0])*edge.ux+(tenant.z-edge.a[1])*edge.uz;
 if(!Number.isFinite(along)||along<(WIDTH+.5)/2||edge.length-along<(WIDTH+.5)/2) return null;
 const x=edge.a[0]+along*edge.ux+edge.nx*.05,z=edge.a[1]+along*edge.uz+edge.nz*.05;
 if(blocked?.(x,z,WIDTH)) return null;
 const nearby=world.roads.filter(r=>segmentDistance(x,z,r.a,r.b)<12);
 if(!nearby.some(r=>r.way===ROAD&&!r.walk&&segmentDistance(x,z,r.a,r.b)<5)) return null;
 // Include the canopy's full half-width (including end caps) and depth.
 for(const u of [-(WIDTH+.04)/2,0,(WIDTH+.04)/2]){
  const a=x+edge.ux*u+edge.nx*.19,b=z+edge.uz*u+edge.nz*.19;
  if(nearby.some(r=>segmentDistance(a,b,r.a,r.b)<(r.w??2.4)/2+.07)) return null;
 }
 return {name:'LEJ & LAJ',x,z,y:1.5,yaw:edge.yaw,width:WIDTH,base:.12,height:2.76,
  fascia:0x252522,lettering:0xe6c57f,elevation:'street',buildingId:HOST,approximate:true,style:'lej'};
}
