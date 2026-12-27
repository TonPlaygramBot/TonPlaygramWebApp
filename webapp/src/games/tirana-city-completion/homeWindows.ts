import * as T from 'three';
import {setRacingWindowLight} from '../tirana-environment/windowLighting';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import {facadeFinish,paneCode,roomLightGLSL,windowReflectionGLSL,type StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import type {facadeModules} from './facadeCore.mjs';

type Bay=ReturnType<typeof facadeModules>[number];

/** Match the more distant pane, including its illumination and blind height.
 * Zero leaves ordinary glass (including every unclassified shell) alone. */
export function roomCode(p:Bay){
  const flat=p.flat;
  if(!flat)return 0;
  const finish=facadeFinish({id:p.buildingId},{id:flat.style},{y:0,ornament:!flat.ground});
  return paneCode(finish,flat.column,flat.row);
}

// The low byte matches both existing glass passes. Bit 8 distinguishes
// generic glazing from furnished flats, without adding a draw or attribute.
export function kitPaneCode(p:Bay){
  const glazing=p.glazing;
  if(!glazing)return roomCode(p);
  const finish=facadeFinish({id:p.buildingId},{id:glazing.style},{y:0});
  const code=paneCode(finish,glazing.column,glazing.row);
  return code ? 256+code : 0;
}

// The near kit already has real mullions, lintels, reveal and sill. Shade the
// glass itself so the interior disappears behind the frame at oblique angles.
// The two projection depths separate the lamp and shelving from the curtain.
const flatGLSL=`
vec4 apartmentInterior(vec2 pane, vec3 eye, float code, vec2 pixel, vec3 base, vec3 reflectionRay){
  #ifdef TIRANA_KIT_WEATHER_GLASS
    // Bit 9 is only set by the existing ordinary anonymous apartment gate.
    // Remove it before the existing room style, blind and light calculations.
    bool ordinaryWeather=code>=512.;
    code=mod(code,512.);
  #endif
  bool furnished=code<256.;
  float style=floor(mod(code,256.)/32.), seed=mod(code,32.);
  float draw=fract(seed*.28125);
  float aa=max(pixel.x,pixel.y);
  vec2 ray=eye.xy/max(.45,eye.z);
  #ifdef TIRANA_KIT_ROOM
    // Project the same view ray to the rear wall and the first surface
    // it intersects. This keeps prints and shelves behind the window reveal.
    vec2 back=pane-.51*ray;
    vec2 sideT=(.5+sign(ray)*(pane-.5)+vec2(.20,.25))/max(abs(ray),vec2(.001));
  #else
    vec2 back=pane-.28*ray;
  #endif
  if(mod(seed,2.)<1.)back.x=1.-back.x;
  float wall=1.-smoothstep(.58-aa,.58+aa,max(abs(back.x-.5),abs(back.y-.5)));
  vec3 plaster=draw>.5 ? vec3(.231,.174,.105) : vec3(.098,.151,.158);
  vec3 room=mix(vec3(.036,.048,.060),plaster,wall*(.33+.6*clamp(back.y,0.,1.)));
  float light=.29+.38*wall;
  if(furnished && aa<.05){
    // Framed print or a small bookcase on the far wall.
    vec2 art=abs(back-vec2(.27,.47));
    if(art.x<.14 && art.y<.19) {
      float edge=min(.14-art.x,.19-art.y);
      if(mod(seed,3.)<1.){
        vec2 book=fract(back*vec2(28.,9.));
        room=mix(vec3(.046,.029,.018),vec3(.15,.185,.133),
          step(.14,book.x)*step(.13,book.y)*step(book.y,.83));
      }else{
        vec3 printInk=back.y>.46+.06*sin(back.x*21.) ? vec3(.19,.234,.246) : vec3(.069,.111,.09);
        room=edge<.019 ? vec3(.038,.031,.027) : (edge<.044 ? vec3(.3,.28,.25) : printInk);
      }
      light*=.4;
    }
    vec2 pendant=pane-.15*ray-vec2(.27+.41*step(.45,draw),.58+.23*draw);
    if(mod(seed,4.)>0. && pendant.y>0.){
      float body=abs(pendant.x)+pendant.y*.39;
      if(pendant.y<.112 && body<.101){
        room=mix(vec3(.56,.35,.14),vec3(.20,.126,.091),pendant.y*8.);
        light=pendant.y<.029 ? 1.5 : .85;
      }else if(abs(pendant.x)<.005) {room*=.25;light*=.2;}
    }
  }
  #ifdef TIRANA_KIT_ROOM
    float depth=min(sideT.x,sideT.y);
    if(depth<.51+aa){
      vec2 hit=pane-depth*ray;
      float reveal=1.-smoothstep(.51-aa,.51+aa,depth);
      vec3 plane;
      if(sideT.x<sideT.y){
        float baseboard=1.-smoothstep(-.19-aa,-.19+aa,hit.y);
        plane=plaster*(.75-depth*.87)*(1.-.62*baseboard);
      }else if(ray.y<0.){
        plane=vec3(.168,.156,.133)*(.84-.82*depth);
        float fillet=1.-smoothstep(.016,.034+aa,abs(.46-depth));
        plane*=1.-.3*fillet;
      }else{
        float joint=abs(fract(hit.x*6.)-.5);
        plane=vec3(.135,.078,.043)*(.94-depth)*(1.-.35*smoothstep(.42,.49,joint));
      }
      room=mix(room,plane,reveal);
      light=mix(light,.28,reveal);
    }
  #endif
  // View-dependent reflection, drawn in front of the room.
  float sky=smoothstep(.04,.91,pane.y-.53*eye.y);
  float paintedSkyDaylight=1.;
  #ifdef TIRANA_KIT_WEATHER_GLASS
    // Match the projected pane's incident-light reduction, but only for
    // the already marked ordinary apartment glass (not generic/legacy).
    if(ordinaryWeather)paintedSkyDaylight=1.-.84*clamp(tiranaGlassWeather.y,0.,1.)*smoothstep(.06,.60,reflectionRay.y);
  #endif
  room+=base*(.08+.41*sky*paintedSkyDaylight)+vec3(.028,.051,.076)*sky*paintedSkyDaylight;
  float side=.5-abs(pane.x-.5);
  bool slim=!furnished && (style==3. || style==5.);
  float fabricCoverage=0.;
  if(!slim && draw>.26){
    float cloth=1.-smoothstep(.21-aa,.21+aa,side+.065*pane.y-.13*draw);
    float fold=abs(fract(pane.x*12.+pane.y*.18)-.5)-.25;
    vec3 fabric=draw>.74 ? vec3(.311,.189,.138) : vec3(.418,.393,.333);
    room=mix(room,fabric*(.85+fold*(1.-smoothstep(.012,.07,aa))),cloth*.88);
    light*=1.-cloth*.64;
    fabricCoverage=cloth;
  }
  float shade=0.;
  float shutterBottom=1.;
  if(!slim && seed<16.){
    float drop=.09+.043*seed;
    shutterBottom=1.-drop;
    shade=smoothstep(shutterBottom-aa,shutterBottom+aa,pane.y);
    float ridge=(fract(pane.y*23.)-.5)*(1.-smoothstep(.009,.028,aa));
    vec3 slats=style==2.?vec3(.135,.212,.18):style==1.?vec3(.42,.319,.224):vec3(.35,.358,.33);
    float finish=1.+.43*ridge;
    #if defined(TIRANA_KIT_WEATHER_GLASS) && defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED)
      if(ordinaryWeather && shade>.001)finish=shutterFinish(reflectionRay,pane.y,shutterBottom,aa,finish);
    #endif
    room=mix(room,slats*finish,shade);
    light*=1.-shade;
  }
  float occlusion=.44+.56*smoothstep(.012,.128,min(side,1.-pane.y));
  #ifdef TIRANA_KIT_ROOM
    // Follow the actual Blender mullion (55 mm) and transom (35 mm,
    // centred 100 mm above mid-height). Shade the glass next to each
    // frame and keep a narrow highlight on the edge of the rubber seal.
    vec2 bar=abs((pane-.5)*vec2(1.34,1.51)-vec2(0.,.10))-vec2(.0275,.0175);
    float gap=min(min(bar.x,bar.y),min(side*1.34,min(pane.y,1.-pane.y)*1.51));
    float footprint=max(1.34*pixel.x,1.51*pixel.y);
    float closeUp=1.-smoothstep(.018,.062,footprint);
    float gasket=1.-smoothstep(.009-footprint,.009+footprint,gap);
    float rim=1.-smoothstep(.001,.004+footprint,abs(gap-.014));
    float contact=1.-smoothstep(.0,.075+footprint,gap);
    occlusion*=1.-closeUp*(.49*gasket+.29*contact);
    // Reflect a broad sky and darker street in front of the recessed
    // surface. Use local view direction so adjacent panes agree as the
    // camera passes. Exterior blinds stay matte.
    float horizon=.10+.047*sin(5.*eye.x)+.024*sin(13.*eye.x+.67);
    float visibleSky=smoothstep(horizon-.04,horizon+.075,-eye.y);
    vec3 reflection=mix(vec3(.028,.039,.042),mix(vec3(.42,.49,.53),
      vec3(.13,.22,.31),smoothstep(.12,.86,-eye.y)),visibleSky);
    float edge=1.-clamp(eye.z,0.,1.);
    float strength=(.19+.63*edge*edge*edge)*(1.-shade);
    #ifdef TIRANA_KIT_WEATHER_GLASS
      if(ordinaryWeather){
        #if defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED)
          // The kit's pane size, bar widths and centre are in metres.
          vec2 size=vec2(1.34,1.51);
          vec2 depth=vec2(.065+.11*fabricCoverage)/size;
          float sunlight=frameSunlight(reflectionRay,pane-depth*ray,depth,0.,
            vec2(.5)+vec2(0.,.10)/size,vec2(.0275,.0175)/size,aa,shutterBottom);
          room*=mix(1.,sunlight,1.-shade);
        #endif
        room=tiranaWindowReflection(reflectionRay,eye.z,room,(1.-shade)*(1.-.30*fabricCoverage))+.054*rim*closeUp;
      }else
    #endif
        room=mix(room,reflection,strength)+.054*rim*closeUp;
    light*=1.-.48*strength;
  #endif
  return vec4(room*occlusion,light*occlusion);
}`;

/** The Blender kit has local vertices and instance transforms. The older
 * apartment blocks bake each pane's yaw and position into one merged mesh. */
export function roomGlass(m:T.MeshStandardMaterial,layout:'kit'|'housing',weather?:StreetGlassWeather){
  const merged=layout==='housing';
  m.name=merged?'Tirana:aged-apartment-panes':'Tirana:apartment-panes';
  m.userData.environmentWindow=true;
  const weatherGlass=!merged&&!!weather;
  m.customProgramCacheKey=()=>merged?'tirana-aged-apartment-panes-v2':weatherGlass?'tirana-apartment-weather-panes-v2'+streetSkyKey(weather):'tirana-apartment-panes-v4';
  m.onBeforeCompile=shader=>{
    if(weatherGlass){
      shader.uniforms.tiranaGlassWeather=weather;
      bindStreetSky(shader,weather);
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float cityBay;
        varying vec3 vTiranaPane;
        varying vec3 vRoomEye;`)
      .replace('#include <project_vertex>',merged?`#include <project_vertex>
        vTiranaPane=vec3(uv,cityBay);
        vRoomEye=vec3(0.,0.,1.);
        if(cityBay>.5){
          vec3 across=vec3(normal.z,0.,-normal.x);
          mat3 localFrame=mat3(modelViewMatrix)*mat3(across,vec3(0.,1.,0.),normal);
          vRoomEye=-mvPosition.xyz*mat3(normalize(localFrame[0]),normalize(localFrame[1]),normalize(localFrame[2]));
        }`:`#include <project_vertex>
        vTiranaPane=vec3(position.xy/vec2(1.34,1.51)+.5,cityBay*step(.9,normal.z));
        mat3 localFrame=mat3(modelViewMatrix)*mat3(instanceMatrix);
        vRoomEye=-mvPosition.xyz*mat3(normalize(localFrame[0]),normalize(localFrame[1]),normalize(localFrame[2]));`);
    // windowLighting uses this same per-flat code for night occupancy.
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        #define TIRANA_UPPER_PANES
        varying vec3 vTiranaPane;
        varying vec3 vRoomEye;
        ${merged?'':'#define TIRANA_KIT_ROOM'}
        ${weatherGlass?'#define TIRANA_KIT_WEATHER_GLASS\nuniform vec2 tiranaGlassWeather;\n'+windowReflectionGLSL:''}
        ${roomLightGLSL}
        ${flatGLSL}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 panePixel=max(fwidth(vTiranaPane.xy),vec2(.001));
        float paneLight=${merged?'1.':'0.'};
        if(vTiranaPane.z>.5) {
          float detail=1.-smoothstep(38.,82.,length(vViewPosition));
          paneLight=.52;
          if(detail>0.){
            vec3 reflectionRay=vec3(0.,0.,1.);
            #if defined(TIRANA_KIT_WEATHER_GLASS) && !defined(FLAT_SHADED)
              if(vTiranaPane.z>=511.5)reflectionRay=reflect(-normalize(vViewPosition),normalize(vNormal))*mat3(viewMatrix);
            #endif
            vec4 flatColor=apartmentInterior(vTiranaPane.xy,normalize(vRoomEye),floor(vTiranaPane.z+.5),panePixel,diffuseColor.rgb,reflectionRay);
            diffuseColor.rgb=mix(diffuseColor.rgb,flatColor.rgb,detail);
            paneLight=mix(paneLight,flatColor.a,detail);
          }
        }`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        #ifdef TIRANA_KIT_WEATHER_GLASS
          // The old Blender pane is 50% metal. Ordinary mineral glass is
          // dielectric, matching the existing distant residential finish.
          // Keep the far-tier and every unmarked material response unchanged.
          if(vTiranaPane.z>=511.5)
            metalnessFactor*=smoothstep(38.,82.,length(vViewPosition));
        #endif`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=paneLight;');
  };
  return m;
}

// Local y=0 sits on the Blender sill. The tapered clay box stays behind
// its front edge. Geraniums spill over it on the street side.
function geraniums(){
  type Point=[number,number,number];
  const positions:number[]=[],colors:number[]=[];
  const color=new T.Color();
  function tri(a:Point,b:Point,c:Point,paint:number){
    positions.push(...a,...b,...c);
    color.setHex(paint);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  function strip(y:number,w:number,d:number,high:number,w2:number,d2:number,paint:number){
    const ends=[[-1,1],[1,1],[1,-1],[-1,-1]];
    const at=(i:number,height:number,half:number,depth:number):Point=>
      [ends[i%4][0]*half,height,.255+ends[i%4][1]*depth];
    for(let i=0;i<4;i++){
      const a=at(i,y,w,d),b=at(i+1,y,w,d),c=at(i+1,high,w2,d2),e=at(i,high,w2,d2);
      tri(a,b,c,paint);tri(a,c,e,paint);
    }
  }
  strip(0,.46,.047,.166,.493,.061,0xb7613d);
  strip(.145,.509,.069,.191,.509,.069,0xe69361);
  tri([-.51,.19,.186],[.51,.19,.186],[.51,.19,.324],0x483223);
  tri([-.51,.19,.186],[.51,.19,.324],[-.51,.19,.324],0x483223);
  for(let i=0;i<5;i++){
    const x=(i-2)*.193,y=.35+.07*Math.sin(i*4);
    for(let j=0;j<8;j++){
      const a=j*2.4+i;
      const tip:Point=[x+.135*Math.cos(a),y+.087*Math.cos(j*3),.29+.096*Math.sin(a)];
      tri([x-.045,.18,.27],tip,[x+.064,.205,.31],j%2?0x618733:0x3d6829);
    }
    if(i%2===0){
      for(let j=0;j<7;j++){
        const petal=(a:number):Point=>[x+.079*Math.cos(a),y+.075*Math.sin(a),.37+.025*Math.sin(2*a)];
        tri([x,y,.41],petal(.898*j),petal(.898*(j+1)),j%3?0xff645a:0xfecfc0);
      }
    }else{
      const low=y-.35;
      tri([x-.04,.21,.29],[x+.035,.2,.31],[x,low,.373],0x39552a);
      for(let j=0;j<5;j++){
        const h=.197+(low-.197)*j/5;
        tri([x,h,.341],[x+.103*(j%2?1:-1),h-.03,.398],[x,h-.065,.385],0x648736);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

const fullCount=64,lowCount=18;
type Boxes=T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>;

/** One extra instance value per existing glass and a single optional near batch. */
export class HomeWindows {
  private material?:T.MeshStandardMaterial;
  private codes?:T.InstancedBufferAttribute;
  private boxes?:Boxes;
  private mount=new T.Object3D();
  private color=new T.Color();
  private used=0;

  constructor(private parent:T.Group,private weather?:StreetGlassWeather){}

  bind(mesh:T.InstancedMesh){
    if(!(mesh.material instanceof T.MeshStandardMaterial))return;
    this.material??=roomGlass(mesh.material.clone(),'kit',this.weather);
    mesh.material=this.material;
    this.codes=new T.InstancedBufferAttribute(new Uint16Array(mesh.instanceMatrix.count),1);
    this.codes.setUsage(T.DynamicDrawUsage);
    mesh.geometry.setAttribute('cityBay',this.codes);
  }

  setNightWindows(){
    if(this.material)setRacingWindowLight(this.material);
  }

  include(index:number,p:Bay,viewer:{x:number;z:number},battery:boolean,ordinaryWeather=false){
    const code=kitPaneCode(p);
    this.codes?.setX(index,this.weather&&ordinaryWeather&&p.flat&&code>0&&code<256?code+512:code);
    if(!p.flat?.sill||code%4!==1||this.used>=(battery?lowCount:fullCount))return;
    const dx=viewer.x-p.x,dz=viewer.z-p.z;
    const distance=battery?24:42;
    // The shared streaming focus may sit on the wall under the free
    // camera. Use the same half-metre tolerance as the balcony layer.
    if(dx*dx+dz*dz+p.y*p.y>distance*distance||dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)<-.5)return;
    if(!this.boxes){
      const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
      const mesh=this.boxes=new T.InstancedMesh(geraniums(),m,fullCount);
      mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
      mesh.name='Tirana:geranium-sills';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.parent.add(mesh);
    }
    const width=p.scaleX??1,offset=width*(((code>>2)%3)-1)*.185;
    this.mount.position.set(p.x+offset*Math.cos(p.yaw),p.y-.85*(p.scaleY??1),p.z-offset*Math.sin(p.yaw));
    this.mount.rotation.y=p.yaw;
    this.mount.scale.set(width*(.77+.075*((code>>3)%4)),.8+.079*((code>>2)%5),1);
    this.mount.updateMatrix();
    this.boxes.setMatrixAt(this.used,this.mount.matrix);
    this.boxes.setColorAt(this.used++,this.color.setHex([0xffe9c5,0xffecfc,0xf3ffff,0xe4f6e1][(code>>2)%4]));
  }

  flush(){
    if(this.codes)this.codes.needsUpdate=true;
    const m=this.boxes;
    if(m){
      m.count=this.used;m.visible=this.used>0;
      if(m.visible){m.instanceMatrix.needsUpdate=true;m.instanceColor!.needsUpdate=true;}
    }
    this.used=0;
  }

  dispose(){
    this.material?.dispose();this.material=undefined;this.codes=undefined;
    const m=this.boxes;
    if(m){m.removeFromParent();m.geometry.dispose();m.material.dispose();m.dispose();this.boxes=undefined;}
  }
}
