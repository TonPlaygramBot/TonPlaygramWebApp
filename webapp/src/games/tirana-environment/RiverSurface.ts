import * as T from 'three';
import {offsetRiver, riverStations, type WaterPath} from './riverGeometry';
import {channelWaterMargin} from './riverShapeCore.mjs';

/** Ordered strip UVs and a local tangent follow the original miters through
 * the bends. No reflection camera, extra textures or displacement. */
export function flowSurface(path: WaterPath, water: number, bed: number, shoulder: number, origin: number) {
  const half = path.width/2+channelWaterMargin(water,bed,shoulder);
  const sides = [offsetRiver(path.line,-half),offsetRiver(path.line,half)];
  const geometry = new T.BufferGeometry();
  const positions:number[] = [], indices:number[] = [], flow:number[] = [],axes:number[]=[];
  for(const {i,t,distance} of riverStations(path,origin)){
    const n=positions.length/3;
    for(let j=0;j<2;j++){
      const a=sides[j][i-1],b=sides[j][i];
      positions.push(a[0]+t*(b[0]-a[0]),water,a[1]+t*(b[1]-a[1]));
      flow.push(j*2-1,distance,path.lana?1:0);
    }
    const dx=positions[3*n+3]-positions[3*n],dz=positions[3*n+5]-positions[3*n+2];
    const scale=1/(Math.hypot(dx,dz)||1);
    axes.push(-dz*scale,dx*scale,-dz*scale,dx*scale);
    if(n)indices.push(n-2,n,n-1,n-1,n,n+1);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('riverFlow',new T.Float32BufferAttribute(flow,3));
  geometry.setAttribute('riverAxis',new T.Float32BufferAttribute(axes,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRiverWater(time:{value:number}) {
  const water = new T.MeshPhysicalMaterial({color:0x607b70,roughness:.27,metalness:.025,clearcoat:.48,clearcoatRoughness:.24,envMapIntensity:.92});
  water.name='Lana flowing water';
  water.customProgramCacheKey=()=> 'tirana-lined-river-flow-v2';
  water.onBeforeCompile=shader=>{
    shader.uniforms.riverTime=time;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec3 riverFlow; attribute vec2 riverAxis; varying vec3 vRiverFlow; varying vec4 vRiverPoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvRiverFlow=riverFlow; vRiverPoint=vec4(position.xz,riverAxis);');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float riverTime; varying vec3 vRiverFlow; varying vec4 vRiverPoint;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float acrossRiver = vRiverFlow.x;
        float shore = smoothstep(.61,.995,abs(acrossRiver));
        float current = vRiverFlow.y-riverTime*.66;
        float deltaRiver = max(fwidth(vRiverFlow.y),fwidth(acrossRiver)*5.);
        float rippleLOD = 1.-smoothstep(.075,.34,deltaRiver);
        float pools = sin(current*.33+acrossRiver*6.0)*sin(current*.14-acrossRiver*8.5);
        float seams = sin(dot(vRiverPoint.xy,vec2(.163,.211)));
        float eddy = sin(current*2.1+acrossRiver*20.0+pools*.45);
        float fineWave = sin(current*5.6-acrossRiver*11.0+seams*.55)*rippleLOD;
        float thread = 1.-smoothstep(.025,.128,abs(eddy+.55*fineWave));
        float flecks = thread*smoothstep(.39,.86,pools+.28*seams)*rippleLOD;
        vec3 edgeTint=mix(vec3(1.),vec3(1.31,1.07,.82),shore*vRiverFlow.z);
        diffuseColor.rgb*=edgeTint*(.93+.082*pools+.046*eddy+.035*fineWave+.045*seams);
        diffuseColor.rgb+=vec3(.135,.157,.148)*flecks*shore;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=.057*shore+.046*pools+.034*(1.-rippleLOD);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // Orient wave slopes in world space. Turning the camera must not
        // pin ripples to the screen, including under CityRelief's gradient.
        vec2 alongWater=vRiverPoint.zw;
        vec2 slopeWater=alongWater*(eddy*.044+fineWave*.023)+vec2(alongWater.y,-alongWater.x)*(.042*pools-.015*fineWave);
        normal=normalize(normal+mat3(viewMatrix)*vec3(slopeWater.x,0.,slopeWater.y)*(1.-shore*.31));`);
  };
  return water;
}

export function styleRiverLiner(liner:T.MeshStandardMaterial) {
  liner.customProgramCacheKey=()=> 'tirana-lined-river-shore-v2';
  liner.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float linerWaterLevel; varying vec4 vLinerDetail;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLinerDetail=vec4(uv*2.5,position.y-linerWaterLevel,linerWaterLevel);');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec4 vLinerDetail;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float station=vLinerDetail.x;
        float brokenEdge=.061*sin(station*.75)+.034*sin(station*3.16);
        float tide=vLinerDetail.z+brokenEdge;
        float dampness=1.-smoothstep(.04,.43,tide);
        float mineral=smoothstep(.14,.24,tide)*(1.-smoothstep(.28,.39,tide));
        float laneAA=clamp(fwidth(station),.001,.2);
        float seamDist=abs(fract(station/2.75+.5)-.5)*2.75;
        float fineJoint=1.-smoothstep(.004,.017+laneAA,seamDist);
        float edgeLight=1.-smoothstep(.006,.019+laneAA,abs(seamDist-.026));
        float fadeJoint=1.-smoothstep(.026,.18,laneAA);
        float panelShade=fract(floor(station/2.75)*.38197)-.5;
        float streak=(1.-smoothstep(.014,.23+laneAA,seamDist))*(1.-smoothstep(.1,1.15,tide));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.49,.60,.43),dampness*.82);
        diffuseColor.rgb*=1.+mineral*.136;
        if(vLinerDetail.w < -2.){
          diffuseColor.rgb*=1.+panelShade*.124-streak*.22+fadeJoint*(.18*edgeLight-.61*fineJoint);
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.47,dampness*.68);`);
  };
}
