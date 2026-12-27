import * as T from 'three';
import {EnvironmentMaterials} from '../tirana-environment/EnvironmentMaterials';

// The GLB stores each named part about its own pivot. The offline fallback
// already uses the module's frame. Project once in that common frame, never
// once per instance. All parts keep their original silhouettes and normals.
function projectPart(geometry:T.BufferGeometry,local:T.Matrix4,stone:boolean) {
  const {position,normal}=geometry.attributes;
  const point=new T.Vector3(),direction=new T.Vector3();
  const coordinates=new T.BufferAttribute(new Float32Array(position.count*(stone?2:3)),stone?2:3);
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(local);
    if(!stone){coordinates.setXYZ(i,point.x,point.y,point.z);continue;}
    direction.fromBufferAttribute(normal,i).transformDirection(local);
    // Keep grain on the end caps and underside instead of stretching an
    // elevation through the slab. The scan covers about one metre.
    const u=Math.abs(direction.x)>.65 ? -point.z : point.x;
    const v=Math.abs(direction.y)>.65 ? point.z : point.y;
    coordinates.setXY(i,u,v);
  }
  geometry.setAttribute(stone?'uv':'fittingPoint',coordinates);
}

function castFinish(shader:Parameters<T.Material['onBeforeCompile']>[0]) {
  // Vary the sample on repeated floors. Do not use gl_InstanceID, because
  // nearby modules are sorted again whenever the camera moves.
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    #ifdef USE_INSTANCING
      vec2 castOffset=fract(instanceMatrix[3].xz*.73+instanceMatrix[3].y*vec2(.13,.29));
      vMapUv+=castOffset;
      vNormalMapUv+=castOffset;
      vRoughnessMapUv+=castOffset;
    #endif`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    float castDetail=1.-smoothstep(10.*10.,34.*34.,dot(vViewPosition,vViewPosition));
    vec3 castSample=texture2D(map,vMapUv).rgb;
    diffuseColor.rgb*=mix(vec3(1.),clamp(castSample*2.02,.48,1.23),castDetail);`)
    .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.89,clamp(roughnessFactor,.61,.98),castDetail);`);
}

// The existing steel bars sit in front of the grille. Shade a recessed fan
// behind them and pressed louvers on the service panel, without new geometry.
function condenserFinish(shader:Parameters<T.Material['onBeforeCompile']>[0]){
  shader.vertexShader='attribute vec3 fittingPoint; varying vec3 vFitting;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvFitting=fittingPoint;');
  shader.fragmentShader='varying vec3 vFitting;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 p=vFitting;
    vec3 pixel=max(fwidth(p),vec3(.0001));
    float aa=max(pixel.x,pixel.y);
    float close=1.-smoothstep(.008,.031,aa);
    if(p.z>.503){
      vec2 q=p.xy-vec2(.1,0.);
      float r=length(q);
      float ring=1.-smoothstep(.18-aa,.18+aa,r);
      float hub=1.-smoothstep(.038-aa,.038+aa,r);
      float blade=smoothstep(-.2,.15,sin(5.*atan(q.y,q.x+.00001)+r*14.));
      float grille=1.-smoothstep(.0007,.002+aa,abs(fract(r*55.)-.5)/55.);
      vec3 vanes=vec3(.019,.025,.028)*(.55+.63*blade)+vec3(.088,.092,.085)*hub;
      vec3 grill=mix(vec3(.29,.31,.295),vanes,ring)+vec3(.12)*grille*ring*close;
      diffuseColor.rgb=mix(vec3(.075,.088,.091),grill,close);
    }else{
      bool side=abs(p.x)>.39;
      vec2 uv=vec2(side?p.z-.3:p.x+.253,p.y);
      float blur=side?max(pixel.y,pixel.z):aa;
      float visibility=1.-smoothstep(.008,.034,blur);
      float slot=(1.-smoothstep(.08-blur,.08+blur,abs(uv.x)))*
                 (1.-smoothstep(.143-blur,.143+blur,abs(uv.y)));
      float lip=fract(uv.y*38.);
      float louvre=.33+.67*smoothstep(.22,.68,lip);
      float seam=1.-smoothstep(.001,.003+blur,abs(p.x+.154));
      float bolts=length(abs(uv)-vec2(.094,.214));
      float screw=1.-smoothstep(.006,.009+blur,bolts);
      float edge=1.-smoothstep(-.25,-.16,p.y);
      diffuseColor.rgb*=mix(1.,(1.-.43*seam-.62*screw)*mix(1.,louvre,slot),visibility);
      diffuseColor.rgb*=vec3(.95,.945,.90)*(1.-.18*edge);
    }`);
}

// Distances use the real frame sections, including the off-centre transom.
// One profile for all instances. A derivative bump lets the small bevels
// catch directional light without adding tessellation to the kit.
function sashFinish(shader:Parameters<T.Material['onBeforeCompile']>[0]){
  shader.vertexShader='attribute vec3 fittingPoint; varying vec3 vSash;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvSash=fittingPoint;');
  shader.fragmentShader='varying vec3 vSash;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 section=abs(vSash.xy);
    float door=step(.21,vSash.z);
    vec2 opening=mix(vec2(.7,.79),vec2(.9875,1.145),door);
    vec2 reveal=section-opening;
    float rim=max(reveal.x,reveal.y);
    float rail=mix(.0275,.0325,door)-section.x;
    if(door<.5) rail=max(rail,.0175-abs(vSash.y-.10));
    float edge=rim>=0. ? min(rim,.07-rim) : rail;
    vec3 footprint=fwidth(vSash);
    float aa=max(.0001,max(footprint.x,footprint.y));
    float finish=(1.-smoothstep(.006,.021,aa))*step(mix(.174,.244,door),vSash.z)
                 *(1.-smoothstep(.0001,.002,footprint.z));
    float bead=1.-smoothstep(.001,.002+aa,abs(edge-.009));
    float mitre=(1.-smoothstep(.0006,.0016+aa,abs(reveal.x-reveal.y)))*step(.0,rim);
    float rebate=1.-smoothstep(.002,.005+aa,edge);
    diffuseColor.rgb*=1.-finish*(.34*bead+.35*mitre+.41*rebate);
    float cover=1.-smoothstep(.0,.19,opening.y+.07-vSash.y);
    diffuseColor.rgb*=1.-mix(.28,.48,door)*cover;
    float height=finish*(.003*smoothstep(0.,.006,edge)-.0012*bead-.0007*mitre);
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 sx=-dFdx(vViewPosition),sy=-dFdy(vViewPosition);
    vec3 du=cross(sy,normal),dv=cross(normal,sx);
    float det=dot(sx,du);
    vec3 slope=dFdx(height)*du+dFdy(height)*dv;
    normal=normalize(normal-sign(det)*slope/max(abs(det),1.e-9));
  `);
}

