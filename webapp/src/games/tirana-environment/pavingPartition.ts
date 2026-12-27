import {ShapeUtils,Vector2} from 'three';
import {bounds, isConvex, signedArea, subtractConvex, type Polygon} from './roadSurfaceCore.mjs';

// The road mask fragments a strip into mostly convex pieces. Reject disjoint
// pairs before subtraction, otherwise even separate strips get subdivided by
// the infinite extension of every neighbouring edge.
function separated(ring:number[][],other:number[][]) {
  const sign=signedArea(ring)>0?1:-1;
  edges:for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    const dx=(b[0]-a[0])*sign,dz=(b[1]-a[1])*sign;
    // Clipping through a vertex often returns two almost identical points.
    // Neither a zero-length edge nor its rounding noise is a separating axis.
    const scale=Math.abs(dx)+Math.abs(dz);
    if(scale<1e-9)continue;
    for(const p of other)if(dx*(p[1]-a[1])-dz*(p[0]-a[0])>1e-10*scale)continue edges;
    return true;
  }
  return false;
}

const convex=(p:Polygon)=>p.length===1&&isConvex(p[0]);
const valid=(p:Polygon)=>p[0].length>=3&&Math.abs(signedArea(p[0]))>1e-8;
// Paving masks may be concave or contain courtyards. Decompose only
// intersecting non-convex masks, using the same triangulator as ShapeGeometry.
// This also avoids sweep-line failures on coincident edges at junctions.
function parts(polygon:Polygon) {
  if(convex(polygon))return [polygon[0]];
  const rings=polygon.map(r=>r.map(([x,z])=>new Vector2(x,z)));
  const faces=ShapeUtils.triangulateShape(rings[0],rings.slice(1));
  // triangulateShape removes duplicate endpoints in-place.
  const points=rings.flat().map(p=>[p.x,p.y]);
  return faces.map(face=>face.map(i=>points[i])).filter(r=>Math.abs(signedArea(r))>1e-8);
}
type Mask={polygon:Polygon,box:number[],simple:boolean,pieces?:number[][][]};
type Footprint={p:number[][];holes?:Polygon;minHeight?:number;minY?:number};

export class PavingMasks {
  private bins=new Map<number,Mask[]>();
  private *keys([x0,z0,x1,z1]:number[]){
    for(let x=Math.floor(x0/32);x<=Math.floor(x1/32);x++)
      for(let z=Math.floor(z0/32);z<=Math.floor(z1/32);z++)yield 65536*x+z;
  }
  add(polygon:Polygon){
    if(!valid(polygon))return;
    const mask={polygon,box:bounds(polygon[0]),simple:convex(polygon)};
    for(const key of this.keys(mask.box)){
      const bin=this.bins.get(key);
      if(bin)bin.push(mask);else this.bins.set(key,[mask]);
    }
  }
  addBuilding(building:Footprint){
    // Solid ground outlines alone. Upper parts never close passages and a
    // hole in an OSM relation remains available for actual courtyard paving.
    if((building.minHeight??0)>0||(building.minY??0)>0)return;
    this.add([building.p,...(building.holes??[])]);
  }
  private candidates(polygon:Polygon) {
    const box=bounds(polygon[0]),[x,z,X,Z]=box,seen=new Set<Mask>();
    const simple=convex(polygon);
    for(const key of this.keys(box)){
      const bin=this.bins.get(key);
      if(!bin)continue;
      for(const mask of bin){
        const [a,b,A,B]=mask.box;
        if(x>=A||X<=a||z>=B||Z<=b||seen.has(mask))continue;
        if(simple&&separated(polygon[0],mask.polygon[0]))continue;
        if(mask.simple&&separated(mask.polygon[0],polygon[0]))continue;
        seen.add(mask);
      }
    }
    return seen;
  }
  // Return only actual intersecting convex pieces for the indexed asphalt
  // strip cutter. A footprint reaching the protected lane may be a passage
  // or an inconsistent map outline. Leave that entire footprint alone.
  edgeCuts(ring:number[][],t:number) {
    const masks=this.candidates([ring]);
    if(!masks.size)return;
    const inset=(a:number[],b:number[])=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
    const [a,b,c,d]=ring;
    const lane=[inset(a,d),inset(b,c),inset(c,b),inset(d,a)];
    const cuts:Polygon=[];
    const touches=(p:number[][],q:number[][])=>!separated(p,q)&&!separated(q,p);
    for(const mask of masks){
      const faces=mask.pieces??=parts(mask.polygon);
      if(faces.some(face=>touches(lane,face)))continue;
      for(const face of faces)if(touches(ring,face))cuts.push(face);
    }
    return cuts.length?cuts:undefined;
  }
  cut(polygon:Polygon) {
    if(!valid(polygon))return [];
    const masks=this.candidates(polygon);
    if(!masks.size)return [polygon];
    let result=parts(polygon);
    for(const mask of masks){
      for(const ring of mask.pieces??=parts(mask.polygon)){
        result=result.flatMap(part=>separated(part,ring)||separated(ring,part)?[part]:subtractConvex(part,ring));
        if(!result.length)return [];
      }
    }
    return result.map(r=>[r]);
  }
}

// A cell owns each square metre once. Explicit paths keep their documented
// building passages. Raised sidewalks, then mapped paths, then low aprons
// preserve prior visible height and give equal-height faces stable ownership.
export class PavingPartition {
  private occupied=new PavingMasks();
  constructor(private buildings:PavingMasks,private footings?:PavingMasks){}
  claim(polygon:Polygon,walk:boolean) {
    const pieces=walk?[polygon]:this.buildings.cut(polygon),result:Polygon[]=[];
    for(const piece of pieces){
      const free=this.occupied.cut(piece);
      if(!walk&&this.footings){
        for(const part of free)result.push(...this.footings.cut(part));
      }else result.push(...free);
      // Storing the whole donor rather than fragments keeps subsequent
      // junction cuts independent of triangulation and partial overlap.
      this.occupied.add(piece);
    }
    return result;
  }
}
