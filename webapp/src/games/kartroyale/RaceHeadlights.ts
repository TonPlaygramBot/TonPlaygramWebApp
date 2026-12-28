import { Vector2, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import type { Racer } from './simulation.mjs';

// One projection shared by paint/asphalt and wet contact particles. It runs
// in world XZ, unaffected by the terrain's observer-relative vertical datum.
export const roadLampGLSL = `
uniform vec4 rrLamp;
uniform vec2 rrRange;
float rrLampWeight(vec2 point) {
  vec2 delta = point - rrLamp.xy;
  float ahead = dot(delta,rrLamp.zw);
  if (ahead <= .8 || ahead >= rrRange.x) return 0.;
  float side = abs(dot(delta,vec2(rrLamp.w,-rrLamp.z)));
  float spread = .43 + .19 * ahead;
  float feather = 1. - smoothstep(.06,spread,abs(side - .46));
  return feather * smoothstep(.8,2.6,ahead) * (1. - smoothstep(rrRange.x*.54,rrRange.x,ahead));
}`;

type Distance = (x:number,z:number)=>number;
export class RaceHeadlights {
  readonly lamp = {value:new Vector4()};
  readonly range = {value:new Vector2()};
  private until = 0;
  private clear = 0;
  private x = Infinity;
  private z = Infinity;
  private yaw = Infinity;
  constructor(private night:boolean, private edge:Distance, private building:Distance) {}
  bind(shader:Pick<WebGLProgramParametersWithUniforms,'uniforms'|'fragmentShader'>) {
    shader.uniforms.rrLamp=this.lamp;
    shader.uniforms.rrRange=this.range;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+roadLampGLSL)
      .replace('#include <opaque_fragment>',`
        float frontLight = rrLampWeight(vRaceAsphalt.xy);
        outgoingLight += vec3(1.,.91,.74) * (diffuseColor.rgb+.032) * frontLight * rrRange.y;
        #include <opaque_fragment>`);
  }
  update(driver:Racer|undefined, rivals:readonly Racer[], time:number, enabled:boolean) {
    if(!driver || !enabled || driver.airborne || driver.retired || driver.disconnected || driver.rollTime>0){
      this.range.value.set(0,0);
      this.clear=0;
      return;
    }
    const {x,z,yaw}=driver, sx=Math.sin(yaw), cz=Math.cos(yaw);
    this.lamp.value.set(x,z,sx,cz);
    // No scene traversal or shadow camera. Recheck the mapped road and
    // building silhouettes at 10 Hz, also invalidating on resets or a turn.
    if(!this.clear || time>=this.until || time<this.until-.101 ||
        Math.abs(yaw-this.yaw)>.12 || (x-this.x)**2+(z-this.z)**2>16) {
      this.until=time+.1;this.x=x;this.z=z;this.yaw=yaw;
      this.clear=this.night?15:11;
      for(let d=1.5;d<this.clear;d+=1.5) {
        const px=x+sx*d,pz=z+cz*d;
        if(this.edge(px,pz)>0 || this.building(px,pz)<.85){this.clear=d;break;}
      }
    }
    let end=this.clear;
    for(const rival of rivals) {
      if(rival.id===driver.id || rival.retired || rival.disconnected || rival.airborne)continue;
      const dx=rival.x-x,dz=rival.z-z, forward=sx*dx+cz*dz;
      if(forward>0 && forward<end+1 && Math.abs(cz*dx-sx*dz)<(rival.bodyWidth||1.45)*.5)
        end=Math.min(end,forward-(rival.bodyLength||2)*.4);
    }
    this.range.value.set(Math.max(0,end),this.night?1.28:.44);
  }
}
