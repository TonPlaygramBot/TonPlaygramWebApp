// Four crossing ways whose interior nodes explicitly carry zebra tags.
// Coordinates are endpoints, not generated from traffic signal position.
// © OpenStreetMap contributors (ODbL), boulevard-center extract.
export const BOULEVARD_ZEBRAS=Object.freeze([
  {way:674375267,name:'Bulevardi Dëshmorët e Kombit',a:[41.3254899,19.8189693],b:[41.3255433,19.8193215]},
  {way:671501149,name:'Bulevardi Dëshmorët e Kombit',a:[41.3241000,19.8194137],b:[41.3241509,19.8197249]},
  {way:671501150,name:'Bulevardi Dëshmorët e Kombit',a:[41.3234559,19.8196035],b:[41.3234995,19.8198801]},
  {way:176211259,name:'Bulevardi Bajram Curri',a:[41.3240037,19.8220896],b:[41.3238661,19.8221242]}
].map(row=>Object.freeze({...row,a:Object.freeze(row.a),b:Object.freeze(row.b)})));
function distance(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
  const t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l)):0;
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
export function mappedBoulevardZebras(origin,roadNear,blocked,occupied) {
  if(!Array.isArray(origin)||origin.length<2||!origin.slice(0,2).every(Number.isFinite))return [];
  const project=([lat,lon])=>[(lon-origin[1])*111320*Math.cos(origin[0]*Math.PI/180),-(lat-origin[0])*111320];
  const stripes=[];
  for(const row of BOULEVARD_ZEBRAS) {
    const a=project(row.a),b=project(row.b),dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<3||length>38)continue;
    const ux=dx/length,uz=dz/length,yaw=Math.atan2(-uz,ux);
    const width=.43,depth=2.8,step=.86,pad=Math.hypot(width,depth)/2;
    const roads=roadNear((a[0]+b[0])/2,(a[1]+b[1])/2,length/2+depth)
      .filter(r=>!r.walk&&!r.bridge&&!r.tunnel&&r.name===row.name&&r.w>=6);
    if(!roads.length)continue;
    // Symmetric spacing; reject whole bars projecting off modeled asphalt,
    // over a path-only median/curb, or into pre-existing signal paint.
    const count=Math.floor((length-1.0)/step);
    for(let i=0;i<count;i++) {
      const along=length/2+(i-(count-1)/2)*step,x=a[0]+ux*along,z=a[1]+uz*along;
      if(blocked(x,z,pad)||occupied(x,z,pad))continue;
      const keep=[-.5,0,.5].every(u=>[-.5,0,.5].every(v=>{
        const px=x+u*width*ux-v*depth*uz,pz=z+u*width*uz+v*depth*ux;
        return roads.some(r=>distance(px,pz,r.a,r.b)<r.w/2-.18);
      }));
      if(keep)stripes.push({kind:'mapped-zebra',x,z,w:width,d:depth,yaw,evidence:`osm-way:${row.way}`});
    }
  }
  return stripes;
}
