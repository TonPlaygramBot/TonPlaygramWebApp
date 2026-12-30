import * as T from 'three';

// Use the same rain seeds, vertex buffer, draw range and city time. Wrap
// both ends of a streak together in world space, even across a camera cut.
export const careerRainVertex=`
  uniform float time;
  uniform vec2 wind;
  attribute float dropTip;
  varying float strength;
  void main(){
    vec3 origin=modelMatrix[3].xyz;
    vec3 cell=position-dropTip*vec3(.10666667,1.,.04666667);
    float speed=13.+fract(cell.y*.38)*6.;
    float y=mod(cell.y-time*speed-origin.y,24.);
    vec2 xz=mod(cell.xz-origin.xz+wind*(12.-y)/speed+28.,56.)-28.;
    vec3 p=vec3(xz.x,y,xz.y)+dropTip*vec3(-wind.x/speed,1.,-wind.y/speed);
    vec4 view=modelViewMatrix*vec4(p,1.);
    float r=length(view.xyz);
    strength=smoothstep(1.5,3.4,r)*(1.-smoothstep(18.,28.,r));
    gl_Position=projectionMatrix*view;
  }`;

export const careerRainFragment=`
  uniform float opacity;
  varying float strength;
  void main(){
    gl_FragColor=vec4(.54,.66,.78,opacity*strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function iceParticles(rain:T.LineSegments<T.BufferGeometry,T.ShaderMaterial>){
  const uniforms=rain.material.uniforms;
  const ice=new T.Points(rain.geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{wind:uniforms.wind,time:uniforms.time,snow:{value:0},hail:{value:0},
      floorY:{value:0},pixelScale:{value:1}},
    vertexShader:`
      uniform float time,snow,hail,floorY,pixelScale;
      uniform vec2 wind;
      attribute float dropTip;
      varying float alpha;
      void main(){
        vec3 origin=modelMatrix[3].xyz;
        vec3 cell=position-dropTip*vec3(.10666667,1.,.04666667);
        float seed=fract(cell.z*.683+cell.y*.251+dropTip*.71);
        float sleet=step(snow,hail);
        float speed=mix(1.35+seed,11.+4.*seed,sleet);
        float t=mod(cell.y+dropTip*17.-time*speed,20.);
        // The last part of a hail pellet's cycle is a short ballistic
        // bounce at the street datum. The depth buffer hides curbs and cars.
        float bounce=clamp(1.-t/2.,0.,1.);
        float y=mix(t,max(0.,t-2.)+1.28*bounce*(1.-bounce),sleet);
        vec2 drift=vec2(sin(time*1.5+cell.z),cos(time+cell.x))*(1.-sleet)*.21;
        vec2 xz=mod(cell.xz-origin.xz+wind*(9.-t)/speed+drift+16.,32.)-16.;
        vec4 view=modelViewMatrix*vec4(xz.x,floorY-origin.y+y,xz.y,1.);
        float dist=length(view.xyz);
        alpha=mix(snow,hail,sleet)*smoothstep(.65,1.8,dist)*(1.-smoothstep(10.,16.,dist));
        gl_PointSize=clamp((14.+seed*12.)*pixelScale/max(1.,dist),1.,5.*pixelScale);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float disk=1.-smoothstep(.21,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.73,.81,.9,alpha*disk*.82);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  ice.name='Career · snowfall and hail';
  ice.frustumCulled=false;
  ice.visible=false;
  return ice;
}
