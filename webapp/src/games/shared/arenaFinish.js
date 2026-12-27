// Single-pass satin finish. Reflect the two suspended light rings and the
// perimeter strip analytically on the varnish. The audience, table and floor
// never require a second camera, render target or screen-space ray march.
const floorVertex = /* glsl */ `
  varying vec2 impact, sight;
  void main() {
    impact=vec2(position.x,-position.y);
    // In both perspective and overhead cameras, find the viewing ray in
    // the floor's local frame. The venue and host scale uniformly.
    vec3 cameraRay = isOrthographic ? vec3(0.,0.,-1.) : (modelViewMatrix*vec4(position,1.)).xyz;
    vec3 local = cameraRay*mat3(modelViewMatrix);
    sight=vec2(local.x,-local.y)/max(.0001,-local.z);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const floorFragment = /* glsl */ `
  varying vec2 impact, sight;
  uniform sampler2D parquet;
#ifdef ARENA_FLOOR_REPEAT_DETAIL
  uniform sampler2D parquetRepeat;
  uniform float repeatEnabled;
  vec3 floorEncode(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
  vec3 floorDecode(vec3 c){return mix(c/12.92,pow((max(c,vec3(0.))+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
#endif
  uniform vec2 tableHalf;
  uniform vec3 celebration;
  // Blur hard luminaire edges into broad, low-contrast reflections. The
  // roughness grows at grazing angles. Twenty-four bays share the truss.
  float lobe(float distanceToLamp, float width) {
    float d=distanceToLamp/width;
    return 1./(1.+d*d);
  }
  void main() {
    vec2 uv=vec2(.5)+vec2(impact.x,-impact.y)/11.2;
    vec4 overlay=texture2D(parquet,uv);
    vec3 base=overlay.rgb;
#ifdef ARENA_FLOOR_REPEAT_DETAIL
    if(repeatEnabled>.5){
      vec3 scan=texture2D(parquetRepeat,uv*4.).rgb;
      // Canvas2D blends the original floor in sRGB, not linear lighting
      // space. Reproduce that blend before the existing finish shader.
      base=floorDecode(mix(floorEncode(scan),floorEncode(overlay.rgb),overlay.a));
    }
#endif
    vec2 ceiling=impact+6.75*sight;
    float reach=length(ceiling);
    vec2 axis=ceiling/max(.01,reach);
    float c=axis.x*axis.x-axis.y*axis.y;
    c=2.*c*c-1.;
    c=2.*c*c-1.;
    float bays=.885-.115*c*(4.*c*c-3.);
    // Grain, pores and joints break up the reflected light. Use the same
    // mip-filtered parquet sample, so distant wood cannot sparkle.
    float varnish=smoothstep(.028,.26,dot(base,vec3(.2126,.7152,.0722)));
    float grazing=1.-inversesqrt(1.+dot(sight,sight));
    float width=mix(.66,.42,varnish)+.28*grazing;
    float inner=lobe(reach-4.,width);
    float outer=lobe(reach-6.44,width);
    vec3 rings=inner*vec3(.49,.83,1.)+outer*vec3(1.,.82,.57);
    // Keep the table's contact shadow and the dark board seams legible.
    float edge=smoothstep(.75,1.42,length(impact/tableHalf));
    float sheen=edge*smoothstep(.002,.077,base.b)*(.68+.42*varnish+.32*grazing);
    // A soft key and warm reflected fill fall off towards the perimeter.
    float pool=1.-smoothstep(.3,4.8,length(impact-vec2(-.48,.45)));
    base*=mix(vec3(.91,.93,.98),vec3(1.18,1.115,1.045),pool);
    vec2 fascia=impact+.65*sight;
    float strip=lobe(length(fascia)-5.38,.067+.092*min(1.,length(sight)));
    float glow=celebration.z*min(1.,abs(dot(fascia,celebration.xy))/5.38);
    vec3 light=mix(vec3(.02,.85,.79),vec3(1.,.54,.15),glow*glow);
    gl_FragColor=vec4(base+sheen*(.048*rings*bays+.079*strip*light),1.);
    #include <colorspace_fragment>
  }
`;

// A single location and intensity drive the score response across all
// sections and the corresponding floor reflection. Uniforms are updated
// in arena time, never by a timer or an upload of the canvas artwork.
export function arenaFinish(T, tableSize) {
  const celebration={value:new T.Vector3()};
  const size=tableSize?.length===2 && tableSize.every(d=>Number.isFinite(d)&&d>0)
    ? tableSize : [1,1];
  let seatFabric=null, retired=false;
  const fabricReady={value:0};
  return {
    celebration,
    dispose(){if(retired)return;retired=true;fabricReady.value=0;seatFabric?.dispose();seatFabric=null;},
    floor(map) {
      if(!map)return new T.MeshBasicMaterial({toneMapped:false,fog:false,color:0x172335});
      const detail=map.userData?.floorRepeatDetail;
      return new T.ShaderMaterial({
        name:'Arena · satin sports floor',toneMapped:false,fog:false,
        defines:detail?{ARENA_FLOOR_REPEAT_DETAIL:1}:{},
        uniforms:{parquet:{value:map},tableHalf:{value:new T.Vector2(size[0]*.5,size[1]*.5)},celebration,
          ...(detail?{parquetRepeat:detail.texture,repeatEnabled:detail.enabled}:{})},
        vertexShader:floorVertex,fragmentShader:floorFragment
      });
    },
    architecture(map,premium=false) {
      const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map,toneMapped:false,fog:false});
      if(premium){
        seatFabric=new T.TextureLoader().load('/assets/arena/seat-fabric084-packed-v1.png',texture=>{
          if(retired)return;
          fabricReady.value=1;
        },undefined,()=>{});
        seatFabric.wrapS=seatFabric.wrapT=T.RepeatWrapping;
        seatFabric.colorSpace=T.NoColorSpace;
        seatFabric.anisotropy=4;
        material.userData.arenaSeatFabric=seatFabric;
      }
      // Tint only unprinted, luminous trim. Keep logos and sponsor
      // ribbons still and preserve the host's table and playing lights.
      material.onBeforeCompile=shader=>{
        shader.uniforms.celebration=celebration;
        if(premium) {
          shader.uniforms.arenaSeatFabric={value:seatFabric};
          shader.uniforms.arenaFabricReady=fabricReady;
          shader.vertexShader='attribute vec3 arenaSeatDetail; varying vec3 vArenaSeatDetail; varying vec3 vVenueWorldPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vArenaSeatDetail=arenaSeatDetail; vVenueWorldPos=(modelMatrix*vec4(transformed,1.)).xyz;');
          shader.fragmentShader='uniform sampler2D arenaSeatFabric; uniform float arenaFabricReady; varying vec3 vArenaSeatDetail; varying vec3 vVenueWorldPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
            if(vArenaSeatDetail.z>.5) {
              vec2 fibres=vArenaSeatDetail.xy*vec2(360.,260.);
              vec2 af=abs(dFdx(fibres))+abs(dFdy(fibres));
              float visible=1.-smoothstep(.35,.75,max(af.x,af.y));
              float warp=sin(fibres.x*6.2831853),weft=sin(fibres.y*6.2831853);
              float weave=1.+.055*visible*(warp*weft+.30*(warp+weft));
              if(arenaFabricReady>.5) {
                vec4 scanned=texture2D(arenaSeatFabric,vArenaSeatDetail.xy*vec2(1.6,1.5));
                // The existing atlas contains the arena illumination; add
                // measured textile albedo and tangent relief, not a second
                // set of dynamic lights or a change to playing-area lighting.
                vec2 xy=(scanned.gb*2.-1.)*.70;
                vec3 normal=normalize(vec3(xy,sqrt(max(.02,1.-dot(xy,xy)))));
                float fibre=max(0.,dot(normal,normalize(vec3(.40,.64,.82))));
                float relief=mix(.68,1.28,fibre);
                float albedo=mix(.65,1.40,scanned.r);
                float ao=mix(.83,1.03,scanned.a);
                weave=albedo*relief*ao;
              }
              float edge=min(vArenaSeatDetail.x,1.-vArenaSeatDetail.x);
              float stitch=1.-smoothstep(.008,.018,abs(edge-.036));
              diffuseColor.rgb*=weave*(1.-.16*stitch);
            } else if(vArenaSeatDetail.z>.1) {
              // Original directional brushed-anodised finish. Analytic soft
              // sheen follows the game camera without a render target or map.
              vec3 eye=normalize(cameraPosition-vVenueWorldPos);
              vec3 gradient=cross(dFdx(vVenueWorldPos),dFdy(vVenueWorldPos));
              vec3 normal=gradient*inversesqrt(max(dot(gradient,gradient),1.e-10));
              if(dot(normal,eye)<0.)normal=-normal;
              vec3 key=normalize(vec3(.27,.83,.44));
              float soft=pow(max(0.,dot(reflect(-key,normal),eye)),6.);
              float rim=pow(1.-max(0.,dot(normal,eye)),2.);
              float phase=vArenaSeatDetail.y*520.;
              float detail=1.-smoothstep(.35,.85,fwidth(phase));
              float brush=sin(phase*6.2831853+sin(vArenaSeatDetail.x*41.)*.15);
              diffuseColor.rgb*=.88+.32*soft+.14*rim+.035*detail*brush;
            }
          `);
        }
        shader.vertexShader='uniform vec3 celebration;\n'+shader.vertexShader.replace(
          '#include <color_vertex>', /* glsl */ `
          #include <color_vertex>
          if(uv.x<.01 && color.g>.59 && celebration.z>0.) {
            float sweep=abs(dot(normalize(position.xz),celebration.xy));
            vColor.rgb=mix(vColor.rgb,vec3(1.,.58,.19),sweep*sweep*celebration.z);
          }
          `
        );
      };
      material.customProgramCacheKey=()=>premium?'arena-upholstery-fascia-v2':'arena-base-v1';
      return material;
    },
    update(age) {
      if(!(age>0 && age<2.9)){
        celebration.value.set(0,0,0);
        return;
      }
      const t=age/2.9;
      const wave=Math.PI*2*t;
      const strength=Math.min(1,t*6,(1-t)*3);
      celebration.value.set(Math.sin(wave),-Math.cos(wave),strength*strength*(3-2*strength));
    }
  };
}
