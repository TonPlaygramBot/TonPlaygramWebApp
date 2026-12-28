/** Fictional visual exhibit within the game's existing paved public square.
 * Never place it in a lane, on a mapped footpath, in a building or planting.
 * No simulation registration, obstruction, heat, damage or interaction. */
function inside(x,z,ring) {
 let hit=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }return hit;
}
function gap(x,z,a,b) {
 const dx=b[0]-a[0],dz=b[1]-a[1],q=dx*dx+dz*dz;
 const t=q?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/q)):0;
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
function polygonClear(x,z,ring,pad) {
 if(inside(x,z,ring))return false;
 return ring.every((a,i)=>gap(x,z,a,ring[(i+1)%ring.length])>=pad);
}
export function squareFlagDisplaySite(world,frame) {
 const square=world.landmarks?.find(p=>p.id==='square');
 if(!square||!frame)return null;
 const plaza=world.areas?.find(r=>inside(square.x,square.z,r));
 if(!plaza)return null;
 const approach=(world.roads||[]).filter(r=>!r.walk&&!r.bridge&&!r.tunnel&&/rruga\s+e\s+durr[eë]sit/i.test(r.name||''))
   .flatMap(r=>[r.a,r.b]).sort((a,b)=>Math.hypot(a[0]-square.x,a[1]-square.z)-Math.hypot(b[0]-square.x,b[1]-square.z))[0];
 if(!approach)return null;
 // Search only the existing paved plaza side, and only inside the presentation
 // radius of the already-loaded square event. Do not alter geographic layout.
 const dx=square.x-approach[0],dz=square.z-approach[1],len=Math.hypot(dx,dz);
 if(len<1)return null;
 const ux=dx/len,uz=dz/len;
 const nearRoad=(world.roads||[]).filter(r=>gap(approach[0],approach[1],r.a,r.b)<120);
 const polygons=[...(world.buildings||[]).map(b=>b.p),...(world.parks||[]),...(world.water||[]),...(world.waterAreas||[]).flatMap(a=>a.polygons.map(p=>p.outer))]
   .filter(r=>{if(!Array.isArray(r)||r.length<3||!r.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return false;const xs=r.map(p=>p[0]),zs=r.map(p=>p[1]);
    return Math.min(...xs)<approach[0]+140&&Math.max(...xs)>approach[0]-140&&Math.min(...zs)<approach[1]+140&&Math.max(...zs)>approach[1]-140;});
 for(let depth=14;depth<=75;depth+=4){
  for(const offset of [0,5,-5,10,-10,15,-15,20,-20]){
   const x=approach[0]+ux*depth-uz*offset,z=approach[1]+uz*depth+ux*offset;
   if(Math.hypot(x-frame.x,z-frame.z)>135)continue;
   if(!inside(x,z,plaza)||!plaza.every((a,i)=>gap(x,z,a,plaza[(i+1)%plaza.length])>=4))continue;
   if(nearRoad.some(r=>gap(x,z,r.a,r.b)<(r.w||2)/2+4))continue;
   if(polygons.some(r=>!polygonClear(x,z,r,4)))continue;
   return {x,z,heading:Math.atan2(-ux,-uz)};
  }
 }return null;
}
export function squareFlagDisplayVisible(site,active,viewer,battery) {
 const distance=site&&viewer?Math.hypot(viewer.x-site.x,viewer.z-site.z):Infinity;
 return active&&distance>=2.4&&distance<(battery?32:56);
}
