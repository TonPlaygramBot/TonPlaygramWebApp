import * as T from 'three';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import {windowReflectionGLSL,type StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {roomGlass} from '../tirana-city-completion/homeWindows';

// UV, room code and finish take four bytes per vertex. Only the front
// rectangles of the fitted Blender parts receive a finish. The triangles
// share the same bounds and projection, including on the diagonal.
const surfaces={frame:1,paint:2,shutter:3,slat:4,sill:5,door:6,pull:7} as const;
function front(id:string,z:number){
  const mm=Math.round(z*1000);
  if(id==='house-door'){
    if(mm===150)return surfaces.door;
    if(mm===220)return surfaces.pull;
    if(mm===330)return surfaces.sill;
  }else if(id.endsWith('-bay')){
    if(mm===110||mm===120||mm===130)return -1;
    if(id==='house-bay'){
      if(mm===125)return surfaces.shutter;
      if(mm===167||mm===168)return surfaces.slat;
      if(mm===220)return surfaces.frame;
    }
    if(mm===220||mm===230)return surfaces.paint;
    if(mm===450)return surfaces.sill;
  }
  return 0;
}

function project(id:string,g:T.BufferGeometry){
  const p=g.getAttribute('position'),n=g.getAttribute('normal');
  const uv=new Uint8Array(p.count*2),surface=new Uint8Array(p.count),glass:number[]=[];
  for(let i=0;i<p.count;i+=3){
    if(n.getZ(i)<.999)continue;
    const kind=front(id,p.getZ(i));
    if(!kind)continue;
    const x=Math.min(p.getX(i),p.getX(i+1),p.getX(i+2));
    const y=Math.min(p.getY(i),p.getY(i+1),p.getY(i+2));
    const w=Math.max(p.getX(i),p.getX(i+1),p.getX(i+2))-x;
    const h=Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))-y;
    if(!w||!h)continue;
    for(let j=i;j<i+3;j++){
      // Orient the grain along the stile or rail.
      const flip=kind===surfaces.frame&&w>h;
      uv[2*j+Number(flip)]=p.getX(j)>x+w/2?255:0;
      uv[2*j+Number(!flip)]=p.getY(j)>y+h/2?255:0;
      if(kind<0)glass.push(j);
      else surface[j]=kind;
    }
  }
  return {uv,surface,glass};
}

// Only the small, immutable mounted templates are shared. Roofs, entry
// glazing, protected villas and the residence numbers use the neutral mask.
const templates=new Map<string,ReturnType<typeof project>>();
export function markHousePart(g:T.BufferGeometry,id?:string,seed=0){
  const count=g.getAttribute('position').count;
  let template=id?templates.get(id):undefined;
  if(id&&!template){
    template=project(id,g);
    templates.set(id,template);
  }
  const bay=new Uint8Array(count);
  if(template?.glass.length){
    const code=(id==='house-bay'?32:96)+(seed&31);
    for(const i of template.glass)bay[i]=code;
  }
  g.setAttribute('uv',new T.BufferAttribute(template?.uv??new Uint8Array(2*count),2,true));
  g.setAttribute('houseSurface',new T.BufferAttribute(template?.surface??new Uint8Array(count),1));
  g.setAttribute('cityBay',new T.BufferAttribute(bay,1));
}

