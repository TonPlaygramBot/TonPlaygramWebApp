import * as T from 'three';

// This extension is shared by the colour and shadow passes. The welded
// stretcher, top rail and seat stay fixed. Each foot plate moves as a whole.
export function supportShader(source:string){
  return 'attribute vec4 benchDrop;\nattribute float benchFinish;\n'+source.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    if(benchFinish<.5 && position.y<.39 && abs(position.z)>.04){
      vec2 row = position.z<0. ? benchDrop.xy : benchDrop.zw;
      transformed.y += (position.x<0. ? row.x : row.y)*clamp((.39-position.y)/.346,0.,1.);
    }
  `);
}

// Surface classes are explicit and travel with the merged seat geometry.
// The grain follows the board rather than the camera or the road, and
// fine details fade before reaching sub-pixel size on the racing camera.
export function benchSurface(){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
  material.customProgramCacheKey=()=> 'tirana-bench-surface-v1';
  material.onBeforeCompile=shader=>{
    const io='varying vec4 vSeat; varying float vSeatSeed;\n';
    shader.vertexShader=io+supportShader(shader.vertexShader).replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vSeat=vec4(position,benchFinish);
      vSeatSeed=fract(dot(instanceMatrix[3].xz,vec2(.217,.137)));
    `);
    shader.fragmentShader=io+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vSeat.xyz;
      vec3 span=fwidth(p);
      float pixel=max(span.x,max(span.y,span.z));
      float nearBench=1.-smoothstep(.002,.022,pixel);
      float broad=1.-smoothstep(.016,.06,pixel);
      float grain=.0;
      float coat=.46,metal=.38;
      if(vSeat.w>1.5 && vSeat.w<2.5){
        coat=.64;metal=0.;
        if(broad>0.){
          // Veins in a single block, mineral flecks at close range only.
          vec2 q=vec2(p.x+.36*p.z,p.y+.76*p.z)+vSeatSeed;
          float vein=13.*q.x+19.*q.y+sin(q.x*23.)+.7*sin(q.y*39.);
          vein+=.44*sin(dot(q,vec2(39.,28.)))+.12*sin(dot(q,vec2(101.,127.)));
          float band=smoothstep(.72,1.,sin(vein));
          if(nearBench>0.){
            vec3 cell=fract(floor(q.xyx*vec3(265.,265.,158.))*.1031);
            cell+=dot(cell,cell.yzx+33.33);
            float fleck=fract((cell.x+cell.y)*cell.z);
            grain=.19*(fleck-.5)-.042*band;
          }
          diffuseColor.rgb*=1.+grain*nearBench-.048*band*broad;
        }
      }else if(vSeat.w>.5 && vSeat.w<1.5){
        coat=.59;metal=0.;
        if(broad>0.){
          // Long grain, with gentle colour changes from one slat to the next.
          float u=p.x+vSeatSeed;
          float t=p.y+p.z+.4*vSeatSeed;
          float ribbon=sin(51.*t+3.*u+.42*sin(7.*u));
          if(nearBench>0.){
            float thread=399.*t+4.*ribbon+.7*sin(21.*u+7.*t);
            grain=.091*sin(thread)+.064*sin(1.93*thread)+.052*sin(3.7*thread);
          }
          diffuseColor.rgb*=1.+nearBench*grain+.064*ribbon*broad;
        }
      }else if(vSeat.w>2.5){
        coat=.33;metal=.58;
      }
      // The pair of countersunk screws follow the scaled cross rails.
      if(nearBench>0. && (abs(vSeat.w-1.)<.5 || vSeat.w>2.5) && p.y>.477 && p.y<.48){
        float pitch=vSeat.w<1.5 ? .11 : .06875;
        vec2 d=vec2(abs(p.x)-.615,mod(p.z+.275,pitch)-.5*pitch);
        float screw=(1.-smoothstep(.007,.009+pixel,length(d)))*nearBench;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.27,.23)*(.91+30.*d.y),screw);
        coat=mix(coat,.26,screw);metal=mix(metal,.68,screw);
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(coat+nearBench*grain,.24,.94);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=metal;
    `);
  };
  return material;
}

export function benchDepth(){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.customProgramCacheKey=()=>'tirana-bench-support-depth-v1';
  depth.onBeforeCompile=shader=>{shader.vertexShader=supportShader(shader.vertexShader);};
  return depth;
}
