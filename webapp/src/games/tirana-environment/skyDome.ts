import * as T from 'three';

// One periodic scalar field instead of evaluating multiple octaves of noise
// with trigonometric hashes for every screen pixel. Mip levels filter the
// denser cloud detail near the horizon. CPU bytes are shared across matches.
const size=128;
let density:Uint8Array|undefined;
export function cloudMap(){
  if(!density){
    const data=new Float32Array(size*size);
    let seed=41418;
    for(let frequency=4,weight=.51;frequency<=size;frequency*=2,weight*=.5){
      const tile=new Float32Array(frequency**2);
      for(let i=0;i<tile.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        tile[i]=seed/4294967296;
      }
      const value=(x:number,z:number)=>tile[(z%frequency)*frequency+x%frequency];
      for(let z=0;z<size;z++)for(let x=0;x<size;x++){
        const u=x*frequency/size,v=z*frequency/size;
        const a=Math.floor(u),b=Math.floor(v);
        const t=T.MathUtils.smoothstep(u-a,0,1),s=T.MathUtils.smoothstep(v-b,0,1);
        data[z*size+x]+=weight*T.MathUtils.lerp(
          T.MathUtils.lerp(value(a,b),value(a+1,b),t),
          T.MathUtils.lerp(value(a,b+1),value(a+1,b+1),t),s);
      }
    }
    density=Uint8Array.from(data,v=>Math.min(255,Math.round(v*255)));
  }
  const texture=new T.DataTexture(density,size,size,T.RedFormat);
  texture.name='Tirana · sky density';
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// The same clock controls the two cloud layers, solar disk and night sky.
// The moon is illustrative, opposite the existing directional light.
export const skyFragment=`
  varying vec3 ray;
  uniform vec3 top,horizon,sunDirection;
  uniform float cloud,night,twilight,time;
  uniform bool economy;
  uniform sampler2D densityMap;

  void main(){
    vec3 d=normalize(ray);
    float altitude=max(0.,d.y);
    float high=1.-exp(-3.55*altitude);
    vec3 color=mix(horizon,top,high);
    float clearAir=(1.-night)*(1.-cloud);
    color*=mix(vec3(1.),vec3(.46,.76,1.12),clearAir*smoothstep(.01,.48,altitude));
    vec3 sun=normalize(sunDirection);
    float facing=dot(d,sun);
    float limb=max(0.,1.-facing);
    // Subtle daylight scattering: preserve the horizon strip, heavy overcast
    // and night exactly. No new texture fetch or extra render pass.
    float airAboveHorizon=smoothstep(.015,.085,altitude);
    float skyDay=(1.-smoothstep(.02,.40,night))*(1.-smoothstep(.30,.88,cloud));
    float lowAir=airAboveHorizon*(1.-smoothstep(.10,.44,altitude));
    color+=mix(vec3(.018,.038,.074),vec3(.11,.064,.026),smoothstep(-.50,.83,facing))*lowAir*skyDay;
    float low=1.-smoothstep(.01,.42,altitude);
    color+=vec3(.8,.21,.047)*exp(-limb*5.)*low*twilight;
    vec3 glow=mix(vec3(1.,.9,.73),vec3(1.,.48,.16),twilight);
    color+=glow*(.19*exp(-limb*14.)+.95*exp(-limb*182.))*clearAir;

    vec2 p=d.xz/(altitude+.135)*.195;
    p+=vec2(.00082,.00028)*time;
    float mass=texture2D(densityMap,p).r;
    float detail=economy?.5:texture2D(densityMap,vec2(p.y,-p.x)*3.17+vec2(.31,time*.00064)).r;
    float body=mass*.73+detail*.27;
    float visible=smoothstep(.002,.145,altitude);
    float edge=.625-.36*cloud;
    float veil=smoothstep(edge-.073,edge+.071,body)*visible;
    float depth=smoothstep(edge-.04,edge+.21,body);
    vec3 lit=mix(vec3(1.17,1.23,1.3),vec3(.95,.46,.23),twilight);
    vec3 base=mix(vec3(.46,.55,.65),vec3(.17,.23,.31),cloud);
    vec3 cloudLight=mix(lit,base,.29*cloud+.66*depth);
    cloudLight+=glow*(1.-depth)*exp(-limb*8.)*(.36+.64*twilight);
    // Single-scattering approximation on the existing cloud density field.
    float cloudRim=(1.-smoothstep(.08,.61,depth))*smoothstep(edge-.045,edge+.035,body);
    float cloudDay=skyDay*airAboveHorizon;
    cloudLight+=glow*(.045+.095*smoothstep(-.38,.74,facing))*cloudRim*cloudDay;
    cloudLight*=1.-.055*depth*cloudDay;
    float disk=smoothstep(.99982,.99996,facing);
    color+=glow*disk*4.*(1.-night);

    if(night>.01){
      float moonDistance=length(d+sun);
      float moon=1.-smoothstep(.013,.015,moonDistance);
      vec3 lunar=vec3(.68,.8,1.)*night;
      color+=lunar*(1.65*moon+.1*exp(-moonDistance*25.));
      cloudLight=mix(cloudLight,vec3(.023,.041,.077)*(.86-depth*.32)+.12*lunar*exp(-moonDistance*9.),night);
    }
    color=mix(color,cloudLight,veil*(.91+.09*cloud));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
