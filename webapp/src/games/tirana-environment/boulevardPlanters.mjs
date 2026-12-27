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

// Extend the two Dajti anchors on their existing ten-metre grid. Sample the
// outside edge of each carriageway, never the centre reservation. If a row
// is obstructed leave a gap rather than shifting the next pot into traffic.
export function boulevardSquares(roads,cycles,blocked=()=>false){
  const name='Bulevardi Dëshmorët e Kombit';
  const lanes=roads.filter(r=>r.name===name&&!r.walk&&Math.abs(r.a[1]-r.b[1])>.01);
  if(!lanes.length)return [];
  const near=r=>Math.min(r.a[0],r.b[0])<265&&Math.max(r.a[0],r.b[0])>-45&&
    Math.max(r.a[1],r.b[1])>50&&Math.min(r.a[1],r.b[1])<1050;
  const paths=roads.filter(near),tracks=cycles.filter(near),result=[];
  for(let z=96;z<=1006;z+=10){
    if(z>370&&z<454)continue; // clear both bridge approaches over Lana
    const row=lanes.filter(r=>Math.min(r.a[1],r.b[1])<=z&&Math.max(r.a[1],r.b[1])>z)
      .map(r=>({...r,slope:(r.b[0]-r.a[0])/(r.b[1]-r.a[1])}))
      .map(r=>({...r,x:r.a[0]+(z-r.a[1])*r.slope})).sort((a,b)=>a.x-b.x);
    if(!row.length)continue;
    for(const side of [-1,1]){
      if(side===1&&(z===316||z===326))continue;
      const lane=side===1?row.at(-1):row[0];
      if(lane.bridge||Math.abs(lane.slope)>.55)continue;
      const norm=Math.hypot(1,lane.slope), ux=lane.slope/norm, uz=1/norm;
      // On several east stretches the mapped cycle path touches the lane.
      // Stay on its far side, retaining the same row spacing on both banks.
      const setback=side<0||z<176 ? .8 : z<370 ? 5.68 : z<706 ? 2.88 : z<880 ? .76 : 4.48;
      const x=lane.x+side*(lane.w/2+setback)*norm;
      if(blocked(x,z,.64))continue;
      const clear=(segments,cycle)=>segments.every(r=>{
        if(Math.abs(r.a[1]-z)>12&&Math.abs(r.b[1]-z)>12&&(r.a[1]-z)*(r.b[1]-z)>0)return true;
        const gap=distance(x,z,r.a,r.b)-(cycle?r.width:r.w)/2;
        if(gap>2.5)return true;
        if(!cycle&&!r.walk&&r.name!==name)return false;
        if(gap<.46)return false;
        return [-.39,.39].every(u=>[-.39,.39].every(v=>
          distance(x+u*ux+v*uz,z+u*uz-v*ux,r.a,r.b)>=(cycle?r.width:r.w)/2+(cycle ? .10 : r.walk ? .025 : .31)));
      });
      if(clear(paths,false)&&clear(tracks,true)){
        result.push({id:'deshmoret-'+(side>0?'east':'west')+'-square-'+z,x,z,yaw:Math.atan2(-uz,ux),square:true});
      }
    }
  }
  return result;
}
