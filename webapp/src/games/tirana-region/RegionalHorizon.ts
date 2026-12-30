import * as T from 'three';
import {TERRAIN_ATTRIBUTION,TRAVEL_BOUNDS} from '../tirana-east/terrainCore.mjs';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {HORIZON_MARGIN,regionalRings} from './horizonCore.mjs';

const vertexShader=`
  attribute vec4 relief;
  uniform vec3 observer;
  uniform vec3 haze;
  uniform vec3 sun;
  uniform float visibilityLoss;
  varying vec3 ridge;
  varying vec3 land;
  void main(){
    vec3 ray=position-observer;
    float dist=length(ray.xz);
    bool skirt=relief.w<-.95;
    if(skirt)ray.y=min(ray.y-.1*dist,-.18*dist);
    // Only the viewing direction matters. Keep the angular height of every
    // surveyed point even in street modes with very short clipping ranges.
    gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*ray,1.);
    gl_Position.z=gl_Position.w*.999999;

    // Slope, aspect and height are derived from the same mesh as the silhouette.
    land.xy=position.xz*.014+position.y*vec2(.004,.018);
    land.z=0.;
    if(skirt){ridge=haze;return;}
    float rock=smoothstep(.06,.31,1.-relief.y)*.75+smoothstep(950.,1580.,position.y)*.25;
    float light=max(0.,dot(relief.xyz,sun));
    float day=smoothstep(.014,.42,dot(haze,vec3(.21,.72,.07)));
    vec3 albedo=mix(vec3(.035,.079,.068),vec3(.31,.277,.242),rock);
    vec3 hill=mix(vec3(.003,.008,.017),albedo*(.43+1.4*light+.38*relief.w),day);

    // Aerial perspective across kilometres is separate from local street
    // fog. More distant ridges converge on the game's current horizon colour.
    float contrast=exp(-dist*visibilityLoss)*(.56+.39*smoothstep(0.,.10,ray.y/dist));
    vec3 scatter=haze*vec3(.46,.71,.985);
    hill=mix(hill,scatter,.4*day*smoothstep(900.,15500.,dist));
    ridge=mix(haze,hill,contrast);
    land.z=day*contrast;
  }
`;
const fragmentShader=`
  varying vec3 ridge;
  varying vec3 land;
  uniform bool detailed;
  // Low-frequency vegetation variation in map coordinates. Filter distant
  // detail to avoid flicker in motion. Battery mode skips this entirely.
  float hash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float mottling(vec2 p){
    vec2 q=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(q),hash(q+vec2(1.,0.)),f.x),
               mix(hash(q+vec2(0.,1.)),hash(q+1.),f.x),f.y)-.5;
  }
  void main(){
    vec3 color=ridge;
    if(detailed){
      float fade=1.-smoothstep(.38,1.7,length(fwidth(land.xy)));
      color+=land.z*fade*.057*mottling(land.xy);
    }
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pages follow the original painter order. The skirt is displaced vertically
// in the shader so it always stays in the draw. These are immutable DEM data,
// independent of the animated street meshes and of the sun shadow pass.
function ringPages(positions:Float32Array,relief:Int8Array,indices:Uint16Array,start:number,end:number){
  const pages=[];
  const vertex=new T.Vector3();
  for(let i=start;i<end;i+=48*6){
    const stop=Math.min(i+48*6,end);
    const bounds=new T.Box3();
    let skirt=false;
    for(let j=i;j<stop;j++){
      const k=indices[j];
      if(relief[4*k+3]===-127){skirt=true;break;}
      bounds.expandByPoint(vertex.fromArray(positions,3*k));
    }
    // Give float shader transforms a little room at the clip boundary.
    pages.push({start:i,end:stop,bounds:skirt ? null : bounds.expandByScalar(.5),visible:false});
  }
  return pages;
}

class HorizonView {
  readonly index:T.BufferAttribute;
  private readonly pages;
  private readonly clip=new T.Matrix4();
  private readonly previous=new T.Matrix4();
  private readonly frustum=new T.Frustum();
  private quality=-1;
  private count=0;

  constructor(positions:Float32Array,relief:Int8Array,private readonly source:Uint16Array,fullCount:number){
    this.pages=[ringPages(positions,relief,source,0,fullCount),
                ringPages(positions,relief,source,fullCount,source.length)];
    this.index=new T.BufferAttribute(new Uint16Array(fullCount),1).setUsage(T.DynamicDrawUsage);
  }

  select(camera:T.Camera,world:T.Matrix4,eye:T.Vector3,detailed:boolean){
    // Match mat3(modelViewMatrix) * (position - observer), not the ordinary
    // street frustum. The shader replaces clip Z, so near/far never reject a hill.
    const clip=this.clip.multiplyMatrices(camera.matrixWorldInverse,world);
    const m=clip.elements;
    clip.setPosition(-(m[0]*eye.x+m[4]*eye.y+m[8]*eye.z),
                     -(m[1]*eye.x+m[5]*eye.y+m[9]*eye.z),
                     -(m[2]*eye.x+m[6]*eye.y+m[10]*eye.z));
    clip.premultiply(camera.projectionMatrix);
    const quality=detailed?0:1;
    let changed=this.quality!==quality;
    if(!changed && clip.equals(this.previous))return this.count;
    this.previous.copy(clip);
    this.quality=quality;
    const frustum=this.frustum.setFromProjectionMatrix(clip);
    frustum.planes[4].constant=frustum.planes[5].constant=Infinity;
    const pages=this.pages[quality];
    for(const page of pages){
      const visible=!page.bounds || frustum.intersectsBox(page.bounds);
      if(visible!==page.visible){page.visible=visible;changed=true;}
    }
    if(changed){
      let n=0;
      const out=this.index.array;
      for(const page of pages)if(page.visible){
        for(let i=page.start;i<page.end;i++)out[n++]=this.source[i];
      }
      this.count=n;
      this.index.clearUpdateRanges();
      this.index.addUpdateRange(0,n);
      this.index.needsUpdate=true;
    }
    return this.count;
  }
}

/** Camera-relative background for both Tirana games. Absolute metres above
 * sea level are for this visual layer only. No road or collision geometry. */
export class RegionalHorizon {
  readonly group=new T.Group();
  private readonly observer=new T.Vector3();
  private readonly haze=new T.Color(0xced5cf);
  private readonly sun=new T.Vector3(-.8,.5,-.3).normalize();
  private mesh?:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  private fullCount=0;
  private dead=false;
  constructor(private readonly cullRings=false){
    this.group.name='Tirana:regional-DEM-horizon';
    this.group.userData.attribution=TERRAIN_ATTRIBUTION;
    this.group.visible=false;
  }
  private build(){
    const {positions,indices,relief,fullCount}=regionalRings();
    this.fullCount=fullCount;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('relief',new T.BufferAttribute(relief,4,true));
    const view=this.cullRings ? new HorizonView(positions,relief,indices,fullCount) : undefined;
    geometry.setIndex(view?.index ?? new T.BufferAttribute(indices,1));
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader,depthWrite:false,
      uniforms:{
        observer:{value:this.observer},haze:{value:this.haze},sun:{value:this.sun},
        visibilityLoss:{value:.000065},detailed:{value:true}
      }
    });
    material.userData.tiranaAbsolute=true;
    const mesh=this.mesh=new T.Mesh(geometry,material);
    mesh.name='Tirana:Mapzen distant hills';
    mesh.frustumCulled=false;
    mesh.raycast=()=>{};
    mesh.renderOrder=-950; // after the cinematic sky (-1000), before street detail
    let host:T.Scene|undefined,weather:T.Object3D|undefined;
    mesh.onBeforeRender=(_renderer,scene,camera)=>{
      // Racing streams scenery at 180 ms intervals. Follow its actual render
      // camera between those updates to keep parallax and eye height smooth.
      this.group.worldToLocal(camera.getWorldPosition(this.observer));
      this.observer.y+=cityAltitude(this.observer.x,this.observer.z);
      if(view){
        const count=view.select(camera,mesh.matrixWorld,this.observer,material.uniforms.detailed.value);
        geometry.setDrawRange(0,count);
      }
      // Street weather is evaluated after the city tick. Read its current
      // fog and sun here so time-of-day changes apply on the same frame.
      if(host!==scene){
        host=scene;
        weather=scene.children.find(o=>o.name==='Tirana:cinematic-weather-and-time');
      }
      if(scene.fog)this.haze.copy(scene.fog.color);
      else if(scene.background instanceof T.Color)this.haze.copy(scene.background);
      const atmosphere=weather?.userData.environment;
      if(atmosphere){
        const angle=(atmosphere.hour-6)*Math.PI/12;
        this.sun.set(Math.cos(angle),Math.max(.08,atmosphere.sunHeight),Math.sin(angle)*.65).normalize();
      }
      // Racing has a fixed, dense local fog even on a clear day. Only the
      // street weather profile uses fog density as a visibility measure.
      const fog=scene.fog instanceof T.FogExp2 ? scene.fog.density : 0;
      material.uniforms.visibilityLoss.value=.000055+Math.max(0,fog-(atmosphere ? .00038 : .0017))*.18;
    };
    this.group.add(mesh);
  }
  update(viewer:T.Vector3,camera:T.PerspectiveCamera,battery=false){
    if(this.dead)return;
    const [west,north,east,south]=TRAVEL_BOUNDS;
    const pad=HORIZON_MARGIN/2;
    this.group.visible=camera.far>120 && viewer.x>=west-pad && viewer.x<=east+pad &&
      viewer.z>=north-pad && viewer.z<=south+pad && Number.isFinite(viewer.y);
    if(!this.group.visible)return;
    if(!this.mesh)this.build();
    this.observer.set(viewer.x,viewer.y+cityAltitude(viewer.x,viewer.z),viewer.z);
    const geometry=this.mesh!.geometry;
    this.mesh!.material.uniforms.detailed.value=!battery;
    if(!this.cullRings)geometry.setDrawRange(battery?this.fullCount:0,battery?geometry.index!.count-this.fullCount:this.fullCount);
  }
  dispose(){
    if(this.dead)return;
    this.dead=true;
    this.group.removeFromParent();
    this.group.clear();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
    this.mesh=undefined;
  }
}
