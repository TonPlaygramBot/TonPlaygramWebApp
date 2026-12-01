/** Public exterior references only; no downloaded photographs or logo artwork. */
export const LAGUNA_BOULEVARD_ID='way/1111613943';
export const BAR_WEST_ID='node/12779107687';

// node/12779107687, mapped 2025-04-23 (shared September street source).
const BAR_WEST_POINT=Object.freeze([65.413,529.661]);
// Exact endpoints from the existing OSM kiosk footprint and the shared road
// graph. The intersection-facing service side follows the player's correction;
// the door/window design is illustrative, not a measured building survey.
export const LAGUNA_FRONT_EDGE=Object.freeze([[60.83,456.38],[55.41,452.56]].map(Object.freeze));
export const LAGUNA_INTERSECTION=Object.freeze([71.65,438.40]);
const lagunaMount=()=>{
 const [a,b]=LAGUNA_FRONT_EDGE,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
 const nx=-dz/l,nz=dx/l;
 return {x:(a[0]+b[0])/2+nx*.075,z:(a[1]+b[1])/2+nz*.075,yaw:Math.atan2(nx,nz)};
};
export function boulevardStorefronts(storefronts) {
 const sites=storefronts.map(site=>site.id===LAGUNA_BOULEVARD_ID?
  {...site,...lagunaMount(),name:'Laguna',visualStyle:'laguna-kiosk',
   placementAccuracy:'Mapped kiosk footprint and junction; intersection-facing service side and appearance are authored'}:site.id===BAR_WEST_ID?
  {...site,visualStyle:'bar-west-terrace'}:site);
 // This individually corroborated café is on the public podium frontage;
 // the broad Twin Towers footprint did not resolve to a ground-floor tenant.
 if(!sites.some(site=>site.id===BAR_WEST_ID)){
  const a=[65.53,527.01],b=[72.74,532],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const nx=dz/length,nz=-dx/length,u=2.85;
  sites.push({id:BAR_WEST_ID,buildingId:'295492165',name:'Bar West',kind:'cafe',shop:null,
   x:a[0]+u*dx/length+.1*nx,z:a[1]+u*dz/length+.1*nz,yaw:Math.atan2(nx,nz),width:4.8,
   street:'Bulevardi Dëshmorët e Kombit',terrace:true,point:BAR_WEST_POINT,
   placementAccuracy:'OSM café point; nearby public-facing podium edge inferred from frontage photograph',
   visualStyle:'bar-west-terrace'});
 }
 return sites;
}
