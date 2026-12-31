import * as T from 'three';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import {windowReflectionGLSL,type StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';

/** Each Exterior.pane uses two nonindexed triangles. Parameterise hotel
 * ribbons in actual mullion bays so curtains and room lights stay put through
 * turns. The same sky uniforms supply traffic, the dome and the glazing. */
export function hotelRibbonFinish(g:T.BufferGeometry,m:T.MeshStandardMaterial,weather:StreetGlassWeather) {
  const p=g.getAttribute('position');
  const attr=new T.BufferAttribute(new Float32Array(p.count*3),3);
  // Exterior.quad emits (bottom-left, bottom-right, top-right), then
  // (top-right, top-left, bottom-left). Both copies must agree on the diagonal.
  const right=[0,1,1,1,0,0], top=[0,0,1,1,1,0];
  for(let i=0;i<p.count;i+=6){
    const span=Math.hypot(p.getX(i+1)-p.getX(i),p.getZ(i+1)-p.getZ(i));
    const y=p.getY(i), tower=y>11.8;
    const count=Math.max(1,Math.round((span+.18)/(tower?(span+.18>26?1.63:1.75):3)));
    const row=(i/6+1)*(tower?1:-1);
    for(let j=0;j<6;j++)attr.setXYZ(i+j,count*right[j],top[j],row);
  }
  g.setAttribute('hotelBay',attr);
  m.metalness=.035;
  m.roughness=.23;
  m.customProgramCacheKey=()=> 'career-hotel-bays-v1'+streetSkyKey(weather);
  m.onBeforeCompile=shader=>{
    shader.uniforms.tiranaGlassWeather=weather;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec3 hotelBay; varying vec3 vHotelBay;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHotelBay=hotelBay;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vHotelBay;
        uniform vec2 tiranaGlassWeather;
        ${windowReflectionGLSL}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 uvHotel=vec2(fract(vHotelBay.x),vHotelBay.y);
        vec2 hotelEdge=.5-abs(uvHotel-.5);
        float bayWidth=max(.0001,fwidth(vHotelBay.x));
        float sharp=1.-smoothstep(.09,.36,bayWidth);
        float roomId=floor(vHotelBay.x)+abs(vHotelBay.z)*37.;
        float variant=fract(roomId*.618034);
        float door=step(vHotelBay.z,0.);
        float rim=smoothstep(.0,.085,min(hotelEdge.x,hotelEdge.y));
        float shade=mix(.60,1.,rim)*mix(1.,.6,smoothstep(.78,1.,uvHotel.y));
        float curtain=1.-smoothstep(.04+variant*.2,.085+variant*.2+bayWidth,hotelEdge.x);
        curtain*=sharp*(1.-door)*step(.29,variant);
        vec3 inner=diffuseColor.rgb*mix(.44,.93,variant);
        inner=mix(inner,vec3(.26,.285,.284),curtain*.59);
        vec3 bayView=normalize(vViewPosition);
        vec3 bayNormal=normalize(vNormal);
        vec3 bayRay=reflect(-bayView,bayNormal)*mat3(viewMatrix);
        #ifndef USE_ENVMAP
          inner=tiranaWindowReflection(bayRay,abs(dot(bayView,bayNormal)),inner,.95);
        #endif
        float reveal=mix(.89,shade,sharp);
        diffuseColor.rgb=inner*reveal;
        // Separate occupation thresholds, with a distant average to suppress sparkle.
        float evening=smoothstep(.12+.58*variant,.39+.58*variant,tiranaGlassWeather.y);
        float occupied=step(variant,.51);
        float room=mix(.18*evening,evening*occupied*(1.-curtain*.8),sharp);
        totalEmissiveRadiance+=vec3(.54,.31,.139)*reveal*mix(room,.28*evening,door);
      `);
    bindStreetSky(shader,weather);
  };
}

/** Original 1.04 x .96 m bond. One mipmapped linear relief/roughness
 * texture shared by the curved bank wall and the municipal brick accents. */
export function firedBrickTile(){
  const size=256;
  const data=new Uint8Array(size*size*4);
  let seed=236566880;
  for(let y=0;y<size;y++){
    const row=Math.floor(y*12/size),v=(y+.5)*12/size-row;
    for(let x=0;x<size;x++){
      const u=((x+.5)/64+(row%2)*.5)%1;
      const edge=Math.min(.26*Math.min(u,1-u),.08*Math.min(v,1-v));
      const relief=T.MathUtils.smoothstep(edge,.0018,.006);
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const grain=(seed/4294967296-.5)*18;
      const at=(x+y*size)*4;
      data[at]=74+relief*110+grain;
      data[at+1]=237-relief*29+grain;
      // Brick reads only R (height) and G (roughness). Keep the same noise
      // sample in spare B for the bank stone without a second texture.
      data[at+2]=seed>>>24; data[at+3]=255;
    }
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(1/1.04,1/.96);
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

export function firedBrick(color:number,map:T.DataTexture){
  const material=new T.MeshStandardMaterial({name:'Career:brick',color,bumpMap:map,bumpScale:.014,
    roughness:1,roughnessMap:map});
  material.customProgramCacheKey=()=> 'career-fired-brick-v1';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 course=vBumpMapUv*vec2(4.,12.);
      float fade=1.-smoothstep(.23,1.15,fwidth(course.y));
      float bond=floor(course.y);
      float unit=floor(course.x+mod(bond,2.)*.5);
      float kiln=fract(unit*.618+bond*.358);
      float mortar=1.-smoothstep(.35,.63,texture2D(bumpMap,vBumpMapUv).r);
      vec3 clay=diffuseColor.rgb*(.85+.30*kiln);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(clay,vec3(.38,.325,.26),mortar*.62),fade);
    `);
  };
  return material;
}
