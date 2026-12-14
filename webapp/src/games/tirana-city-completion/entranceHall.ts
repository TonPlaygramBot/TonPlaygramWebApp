import * as T from 'three';

type Point=[number,number,number];
const GLASS=1,STONE=2,ENAMEL=3,LAMP=4,BRASS=5;
const capacity=18;

// Supplement the same entrance_bay origin in the baked and GLB kits.
// All returns stay inside the original threshold and canopy envelope.
function portalGeometry(){
  const xyz:number[]=[],index:number[]=[],kind:number[]=[],color:number[]=[];
  const rgb=new T.Color();
  function face(a:Point,b:Point,c:Point,d:Point,paint:number,finish:number,shade=1){
    const i=kind.length;
    xyz.push(...a,...b,...c,...d);
    index.push(i,i+1,i+2,i,i+2,i+3);
    rgb.setHex(paint).multiplyScalar(shade);
    for(let j=0;j<4;j++){kind.push(finish);color.push(rgb.r,rgb.g,rgb.b);}
  }
  // Open-backed extrusion with a pitched option for the canopy supports.
  function relief(x:number,y:number,z:number,w:number,h:number,d:number,
                  paint:number,finish=0,rise=0){
    const a:Point=[x-w/2,y-h/2,z],b:Point=[x+w/2,a[1],z];
    const c:Point=[b[0],y+h/2,z],e:Point=[a[0],c[1],z];
    const front=(p:Point):Point=>[p[0],p[1]+rise,z+d];
    const A=front(a),B=front(b),C=front(c),E=front(e);
    face(A,B,C,E,paint,finish);
    face(a,A,E,e,paint,finish,.81);face(B,b,c,C,paint,finish,.81);
    face(E,C,c,e,paint,finish,1.06);face(a,b,B,A,paint,finish,.64);
  }
  const brass=0xd2a663,iron=0x293334;
  for(const sign of [-1,1]){
    // Parallax surface in front of the old smoked glass, behind the handles,
    // leaf panels, grille and address plaque. The centre mullion stays solid.
    const x=.486*sign;
    face([x-.453,-.447,.156],[x+.453,-.447,.156],
      [x+.453,1.124,.156],[x-.453,1.124,.156],0xffffff,GLASS);
    const u=sign*1.213;
    // Recess the intercom on the right. The jamb fits beside the frame.
    relief(u,-.614,.014,.258,.982,.107,0xf7ebd8,STONE);
    relief(u,.741,.014,.258,.96,.107,0xfff6e6,STONE);
    relief(u,.07,.014,.258,.386,sign>0?.039:.107,0xe9dfd1,STONE);
    relief(u,-1.053,.009,.297,.353,.16,0x9e998b,STONE);
    relief(u,-.859,.093,.291,.037,.082,0xc3baae,STONE);
    relief(sign*1.326,.056,.119,.031,1.823,.02,0xefe7d8,STONE);
    relief(u,1.054,.107,.28,.071,.047,0xcec8bb,STONE);
    relief(u,1.194,.114,.299,.076,.074,0xe6d6c0,STONE);
    // A pair of weathered metal brackets and a tie under the soffit.
    relief(u,.954,.119,.053,.057,.55,iron,0,.255);
    relief(u,1.213,.125,.061,.042,.577,iron);
    // Slatted soffit highlights flank the recessed light.
    for(let i=0;i<3;i++)relief(sign*(.526+.25*i),1.256,.215,.028,.026,.523,0xb09069);
    relief(sign*1.212,1.193,.827,.126,.045,.014,brass,BRASS);
  }
  // Walled sconce opposite the intercom. Its louvres and light share
  // the same draw with the soffit lamp and the brass-edged enamel fascia.
  relief(-1.204,.611,.112,.166,.31,.047,iron);
  relief(-1.204,.611,.154,.131,.248,.073,0xffecd1,LAMP);
  for(const v of [-1,1]){
    relief(-1.204,.611+v*.136,.147,.16,.032,.101,brass,BRASS);
    relief(-1.204,.611+v*.044,.152,.149,.012,.09,iron);
  }
  relief(0,1.209,.748,2.732,.115,.078,0xffffff,ENAMEL);
  relief(0,1.151,.767,2.738,.018,.067,brass,BRASS);
  relief(0,1.246,.329,.74,.045,.217,iron);
  relief(0,1.219,.345,.67,.026,.185,0xffebbf,LAMP);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('finish',new T.Float32BufferAttribute(kind,1));
  g.setAttribute('entryCode',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
  g.setIndex(index);
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

// Both glazed leaves see one shallow space in door coordinates. Project to
// the first wall or ceiling, then project the pendant closer to the viewer.
// No sampling of the scene buffer and no intersection with indoor gameplay.
const entranceShader=`
varying vec3 vEntryPoint;
varying vec3 vEntryEye;
varying vec2 vEntryKind;
vec3 entryStone(float code) {
  if(code<1.)return vec3(.89,.78,.63);
  if(code<2.)return vec3(.56,.66,.67);
  if(code<3.)return vec3(.74,.45,.32);
  return vec3(.76,.72,.65);
}
vec3 entryRoom(vec2 pane, vec3 sight, float code, float aa, out float lamp){
  vec2 dir=-sight.xy/max(.25,sight.z);
  // Dimensions in the local frame are metres, not projected UV fractions.
  float lengthZ=1.52+mod(code,3.)*.25;
  vec2 edge=(vec2(1.17,1.245)-sign(dir)*pane)/max(abs(dir),vec2(.001));
  float depth=min(lengthZ,min(edge.x,edge.y));
  vec2 uv=pane+dir*depth;
  float side=mod(code,2.)<1.?1.:-1.;
  uv.x*=side;
  vec3 paint=entryStone(mod(floor(code*.25),4.));
  vec3 hall=paint*(.26+.08*uv.y);
  bool endWall=depth>=lengthZ;
  float along=endWall?uv.x:depth;
  // Two-tone plaster and a timber chair rail run continuously round corners.
  if(uv.y<-.09)hall*=.39;
  if(abs(uv.y+.09)<.035)hall=vec3(.091,.05,.032);
  if(endWall){
    float x=abs(uv.x-.34);
    if(x<.599&&uv.y<.89){
      hall=vec3(.047,.044,.04);
      if(x<.542&&uv.y<.814){
        if(mod(code,4.)<2.){
          // A framed internal door with a glazed top light.
          hall=vec3(.116,.062,.039)+.043*uv.y;
          if(uv.y>.21&&uv.y<.736&&x<.476)hall=vec3(.084,.128,.14);
          if(x<.024||abs(uv.y-.16)<.022)hall*=.27;
        }else{
          float slat=abs(fract(uv.x*9.)-.5);
          hall=mix(vec3(.14,.13,.117),vec3(.059,.06,.06),smoothstep(.412,.48,slat));
          if(x<.017)hall*=.3;
        }
      }
    }
  }else if(edge.y<edge.x){
    hall=uv.y>0.?paint*.34:vec3(.088,.074,.064);
    if(uv.y<0.){
      vec2 seam=abs(fract(vec2(uv.x,depth)*2.)-.5);
      hall*=1.-.4*smoothstep(.452,.5,max(seam.x,seam.y));
    }
  }else hall*=.72;
  // An unlabelled bank of brass letterboxes or a framed abstract landscape.
  float cabinet=endWall?-.652:.86;
  vec2 p=vec2(along-cabinet,uv.y-.255);
  if((endWall||edge.x<=edge.y)&&abs(p.x)<.296&&abs(p.y)<.31){
    hall=vec3(.063,.044,.028);
    if(abs(p.x)<.26&&abs(p.y)<.27){
      if((code<8.)==endWall){
        vec2 box=fract((p+vec2(.26,.27))*vec2(3.846,7.407));
        if(box.x>.042&&box.y>.073)hall=vec3(.23,.161,.088);
        if(abs(box.x-.5)<.335&&abs(box.y-.731)<.12)hall*=.16;
        if(abs(box.x-.29)<.154&&abs(box.y-.304)<.107)hall=vec3(.5,.445,.31);
      }else{
        hall=p.y>.06*sin(p.x*13.)?vec3(.37,.362,.281):vec3(.094,.193,.178);
        if(abs(p.x)>.227||abs(p.y)>.222)hall=paint*.49;
      }
    }
  }
  vec2 light=pane+dir*.706-vec2(0.,.848);
  float falloff=max(0.,1.-length(light)*1.54);
  lamp=.045+falloff*.31;
  if(depth>.706){
    if(light.y>.043&&abs(light.x)<.007)hall*=.25;
    float shade=length(light*vec2(.61,1.));
    float glow=1.-smoothstep(.091-aa,.091+aa,shade);
    hall=mix(hall,vec3(.88,.62,.297),glow);
    lamp+=glow;
  }
  // Reflected sky and grazing-angle glare pass in front of the hall.
  vec3 sky=vec3(.058,.118,.184)*smoothstep(-.45,.96,pane.y+dir.y);
  float fade=smoothstep(.44,1.35,max(abs(dir.x),abs(dir.y)));
  float edgeShade=.56+.44*smoothstep(.015,.126,min(.94-abs(pane.x),1.124-pane.y));
  return (mix(hall,vec3(.081,.146,.205),fade*.6)+sky)*edgeShade;
}
`;

function portalMaterial(){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.045,
    emissive:0xffc17a,emissiveIntensity:0});
  material.name='Tirana:entrance-hall-glazing';
  material.userData.environmentLight='apartment';
  material.userData.nightIntensity=.9;
  material.customProgramCacheKey=()=> 'tirana-entrance-hall-v1';
  material.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float finish;
        attribute float entryCode;
        varying vec3 vEntryPoint;
        varying vec3 vEntryEye;
        varying vec2 vEntryKind;`)
      .replace('#include <project_vertex>',`#include <project_vertex>
        vEntryPoint=position;
        vEntryKind=vec2(finish,entryCode);
        mat3 frame=mat3(modelViewMatrix)*mat3(instanceMatrix);
        vEntryEye=-mvPosition.xyz*mat3(normalize(frame[0]),normalize(frame[1]),normalize(frame[2]));`);
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>','#include <common>\n'+entranceShader)
      .replace('#include <color_fragment>',`#include <color_fragment>
        float style=floor(vEntryKind.y+.5),hallLight=0.;
        float role=floor(vEntryKind.x+.5);
        float aa=clamp(length(fwidth(vEntryPoint.xy)),.002,.05);
        if(role==1.){
          float detail=1.-smoothstep(18.,42.,length(vViewPosition));
          vec3 glass=vec3(.043,.074,.094);
          if(detail>0.)glass=mix(glass,entryRoom(vEntryPoint.xy,normalize(vEntryEye),style,aa,hallLight),detail);
          diffuseColor.rgb=glass;
          hallLight*=detail;
        }else if(role==2.){
          float band=abs(fract(vEntryPoint.y*3.2+.87)-.5);
          float joint=smoothstep(.479-aa,.496+aa,band);
          float stratum=vEntryPoint.y+.32*vEntryPoint.x;
          float fleck=sin(stratum*53.+sin(stratum*19.)*2.7);
          vec2 lampOffset=vEntryPoint.xy-vec2(-1.204,.611);
          hallLight=.24*max(0.,1.-length(lampOffset*vec2(2.6,1.9)));
          diffuseColor.rgb*=entryStone(mod(style,4.))*(.912-.31*joint+.047*fleck*(1.-smoothstep(.006,.023,aa)));
        }else if(role==3.){
          float line=smoothstep(.022,.038,abs(vEntryPoint.y-1.206));
          diffuseColor.rgb*=mix(vec3(.018,.044,.047),vec3(.086,.045,.027),mod(style,2.))*(1.-.36*line);
        }else if(role==4.)hallLight=1.15;
        else if(role==5.)hallLight=.015;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          if(role==5.)roughnessFactor=.32;
          if(role==1.)roughnessFactor=.23;`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          if(role==5.)metalnessFactor=.38;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance*=hallLight;`);
  };
  return material;
}

/** One shared opaque draw, indexed by the existing nearest-door selection. */
export class EntranceHalls {
  private mesh=new T.InstancedMesh(portalGeometry(),portalMaterial(),capacity);
  constructor(root:T.Group){
    this.mesh.name='Tirana:entrance-halls';
    this.mesh.count=0;this.mesh.visible=false;this.mesh.frustumCulled=false;
    this.mesh.receiveShadow=true;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(this.mesh);
  }
  include(seed:number,transform:T.Matrix4){
    const m=this.mesh;
    if(m.count>=capacity)return;
    m.geometry.getAttribute('entryCode').setX(m.count,(seed>>>4)&15);
    m.setMatrixAt(m.count++,transform);
  }
  reset(){this.mesh.count=0;}
  flush(){
    const m=this.mesh;
    m.visible=m.count>0;
    if(!m.visible)return;
    m.instanceMatrix.needsUpdate=true;
    m.geometry.getAttribute('entryCode').needsUpdate=true;
  }
  dispose(){
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();
  }
}
