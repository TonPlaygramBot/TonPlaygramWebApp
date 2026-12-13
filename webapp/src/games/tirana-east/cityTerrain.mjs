import { URBAN_ELEVATION as source, urbanElevation } from './urbanElevation.mjs';

// The DEM is a 30 m surface model. A positive, separable cubic B-spline
// suppresses creases at pixel boundaries without overshooting a ridge. The
// half-step lattice is for tessellation, not a claim of 15 m source accuracy.
export const CITY_GRID = Object.freeze({
  x: source.x, z: source.z, step: source.step/2, nx: source.nx*2-1, nz: source.nz*2-1
});
const {x:x0,z:z0,nx,nz,step}=CITY_GRID;
let field;
function refine(src,start,stride,count,i) {
  const n=i>>1,k=start+n*stride;
  const a=src[i<2?start:k-stride], b=src[k];
  const c=src[k+(n+1<count?stride:0)];
  if(!(i&1))return (a+4*b+c)/6;
  const d=src[k+(n+2<count?2:1)*stride];
  return (a+23*(b+c)+d)/48;
}
export function cityHeightField(){
  if(field)return field;
  const row=new Float32Array(source.nx), lines=new Float32Array(nx*source.nz);
  for(let j=0;j<source.nz;j++){
    for(let i=0;i<source.nx;i++)row[i]=urbanElevation(x0+i*source.step,z0+j*source.step);
    for(let i=0;i<nx;i++)lines[j*nx+i]=refine(row,0,1,source.nx,i);
  }
  field=new Float32Array(nx*nz);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)field[j*nx+i]=refine(lines,i,nx,source.nz,j);
  return field;
}

// Match the exact NE–SW diagonal of the ground mesh and the vertex shader.
// x increases east, z increases south. y remains metres above local datum.
export function cityAltitude(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return NaN;
  const u=Math.min(nx-1,Math.max(0,(x-x0)/step)),v=Math.min(nz-1,Math.max(0,(z-z0)/step));
  const i=Math.min(nx-2,Math.floor(u)),j=Math.min(nz-2,Math.floor(v));
  const k=j*nx+i,t=u-i,s=v-j,h=cityHeightField();
  return t+s<=1 ? h[k]+(h[k+1]-h[k])*t+(h[k+nx]-h[k])*s
    : h[k+nx+1]+(h[k+nx]-h[k+nx+1])*(1-t)+(h[k+1]-h[k+nx+1])*(1-s);
}
export function streetGrade(x,z,dx,dz){
  const length=Math.hypot(dx,dz);
  if(!length||!Number.isFinite(length))return 0;
  const a=dx*5/length,b=dz*5/length;
  return (cityAltitude(x+a,z+b)-cityAltitude(x-a,z-b))/10;
}

// Along the vehicle's forward axis, not its velocity. Reverse therefore
// responds to the same slope with the opposite change of speed. Low-speed
// hold avoids creeping at parked spawns. Cap very steep DSM pixels where
// the source may include a terrace, structure or the side of a retaining wall.
export function gradeAcceleration(x,z,dx,dz,speed){
  if(!(Math.abs(speed)>.5)||!Number.isFinite(x)||!Number.isFinite(z))return 0;
  const grade=Math.max(-.22,Math.min(.22,streetGrade(x,z,dx,dz)));
  return -9.81*grade/Math.hypot(1,grade)*Math.min(1,(Math.abs(speed)-.5)/3);
}
