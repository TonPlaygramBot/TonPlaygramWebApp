import {MathUtils, type Matrix4, type Vector3} from 'three';

// Heights and lane widths in metres on the normalized Turi rig.
const touchdown=.069, release=.074, clear=.135, maxCorrection=.095;

// Side steps shorten the walk clip nonlinearly to keep the boots apart.
// Hold the toe in city space through that compressed part of the stride.
// The playable model and street frames have unit scale and turn about Y.
export function createTuriFootPlant() {
  let planted=false, worldX=0, worldZ=0, dx=0, dz=0;
  function reset(){
    planted=false;
    dx=dz=0;
  }
  function place(m:Matrix4['elements'], ankle:Vector3, toeOffset:Vector3, sign:number, side:number){
    const weight=MathUtils.smoothstep(Math.abs(side),.15,.65);
    const height=ankle.y+toeOffset.y;
    if(!weight || height>=clear)return reset();
    if(height<=(planted ? release : touchdown)){
      const x=ankle.x+toeOffset.x, z=ankle.z+toeOffset.z;
      if(!planted){
        planted=true;
        worldX=m[12]+m[0]*x+m[8]*z;
        worldZ=m[14]+m[2]*x+m[10]*z;
      }
      const tx=worldX-m[12], tz=worldZ-m[14];
      dx=m[0]*tx+m[2]*tz-x;
      dz=m[8]*tx+m[10]*tz-z;
      // Never drag a foot across the other boot or stretch through a sprint.
      const scale=maxCorrection/Math.max(maxCorrection,Math.hypot(dx,dz));
      dx*=scale;
      dz*=scale;
    }else planted=false;
    // Let the clip carry the foot into its swing as it leaves the ground.
    const blend=weight*(1-MathUtils.smoothstep(height,release,clear));
    const lane=MathUtils.clamp(sign*(ankle.x+dx),.055,.51);
    ankle.x=MathUtils.lerp(ankle.x,sign*lane,blend);
    ankle.z+=dz*blend;
  }
  return {reset,place};
}
