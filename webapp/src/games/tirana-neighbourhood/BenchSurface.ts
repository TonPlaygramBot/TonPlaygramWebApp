import * as T from 'three';
import {BENCH_WIDTH} from './BenchKits';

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
export const BENCH_SCAN_URL='/assets/tirana-streets/city-realism/bench-cc0-scans-512.png';

/** Optional local scan; defaults to the original procedural material exactly. */
export function benchSurface(scan?:T.Texture){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
  material.customProgramCacheKey=()=> scan ? 'tirana-bench-surface-v3-cc0-scan' : 'tirana-bench-surface-v2-stone';
  material.onBeforeCompile=shader=>{
    const io='varying vec4 vSeat; varying float vSeatSeed;\n';
    shader.vertexShader=io+supportShader(shader.vertexShader).replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vSeat=vec4(position,benchFinish);
      vSeatSeed=fract(dot(instanceMatrix[3].xz,vec2(.217,.137)));
    `);
    if(scan)shader.uniforms.uBenchScan={value:scan};
    shader.fragmentShader=(scan?'uniform sampler2D uBenchScan;\n':'')+io+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vSeat.xyz;
      vec3 span=fwidth(p);
      float pixel=max(span.x,max(span.y,span.z));
      float nearBench=1.-smoothstep(.002,.022,pixel);
      float broad=1.-smoothstep(.016,.06,pixel);
      bool endCut=abs(p.x)>${BENCH_WIDTH/2-.00001};
      float grain=.0;
      float coat=.46,metal=.38;
      if(vSeat.w>1.5 && vSeat.w<2.5){
        coat=.78;metal=0.;
        if(broad>0.){
          // Quiet, natural limestone variation. Keep the existing stone
          // hue and the underlying board/seat geometry.
          vec2 q=vec2(p.x+.36*p.z,p.y+.76*p.z)+vSeatSeed;
          float vein=13.*q.x+19.*q.y+sin(q.x*23.)+.7*sin(q.y*39.);
          vein+=.44*sin(dot(q,vec2(39.,28.)))+.12*sin(dot(q,vec2(101.,127.)));
          float band=smoothstep(.72,1.,sin(vein));
          float weather=sin(dot(q,vec2(2.7,4.1))+sin(q.y*7.))*sin(dot(q,vec2(5.3,-2.5)));
          float medium=1.-smoothstep(.006,.021,pixel);
          float mottle=sin(dot(q,vec2(17.,11.))+sin(q.x*8.))*sin(dot(q,vec2(-7.,19.)));
          if(nearBench>0.){
            // Small mineral pores fade before becoming sub-pixel; use
            // the existing grain budget instead of another texture pass.
            vec2 micro=q*vec2(145.,180.);
            vec3 cell=fract(floor(micro.xyx)*.1031);
            cell+=dot(cell,cell.yzx+33.33);
            float fleck=fract((cell.x+cell.y)*cell.z);
            float poreFade=1.-smoothstep(.25,.75,max(fwidth(micro.x),fwidth(micro.y)));
            float pore=step(.81,fleck)*(1.-smoothstep(.10,.27,length(fract(micro)-.5)))*poreFade;
            grain=(.10*(fleck-.5)-.13*pore)*poreFade;
          }
          diffuseColor.rgb*=1.+grain*nearBench+.055*weather*broad+.036*mottle*medium-.038*band*broad;
        }
      }else if(vSeat.w>.5 && vSeat.w<1.5){
        coat=.59;metal=0.;
        if(broad>0.){
          // Long grain, with gentle colour changes from one slat to the next.
          float u=p.x+vSeatSeed;
          float t=p.y+p.z+.4*vSeatSeed;
          float ribbon=sin(51.*t+3.*u+.42*sin(7.*u));
          if(nearBench>0.){
            // The saw cut crosses the growth rings. Projecting the long
            // grain onto this face used to stretch a single texel column.
            float thread=endCut ? 490.*length(p.yz-vec2(.27+vSeatSeed*.3,-.4))
                                : 399.*t+4.*ribbon+.7*sin(21.*u+7.*t);
            grain=.091*sin(thread)+.064*sin(1.93*thread)+.052*sin(3.7*thread);
          }
          float bleach=smoothstep(.3,.95,vSeatSeed)*broad;
          diffuseColor.rgb*=vec3(1.)+nearBench*grain+.064*ribbon*broad+bleach*vec3(-.04,.12,.36);
          coat+=.1*bleach;
        }
      }else if(vSeat.w>2.5){
        coat=.33;metal=.58;
      }
      ${scan?`
      // Source: Poly Haven CC0 fine_grained_wood + metal_plate_02.
      // R/B are relative linear luminance, G/A are scanned roughness.
      // The timber grain runs along local X (source grain runs vertically).
      // Fade before sub-pixel size; the original procedural finish remains
      // underneath, including the same vertex tone, screws and shadows.
      if(nearBench>.001 && (vSeat.w<1.5 || vSeat.w>2.5)){
        bool timber=abs(vSeat.w-1.)<.5;
        vec2 boardUV=endCut ? p.yz/.6+vSeatSeed : vec2((p.y+p.z)/.6+vSeatSeed,p.x/.6+.37*vSeatSeed);
        vec2 metalUV=vec2(p.x+.31*p.z,p.y+.43*p.z)*1.5+vSeatSeed;
        vec4 measured=texture2D(uBenchScan,timber?boardUV:metalUV);
        float tone=timber?measured.r:measured.b;
        float scannedCoat=timber?measured.g:measured.a;
        diffuseColor.rgb*=mix(1.,.62+.76*tone,nearBench*.85);
        coat=mix(coat,clamp(scannedCoat,.24,.94),nearBench*.64);
        grain*=1.-nearBench*.55;
      }
      `:' '}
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
