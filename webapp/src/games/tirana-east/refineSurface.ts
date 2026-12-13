import * as T from 'three';

// The shader moves vertices, not fragments. Split only long edges of
// already-triangulated geometry so clipping holes, seam UVs, folded race
// joins and river-flow phase survive unchanged. Existing terrain offsets
// are interpolated; no world elevation is baked into the source geometry.
const MAX_INSERTIONS = 65536;

export function refineSurface(geometry:T.BufferGeometry, spacing=15) {
  const p=geometry.getAttribute('position');
  if(!p || !p.count || !Number.isFinite(spacing) || spacing<=0)return geometry;
  const source=geometry.index?.array;
  const count=source?.length??p.count;
  const original=p.count;
  const cuts=new Map<number,number>();
  const x:number[]=[],z:number[]=[],parents:number[]=[],indices:number[]=[];
  const px=(v:number)=>v<original?p.getX(v):x[v-original];
  const pz=(v:number)=>v<original?p.getZ(v):z[v-original];
  const distance=(a:number,b:number)=>(px(a)-px(b))**2+(pz(a)-pz(b))**2;
  let limit=spacing*spacing;

  // Always bisect the longest edge. Adjacent faces split a shared
  // edge at the same points, regardless of their winding. An index
  // identifies a particular UV/normal seam, not just a world point.
  function split(a:number,b:number,c:number,depth=0):boolean {
    const ab=distance(a,b),bc=distance(b,c),ca=distance(c,a);
    const longest=Math.max(ab,bc,ca);
    if(!Number.isFinite(longest)||depth>36)return false;
    if(longest<=limit){
      indices.push(a,b,c);
      return true;
    }
    if(longest===bc){const v=a;a=b;b=c;c=v;}
    else if(longest===ca){const v=c;c=b;b=a;a=v;}
    const key=Math.min(a,b)*(original+MAX_INSERTIONS)+Math.max(a,b);
    let mid=cuts.get(key);
    if(mid===undefined){
      if(x.length>=MAX_INSERTIONS)return false;
      mid=original+x.length;
      x.push((px(a)+px(b))*.5);
      z.push((pz(a)+pz(b))*.5);
      parents.push(a,b);
      cuts.set(key,mid);
    }
    return split(a,mid,c,depth+1)&&split(mid,b,c,depth+1);
  }

  // A single very large source gets one coarser, coherent sampling
  // density. Never leave a partially subdivided boundary at the cap.
  for(let attempt=0;attempt<4;attempt++,limit*=4){
    cuts.clear();x.length=z.length=parents.length=indices.length=0;
    let i=0;
    for(;i<count;i+=3){
      if(!split(source?.[i]??i,source?.[i+1]??i+1,source?.[i+2]??i+2))break;
    }
    if(i<count)continue;
    if(!x.length)return geometry;
    for(const [name,attribute] of Object.entries(geometry.attributes)){
      const n=attribute.itemSize;
      const data=new Float32Array((original+x.length)*n);
      data.set(attribute.array);
      for(let k=0;k<x.length;k++){
        const a=parents[2*k]*n,b=parents[2*k+1]*n,at=(original+k)*n;
        for(let j=0;j<n;j++)data[at+j]=(data[a+j]+data[b+j])*.5;
      }
      // raceWear is signed bytes at the source. Fractional values
      // between the two sides require floats after interpolation.
      geometry.setAttribute(name,new T.BufferAttribute(data,n));
    }
    geometry.setIndex(indices);
    return geometry;
  }
  return geometry;
}