type Batch={mesh:T.InstancedMesh; original:T.Material|T.Material[]; finish:T.MeshStandardMaterial};

export class FacadeHardware {
  private batches:Batch[]=[];
  private surfaces=new EnvironmentMaterials(true,true);
  private scan?:T.MeshStandardMaterial;
  private stone=new T.MeshStandardMaterial({name:'Tirana:cast-ledges',color:new T.Color(.67,.64,.58),roughness:.89});
  private sash=new T.MeshStandardMaterial({name:'Tirana:profiled-sash',color:0xe2e6e2,roughness:.46,metalness:.09});
  private condenser=new T.MeshStandardMaterial({name:'Tirana:condenser',color:new T.Color(.76,.79,.76),roughness:.58,metalness:.12});

  constructor(){
    this.stone.onBeforeCompile=castFinish;
    this.sash.onBeforeCompile=sashFinish;
    this.condenser.onBeforeCompile=condenserFinish;
  }
  bind(mesh:T.InstancedMesh,model:string,part:string,local:T.Matrix4){
    const stone=part==='stone';
    const sash=part==='frame'&&(model==='window_bay'||model==='entrance_bay');
    if(!stone&&!sash&&!(model==='air_conditioner'&&(part==='frame'||part==='dark')))return;
    projectPart(mesh.geometry,local,stone);
    this.batches.push({mesh,original:mesh.material,finish:stone?this.stone:sash?this.sash:this.condenser});
  }
  reset(){this.batches.length=0;}
  update(battery:boolean){
    if(!battery&&typeof document!=='undefined'&&this.batches.some(b=>b.finish===this.stone&&b.mesh.count))
      this.scan??=this.surfaces.create('rough_concrete');
    const scan=this.scan;
    if(!this.stone.map&&scan?.map&&scan.normalMap&&scan.roughnessMap){
      this.stone.map=scan.map;
      this.stone.normalMap=scan.normalMap;
      this.stone.normalScale.set(.31,.31);
      this.stone.roughnessMap=scan.roughnessMap;
      this.stone.needsUpdate=true;
    }
    for(const b of this.batches)
      b.mesh.material=battery||(b.finish===this.stone&&!this.stone.map) ? b.original : b.finish;
  }
  dispose(){
    this.reset();
    this.surfaces.dispose();
    this.stone.dispose();
    this.condenser.dispose();
    this.sash.dispose();
  }
}
