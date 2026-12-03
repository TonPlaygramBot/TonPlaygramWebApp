// Street View was used for visual checking only. The pale rectangular vessels
// are an original model. Positions are representative offsets in a mapped curb
// strip, not a survey of current pots, floral species, or exact spacings.
export const BOULEVARD_PLANTER_REFERENCE = Object.freeze({
  captured: '2026-07',
  panorama: '5UwsoA8xqX5lqnwpuMJhjw',
  locality: 'Dëshmorët e Kombit, east curb between Rinia and Lana',
  length: 1.42,
  depth: .52,
  height: .51,
  cycleway: 'way/1198776208'
});

function distance(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}

export function boulevardPlanterPlacements(roads, cycles, blocked=()=>false) {
  const boulevard=roads.find(r=>r.name==='Bulevardi Dëshmorët e Kombit'&&!r.walk&&
    Math.min(r.a[1],r.b[1])<276&&Math.max(r.a[1],r.b[1])>336&&
    r.a[0]>40&&r.b[0]>40);
  const cycle=cycles.find(r=>r.way===BOULEVARD_PLANTER_REFERENCE.cycleway&&
    Math.min(r.a[1],r.b[1])<276&&Math.max(r.a[1],r.b[1])>336);
  if (!boulevard||!cycle) return [];
  const dx=boulevard.b[0]-boulevard.a[0],dz=boulevard.b[1]-boulevard.a[1];
  const len=Math.hypot(dx,dz),sign=Math.sign(dz);
  const ux=sign*dx/len,uz=sign*dz/len;
  // Check the entire footprint against all path types. The surrounding
  // authoring tolerance can use at most 25 cm of the modeled 3 m path edge.
  const targets=[316,326];
  const nearby=roads.filter(r=>Math.max(r.a[0],r.b[0])>=48&&Math.min(r.a[0],r.b[0])<=85&&
    Math.max(r.a[1],r.b[1])>=306&&Math.min(r.a[1],r.b[1])<=336);
  const {length,depth}=BOULEVARD_PLANTER_REFERENCE;
  return targets.flatMap((z,i)=>{
    const along=boulevard.a[0]+(z-boulevard.a[1])*dx/dz;
    const x=along+7.2;
    if(blocked(x,z,Math.hypot(length,depth)/2+.15))return [];
    const fits=[-.5,0,.5].every(u=>[-.5,0,.5].every(v=>{
      const px=x+u*length*ux+v*depth*uz,pz=z+u*length*uz-v*depth*ux;
      return nearby.every(r=>distance(px,pz,r.a,r.b)>=r.w/2+(r.walk?-.25:.3))&&
        cycles.every(r=>distance(px,pz,r.a,r.b)>r.width/2+.1);
    }));
    return fits?[{id:'deshmoret-east-pot-'+(i+1),x,z,yaw:Math.atan2(-uz,ux)}]:[];
  });
}
