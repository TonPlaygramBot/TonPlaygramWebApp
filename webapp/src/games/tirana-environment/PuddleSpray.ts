import * as T from 'three';

// Shared verbatim by the puddle normal and the airborne droplets. Pool centres
// are stable world coordinates, independent of streaming order and camera cuts.
// xy is the signed circle UV, z is the fraction of this 0.6 s impact cycle.
export const puddleImpactGLSL=`
  float puddlePhase(vec2 worldXZ){
    return fract(dot(worldXZ,vec2(.7531,.2357)));
  }
  vec3 puddleImpact(float phase,float site,float seconds,float extent){
    float cycle=seconds/.6+phase+site/3.;
    float tick=mod(floor(cycle),251.);
    vec2 jitter=fract(phase*vec2(13.47,37.19)+site*vec2(.363,.709)+tick*vec2(.61803,.41421))-.5;
    return vec3(jitter*(.55*extent),fract(cycle));
  }`;

const sprayVertex=puddleImpactGLSL+`
  attribute mat4 poolTransform;
  attribute float sprayFill;
  uniform float puddleTime,puddleRain,reach,screenHeight;
  varying float opacity;
  void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    opacity=0.;
    if(sprayFill<=.12 || puddleRain<=.015) return;
    vec4 centre=modelViewMatrix*poolTransform[3];
    float distanceToPool=length(centre.xyz);
    if(distanceToPool>=reach || centre.z>2.) return;
    float phase=puddlePhase(poolTransform[3].xz);
    vec3 impact=puddleImpact(phase,position.x,puddleTime,sprayFill);
    float t=impact.z*.6;
    float seed=fract(position.y*.347+position.x*.751+phase*3.);
    float lift=t*(.71+seed*.42-4.905*t);
    if(lift<=0.) return;
    float angle=position.y*2.0943951+phase*6.2831853+position.x;
    vec2 axis=vec2(cos(angle),sin(angle));
    // Preserve metres on stretched pools. Even diagonally, travel stays
    // inside the shortest scalloped edge (.39 + .16 < .62 of the fill).
    float metres=length(poolTransform[0].xyz*axis.x-poolTransform[2].xyz*axis.y);
    float travel=min(.16*sprayFill,t*(.34+.17*seed)/max(.001,metres));
    vec2 uv=impact.xy+axis*travel;
    // CircleGeometry receives rotateX(-pi/2), so +V becomes local -Z.
    // CityRelief uses this same projection hook for the supporting water mesh.
    vec3 transformed=(poolTransform*vec4(uv.x,lift,-uv.y,1.)).xyz;
    #include <project_vertex>
    float pixels=screenHeight*projectionMatrix[1][1]*(.005+.003*seed)/max(.5,-mvPosition.z);
    gl_PointSize=clamp(pixels,1.1,6.);
    opacity=smoothstep(.12,.46,sprayFill)*smoothstep(.015,.78,puddleRain)
      *smoothstep(0.,.012,lift)*(1.-smoothstep(.49*reach,reach,distanceToPool));
  }`;

const sprayFragment=`
  varying float opacity;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float bead=1.-smoothstep(.12,.5,length(p));
    float glint=1.-smoothstep(.0,.23,length(p-vec2(-.10,.12)));
    gl_FragColor=vec4(vec3(.51,.67,.79)+glint*.47,opacity*bead*.82);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** A single point batch shares the active water matrices and fill buffer.
 * Only the nearest pools are admitted. No particle list or CPU animation. */
export class PuddleSpray {
  readonly mesh:T.Points<T.InstancedBufferGeometry,T.ShaderMaterial>;
  private readonly size=new T.Vector2();
  constructor(private readonly pools:T.InstancedMesh,fill:T.InstancedBufferAttribute,
    time:{value:number},private readonly rain:{value:number}){
    const geometry=new T.InstancedBufferGeometry();
    // Three impact sites, three beads each. Position stores site and bead IDs.
    geometry.setAttribute('position',new T.Float32BufferAttribute([
      0,0,0, 0,1,0, 0,2,0, 1,0,0, 1,1,0, 1,2,0, 2,0,0, 2,1,0, 2,2,0
    ],3));
    geometry.setAttribute('poolTransform',pools.instanceMatrix);
    geometry.setAttribute('sprayFill',fill);
    geometry.instanceCount=0;
    const material=new T.ShaderMaterial({
      uniforms:{puddleTime:time,puddleRain:rain,reach:{value:15},screenHeight:{value:844}},
      vertexShader:sprayVertex,fragmentShader:sprayFragment,transparent:true,depthWrite:false
    });
    material.userData.tiranaProjectVertex=true;
    this.mesh=new T.Points(geometry,material);
    this.mesh.name='Career · puddle splash';
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.renderOrder=pools.renderOrder+1;
    this.mesh.onBeforeRender=renderer=>{
      material.uniforms.screenHeight.value=renderer.getDrawingBufferSize(this.size).y;
    };
  }
  update(battery=false,eligible=this.pools.count){
    const count=Math.min(this.pools.count,eligible,battery?16:48);
    this.mesh.geometry.instanceCount=count;
    this.mesh.material.uniforms.reach.value=battery?9:15;
    this.mesh.visible=count>0 && this.pools.visible && this.rain.value>.015;
  }
  dispose(){
    this.mesh.removeFromParent();
    // The sector owns these attributes and its renderer may still be alive.
    this.mesh.geometry.deleteAttribute('poolTransform');
    this.mesh.geometry.deleteAttribute('sprayFill');
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
