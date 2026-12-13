import {TRAVEL_BOUNDS,elevation} from '../tirana-east/terrainCore.mjs';
import {TERRAIN} from '../tirana-east/terrainData.mjs';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';

// Nested rectangular loops fit the archived region exactly. Every road and
// game camera lies inside the inner loop. No extrapolated DEM beyond the tile.
const region=TERRAIN.grids[0];
const extent=[region.x,region.z,region.x+(region.nx-1)*region.step,region.z+(region.nz-1)*region.step];
export const HORIZON_MARGIN=300;
const inner=TRAVEL_BOUNDS.map((v,i)=>v+(i<2?-HORIZON_MARGIN:HORIZON_MARGIN));
const across=96,along=144,steps=44;
const width=2*(across+along);

export function regionalRings() {
  const count=(steps+1)*width;
  const positions=new Float32Array((count+width)*3);
  let p=0;
  for(let ring=0;ring<=steps;ring++){
    // Sample more densely near the foothills. Traverse clockwise on the map.
    const f=ring/steps,t=f*(.47+.53*f);
    const [west,north,east,south]=inner.map((v,i)=>v+(extent[i]-v)*t);
    for(let i=0;i<width;i++){
      let x,z;
      if(i<across) {
        x=west+(east-west)*i/across;z=north;
      } else if(i<across+along) {
        x=east;z=north+(south-north)*(i-across)/along;
      } else if(i<2*across+along) {
        x=east-(east-west)*(i-across-along)/across;z=south;
      } else {
        x=west;z=south-(south-north)*(i-2*across-along)/along;
      }
      // Sample at the exact coordinates stored in the float vertex buffer.
      x=Math.fround(x);z=Math.fround(z);
      positions[p++]=x;
      // The urban height field extends through this first loop.
      positions[p++]=ring===0?cityAltitude(x,z):elevation(x,z);
      positions[p++]=z;
    }
  }
  // The lower edge can end above the horizon where a hill runs into
  // the urban cut. Continue it down into the haze using a visual skirt.
  positions.copyWithin(count*3,0,width*3);
  const relief=terrainRelief(positions,count);
  // Both qualities use the same attributes. The low-power range skips every
  // second loop and vertex without reallocating buffers when quality changes.
  const fullCount=(steps+1)*width*6;
  const indices=new Uint16Array(fullCount+(steps/2+1)*width*3);
  let n=0;
  for(const stride of [1,2]){
    // Painter order, outer to inner. The horizon never writes street depth.
    for(let r=steps;r>0;r-=stride)for(let i=0;i<width;i+=stride){
      const a=r*width+i,b=r*width+(i+stride)%width,c=a-stride*width,d=b-stride*width;
      indices[n++]=a;indices[n++]=c;indices[n++]=b;
      indices[n++]=b;indices[n++]=c;indices[n++]=d;
    }
    for(let i=0;i<width;i+=stride){
      const j=(i+stride)%width;
      indices[n++]=i;indices[n++]=count+i;indices[n++]=j;
      indices[n++]=j;indices[n++]=count+i;indices[n++]=count+j;
    }
  }
  return {positions,relief,indices,fullCount};
}

// Cross the two local terrain tangents for slope/aspect. Pack the unit normal
// and ridge/valley curvature into four bytes instead of a second float stream.
function terrainRelief(p,count){
  const data=new Int8Array((count+width)*4);
  for(let i=0;i<count;i++){
    const m=i*3;
    const a=i<width ? m : m-width*3,b=i>=count-width ? m : m+width*3;
    const c=i%width===0 ? m+(width-1)*3 : m-3;
    const d=i%width===width-1 ? m-(width-1)*3 : m+3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[d]-p[c],vy=p[d+1]-p[c+1],vz=p[d+2]-p[c+2];
    const nx=vy*uz-vz*uy,ny=vz*ux-vx*uz,nz=vx*uy-vy*ux;
    const gain=127/Math.sqrt(nx*nx+ny*ny+nz*nz);
    data[4*i]=Math.round(nx*gain);
    data[4*i+1]=Math.round(ny*gain);
    data[4*i+2]=Math.round(nz*gain);
    const bend=4*p[m+1]-(p[a+1]+p[b+1]+p[c+1]+p[d+1]);
    data[4*i+3]=Math.max(-105,Math.min(105,Math.round(bend)));
  }
  for(let i=count;i<count+width;i++)data[4*i+3]=-127;
  return data;
}
