import {Box3,MathUtils} from 'three';
import {CITY_GRID,cityHeightField} from '../tirana-east/cityTerrain.mjs';

// Elevations in a CityRelief triangle are bounded by the neighbouring
// grid samples. Include both outer rows, even on a narrow footprint.
// This is absolute altitude. The camera datum belongs in the frustum.
export function liftBounds(box:Box3){
  const g=CITY_GRID, field=cityHeightField();
  const x0=MathUtils.clamp(Math.floor((box.min.x-g.x)/g.step),0,g.nx-1);
  const x1=MathUtils.clamp(Math.ceil((box.max.x-g.x)/g.step),0,g.nx-1);
  const z0=MathUtils.clamp(Math.floor((box.min.z-g.z)/g.step),0,g.nz-1);
  const z1=MathUtils.clamp(Math.ceil((box.max.z-g.z)/g.step),0,g.nz-1);
  let lo=Infinity,hi=-Infinity;
  for(let r=z0;r<=z1;r++)for(let c=x0;c<=x1;c++){
    const y=field[r*g.nx+c];
    lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  box.min.y+=lo;
  box.max.y+=hi;
  return box;
}