const finishGLSL=`
  float nearHouse=1.-smoothstep(16.,45.,length(vViewPosition));
  if(vTiranaPane.z>.5){
    roughnessFactor=mix(roughnessFactor,.29,nearHouse);
    #if defined(HOUSE_WEATHER) && !defined(FLAT_SHADED)
      if(nearHouse>0.){
        vec3 eye=normalize(vViewPosition);
        vec3 ray=reflect(-eye,normalize(vNormal))*mat3(viewMatrix);
        float aa=max(panePixel.x,panePixel.y);
        float stile=abs(vTiranaPane.x-.5)-(vTiranaPane.z<64.?.032:.018);
        float gap=min(stile,min(vTiranaPane.y,1.-vTiranaPane.y));
        float seal=smoothstep(-aa,.045+aa,gap);
        vec3 room=diffuseColor.rgb;
        #ifdef TIRANA_REFLECT_SKY
          float halfWidth=vTiranaPane.z<64.?.032:.018;
          room*=frameSunlight(ray,vTiranaPane.xy,vec2(.064,.056),0.,vec2(.5,-1.),vec2(halfWidth,0.),aa,1.);
        #endif
        room=tiranaWindowReflection(ray,normalize(vRoomEye).z,room,.85*seal);
        diffuseColor.rgb=mix(diffuseColor.rgb,room*(.61+.39*seal),nearHouse);
      }
    #endif
  }else if(vHouseSurface>.5 && nearHouse>0.){
    float kind=floor(vHouseSurface+.5);
    vec2 st=vTiranaPane.xy;
    vec2 edge=min(st,1.-st);
    vec2 px=max(panePixel,vec2(.001));
    float contact=1.-smoothstep(.015,.17+px.x,edge.x);
    float luma=1.,rough=.62;
    if(kind==1.||kind==2.){
      luma=1.+.24*contact*(1.-2.*st.x)-.19*smoothstep(.34,.5,abs(st.x-.5));
      rough=kind==2.?.44:.59;
    }else if(kind==3.){
      // The seven shutter bars are 20 cm apart on a 1.62 m leaf.
      float bar=fract((st.y-.5)*8.1+.175);
      float shadow=smoothstep(.67,.99,bar)*(1.-smoothstep(3.,3.65,abs(st.y-.5)*8.1));
      luma=1.-.54*shadow*(1.-smoothstep(.02,.075,px.y))-.23*contact;
    }else if(kind==4.||kind==5.){
      luma=.7+.35*st.y+.22*smoothstep(.78,1.,st.y);
      rough=kind==5.?.84:.56;
    }else if(kind==6.){
      // Three pairs of recessed panels, shallow mouldings and a shaded jamb.
      vec2 panel=vec2(st.x,st.y)*vec2(2.,3.);
      vec2 d=abs(fract(panel)-.5)-vec2(.354,.375);
      float border=max(d.x,d.y);
      float bevel=1.-smoothstep(.01,.052+max(px.x,px.y)*3.,abs(border));
      float lightSide=step(.5,d.x>d.y?fract(panel.x):fract(panel.y));
      float relief=(mix(-.62,.47,lightSide)*bevel-.18*(1.-smoothstep(-.04,.0,border)));
      luma=(1.+relief*(1.-smoothstep(.012,.042,px.x)))*(1.-.34*contact-.34*smoothstep(.9,1.,st.y));
    }else{
      luma=.58+1.45*smoothstep(.16,.49,edge.x);
      rough=.33;
      metalnessFactor=mix(metalnessFactor,.52,nearHouse);
    }
    if(kind==1.||kind==3.||kind==6.){
      float grain=st.x*(kind==6.?253.:58.)+1.2*sin(st.y*9.+st.x*27.);
      luma+=.089*(sin(grain)+.53*sin(grain*2.21))*(1.-smoothstep(.45,2.4,px.x*(kind==6.?253.:58.)));
    }
    diffuseColor.rgb*=mix(1.,luma,nearHouse);
    roughnessFactor=mix(roughnessFactor,rough,nearHouse);
  }`;

export function houseMaterial(weather?:StreetGlassWeather){
  const m=roomGlass(new T.MeshStandardMaterial({vertexColors:true,roughness:.78}),'housing');
  m.name='Tirana:fitted-house-joinery';
  const rooms=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-joinery-v1'+(weather?'-weather'+streetSkyKey(weather):'');
  m.onBeforeCompile=(shader,renderer)=>{
    rooms.call(m,shader,renderer);
    if(weather){
      shader.uniforms.tiranaGlassWeather=weather;
      bindStreetSky(shader,weather);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
        '#include <common>\n#define HOUSE_WEATHER\nuniform vec2 tiranaGlassWeather;\n'+windowReflectionGLSL);
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float houseSurface; varying float vHouseSurface;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHouseSurface=houseSurface;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vHouseSurface;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+finishGLSL)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=step(.5,vTiranaPane.z);');
  };
  return m;
}
