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
  uniform vec2 tableHalf;
  uniform vec3 celebration;
  // Blur hard luminaire edges into broad, low-contrast reflections. The
  // roughness grows at grazing angles. Twenty-four bays share the truss.
  float lobe(float distanceToLamp, float width) {
    float d=distanceToLamp/width;
    return 1./(1.+d*d);
  }
  void main() {
    vec3 base=texture2D(parquet,vec2(.5)+vec2(impact.x,-impact.y)/11.2).rgb;
    vec2 ceiling=impact+6.75*sight;
    float reach=length(ceiling);
    vec2 axis=ceiling/max(.01,reach);
    float c=axis.x*axis.x-axis.y*axis.y;
    c=2.*c*c-1.;
    c=2.*c*c-1.;
    float bays=.885-.115*c*(4.*c*c-3.);
    float width=.49+.38*min(1.,length(sight));
    float inner=lobe(reach-4.,width);
    float outer=lobe(reach-6.44,width);
    vec3 rings=inner*vec3(.49,.83,1.)+outer*vec3(1.,.82,.57);
    // Keep the table's contact shadow and the dark board seams legible.
    float edge=smoothstep(.75,1.42,length(impact/tableHalf));
    float sheen=edge*smoothstep(.002,.077,base.b);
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
  return {
    celebration,
    floor(map) {
      if(!map)return new T.MeshBasicMaterial({toneMapped:false,fog:false,color:0x172335});
      return new T.ShaderMaterial({
        name:'Arena · satin sports floor',toneMapped:false,fog:false,
        uniforms:{parquet:{value:map},tableHalf:{value:new T.Vector2(size[0]*.5,size[1]*.5)},celebration},
        vertexShader:floorVertex,fragmentShader:floorFragment
      });
    },
    architecture(map) {
      const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map,toneMapped:false,fog:false});
      // Tint only unprinted, luminous trim. Keep logos and sponsor
      // ribbons still and preserve the host's table and playing lights.
      material.onBeforeCompile=shader=>{
        shader.uniforms.celebration=celebration;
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
