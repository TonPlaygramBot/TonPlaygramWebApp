// Small lots with cut corners and L-shaped plans are common in the shared
// footprint data. Find a point in sight of *every* edge with enough room for
// a tile slope. Never cover a missing wing or triangulate across a courtyard.
export function hipCentre(ring) {
  const count=ring.length;
  if (count<4 || count>12) return;
  let left=Infinity, right=-Infinity, back=Infinity, front=-Infinity, area=0;
  const edges=[];
  for (let i=0;i<count;i++) {
    const [x,z]=ring[i], [u,v]=ring[(i+1)%count];
    const run=Math.hypot(u-x,v-z);
    if (!(run>=.52 && run<=22)) return;
    left=Math.min(left,x);right=Math.max(right,x);
    back=Math.min(back,z);front=Math.max(front,z);
    area+=x*v-u*z;
    edges.push([x,z,(z-v)/run,(u-x)/run]);
  }
  if (Math.abs(area)<96 || Math.abs(area)>570 || right-left>31 || front-back>31) return;
  const sign=Math.sign(area);
  // Clip the envelope by each wall's inward half-plane. Search for a
  // generous, nearly level pitch instead of aiming at the vertex average,
  // which is often over the notch of an L or offset by extra survey points.
  function inset(margin) {
    let ring=[[left,back],[right,back],[right,front],[left,front]];
    for (const [x,z,dx,dz] of edges) {
      const inside=([u,v])=>((u-x)*dx+(v-z)*dz)*sign-margin;
      const polygon=[];
      let a=ring[ring.length-1], da=inside(a);
      for (const b of ring) {
        const db=inside(b);
        if ((da<0)!==(db<0)) {
          const t=da/(da-db);
          polygon.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
        }
        if (db>=0) polygon.push(b);
        a=b;da=db;
      }
      if (polygon.length<3) return;
      ring=polygon;
    }
    return ring;
  }
  let low=1.65, high=Math.min(right-left,front-back)/2;
  let best=inset(low);
  if (!best) return;
  for (let i=0;i<5;i++) {
    const mid=(low+high)/2, candidate=inset(mid);
    if (candidate) {low=mid;best=candidate;}
    else high=mid;
  }
  const x=best.reduce((s,p)=>s+p[0],0)/best.length;
  const z=best.reduce((s,p)=>s+p[1],0)/best.length;
  // Reject crossed rings and very shallow fans. One winding gives exactly
  // one face above each point, even around the return of a re-entrant edge.
  let angle=0;
  for (let i=0;i<count;i++) {
    const [ax,az,nx,nz]=edges[i], [bx,bz]=ring[(i+1)%count];
    const depth=sign*((x-ax)*nx+(z-az)*nz);
    if (depth>low*3.6 || Math.hypot(x-ax,z-az)>low*5.7) return;
    angle+=Math.atan2(Math.abs((ax-x)*(bz-z)-(az-z)*(bx-x)),(ax-x)*(bx-x)+(az-z)*(bz-z));
  }
  if (Math.abs(angle-2*Math.PI)>1e-5) return;
  return {x,z,run:low};
}
