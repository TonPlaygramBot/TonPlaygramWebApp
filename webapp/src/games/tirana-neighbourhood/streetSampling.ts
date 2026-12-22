import * as T from 'three';

// Local X/Z stays in metres. Elevation is applied by the scene shader,
// so the same geometry still has the authored Y offset in a flat host.
export const STREET_EDGE = 8;
const CROSS_STEP = 6;
const PAVING_GRID = 5.5; // a grid-cell diagonal is shorter than STREET_EDGE
type Projection = { x:number; z:number; bias:number };
type Strip = { positions:number[]; styles:number[]; indices:number[] };
const distance = (a:number[], b:number[]) => Math.hypot(a[0]-b[0],a[1]-b[1]);

/** Interpolate between the two long edges of the actual four-corner ring.
 * A uniform split of both original triangles would cost O(length²) even
 * on a thin path. Share vertices inside each strip, never across styles. */
export function appendStreetStrip(
  out:Strip, ring:number[][], width:number, y:number, style:number, projection?:Projection, edgeLimit=STREET_EDGE
) {
  const [a,b,c,d] = ring;
  const length = Math.max(distance(a,b),distance(d,c));
  const cap = Math.max(distance(a,d),distance(b,c));
  // Budget the skewed ends across the road. Along it, choose the shorter
  // diagonal of each quad instead of subdividing for the worst-case skew.
  const across = Math.min(16,Math.ceil(cap/CROSS_STEP));
  const step = Math.sqrt(Math.max(0,edgeLimit**2-(width/across)**2));
  // Bound a malformed source to 256 quads. The measured network needs
  // fewer than 200 for even its longest/widest individual road strip.
  const along = Math.min(Math.floor(256/across),Math.ceil(length/Math.max(1,step)));
  const stride = along+1;
  // The long edges are parallel. The sign of the midpoint's longitudinal
  // shift selects the shorter diagonal and is the same for every row.
  const ux=b[0]-a[0],uz=b[1]-a[1];
  const start=(d[0]-a[0])*ux+(d[1]-a[1])*uz;
  const end=(c[0]-b[0])*ux+(c[1]-b[1])*uz;
  const change=(end-start)/along;
  for(let k=0;k<=across;k++) {
    const t = k/across;
    const x0 = a[0]+t*(d[0]-a[0]), z0 = a[1]+t*(d[1]-a[1]);
    const dx = b[0]+t*(c[0]-b[0])-x0, dz = b[1]+t*(c[1]-b[1])-z0;
    for(let j=0;j<=along;j++) {
      const x = x0+dx*(j/along), z = z0+dz*(j/along);
      const edge = projection ? Math.max(-1,Math.min(1,x*projection.x+z*projection.z+projection.bias)) : 0;
      const i = out.positions.length/3;
      out.positions.push(x,y,z);
      out.styles.push(style,Math.round(127+edge*127));
      if(k && j) {
        if(start+(j-.5)*change>1e-8)out.indices.push(i-stride-1,i-stride,i-1,i-stride,i,i-1);
        else out.indices.push(i-stride-1,i-stride,i,i-stride-1,i,i-1);
      }
    }
  }
}

/** Thin clip fragments can collapse or reverse when the world coordinates
 * round to Float32. Cull only faces the front-sided asphalt cannot show.
 * Keep the analytical geometry and the previous strips in this batch intact. */
export function compactStreetIndices({indices,positions}:Strip,first:number){
  let write=first;
  for(let i=first;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const x=Math.fround(positions[a]),z=Math.fround(positions[a+2]);
    const bx=Math.fround(positions[b])-x,bz=Math.fround(positions[b+2])-z;
    const cx=Math.fround(positions[c])-x,cz=Math.fround(positions[c+2])-z;
    if(bx*cz>=bz*cx)continue;
    if(write<i){indices[write]=indices[i];indices[write+1]=indices[i+1];indices[write+2]=indices[i+2];}
    write+=3;
  }
  indices.length=write;
}

// Aprons can be concave and contain holes after clipping. Split each
// already-cleared triangle at the same world grid lines. Both neighbouring
// triangles then agree on every inserted edge point, including at cell seams.
function tile(poly:number[][], axis:number, out:number[], y:number) {
  for(;axis<2;axis++){
    let lo=Infinity,hi=-Infinity;
    for(const p of poly){lo=Math.min(lo,p[axis]);hi=Math.max(hi,p[axis]);}
    const line=Math.round((lo+hi)*.5/PAVING_GRID)*PAVING_GRID;
    if(line<=lo || line>=hi)continue;
    const lower:number[][]=[],upper:number[][]=[];
    let a=poly[poly.length-1];
    for(const b of poly){
      if((a[axis]-line)*(b[axis]-line)<0){
        const t=(line-a[axis])/(b[axis]-a[axis]);
        const other=a[1-axis]+(b[1-axis]-a[1-axis])*t;
        const cut=axis ? [other,line] : [line,other];
        lower.push(cut);upper.push(cut);
      }
      if(b[axis]<=line)lower.push(b);
      if(b[axis]>=line)upper.push(b);
      a=b;
    }
    tile(lower,axis,out,y);
    tile(upper,axis,out,y);
    return;
  }
  for(let i=2;i<poly.length;i++){
    out.push(poly[0][0],y,poly[0][1],poly[i-1][0],y,poly[i-1][1],poly[i][0],y,poly[i][1]);
  }
}

/** Only for a flat, non-indexed apron, before material/kerb alignment. */
export function samplePaving(geometry:T.BufferGeometry, repeat:number) {
  const pos=geometry.getAttribute('position');
  if(!pos?.count)return;
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox!;
  if(Math.hypot(max.x-min.x,max.z-min.z)<=STREET_EDGE)return;
  const points:number[]=[];
  const point=(i:number)=>[pos.getX(i),pos.getZ(i)];
  for(let i=0;i<pos.count;i+=3)tile([point(i),point(i+1),point(i+2)],0,points,pos.getY(i));
  const normals=new Float32Array(points.length),uv=new Float32Array(points.length/3*2);
  for(let i=0;i<points.length/3;i++){
    normals[3*i+1]=1;
    uv[2*i]=points[3*i]/repeat;
    uv[2*i+1]=points[3*i+2]/repeat;
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
}
