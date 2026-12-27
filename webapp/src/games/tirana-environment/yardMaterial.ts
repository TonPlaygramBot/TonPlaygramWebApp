import * as T from 'three';
import {DISTANT_IRON} from './yardGatePlan.mjs';

const side = 128;
let grains: Uint8Array | undefined;

// Original tileable lime plaster. R carries the sand and pinholes, G low
// frequency stains, BA the surface slopes. One upload, no image requests.
function plaster() {
  if (grains) return grains;
  const size = side*side;
  const data = new Uint8Array(size*4);
  let seed = 0x2b3baae3;
  for (let i=0;i<size*4;i+=4) {
    seed ^= seed<<13;
    seed ^= seed>>>17;
    seed ^= seed<<5;
    data[i] = seed>>>24;
    data[i+1] = seed>>>12;
  }

  // Wrapped midpoint subdivision. Every G texel gets a local contribution
  // once, instead of sampling several separate octaves at every point.
  const byte = (value:number)=>Math.max(0,Math.min(255,value));
  for (let step=side/4;step>1;step>>=1) {
    const half = step/2, scatter = (1+Math.log2(step))*.051;
    for (let y=0;y<side;y+=step) {
      const row = y*side*4+1, next = ((y+step)%side)*side*4+1, down = row+half*side*4;
      for (let x=0;x<side;x+=step) {
        const col = 4*x, right = 4*((x+step)%side), mid = col+4*half;
        const a=data[row+col], b=data[row+right], c=data[next+col], d=data[next+right];
        data[row+mid] = byte((a+b)*.5 + scatter*(data[row+mid]-128));
        data[down+col] = byte((a+c)*.5 + scatter*(data[down+col]-128));
        data[down+mid] = byte((a+b+c+d)*.25 + scatter*(data[down+mid]-128));
      }
    }
  }
  for (let i=0;i<size;i++) {
    const left = (i&-side)+((i-1)&(side-1)), right = (i&-side)+((i+1)&(side-1));
    data[4*i+2] = (data[4*left]-data[4*right]+256)>>1;
    data[4*i+3] = (data[4*((i-side)&(size-1))]-data[4*((i+side)&(size-1))]+256)>>1;
  }
  grains=data;
  return data;
}

const varyings = /* glsl */ `
  varying vec4 vYardFace;
  varying vec4 vYardFinish;
`;
const face = /* glsl */ `
  vec3 yardSize = vec3(1.);
  vec3 yardOrigin = vec3(0.);
  float yardLevel = position.y;
  #ifdef USE_INSTANCING
    yardSize = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    yardOrigin = instanceMatrix[3].xyz;
    yardLevel = (instanceMatrix*vec4(position,1.)).y;
  #endif
  // BoxGeometry maps each face to the unit square. Recover its dimensions
  // in metres before rotating, including the ends and tops of the slabs.
  vec2 yardSpan = vec2(dot(abs(normal),yardSize.zxx), dot(abs(normal),yardSize.yzy));
  vec2 yardShift = fract(yardOrigin.xz * vec2(.173,.307)+yardOrigin.zx*.257);
  vYardFace = vec4((uv-.5)*yardSpan+yardShift*3.,yardSpan);
  float mineral = step(.155,yardSize.z);
  // Only the frosted glass emits. A small patch on the wall behind the
  // housing catches the same warm light without an extra PointLight.
  float glass = 1.-step(.001,distance(yardSize,vec3(.106,.142,.06)));
  float pillar = (1.-step(.001,distance(yardSize.xz,vec2(.249,.244)))) * step(.9,-normal.z);
  // Negative pier tags reuse the varying for close metalwork. Only
  // the positive pier value can receive the light from the glass.
  float lockSize = min(distance(yardSize,vec3(.079,.156,.095)),
                       distance(yardSize,vec3(.099,.190,.049)));
  float lockFace = (1.-step(.001,lockSize))*step(.9,abs(normal.z));
  float trim = lockFace;
  if(abs(normal.z)>.9){
    // The two pressed sheets are 57 / 58 mm deep. Exclude narrow bars
    // and blade ends that happen to share the same gauge.
    if(abs(yardSize.z-.0575)<.00075 && yardSize.x>.5 && yardSize.y>.12) trim=2.;
    if(distance(yardSize,vec3(.054,.111,.103))<.001) trim=4.;
  }
  if(abs(normal.y)<.1 && distance(yardSize.xz,vec2(.038,.035))<.001 && yardSize.y>.38) trim=5.;
  // Slots belong on the flat upper face only. Span may vary by plot.
  if(normal.y>.9 && distance(yardSize.yz,vec2(.012,.122))<.001) trim=3.;
  // Only the broad faces of a distant gate or railing have openings.
  // Retain solid end faces to close the three-dimensional frames.
  float profile = 0.;
  // Near trim uses some of these gauges too, but is always narrow.
  if(abs(normal.z)>.9 && min(yardSize.x,yardSize.y)>.16){
    vec4 depths = vec4(${DISTANT_IRON.bars},${DISTANT_IRON.lattice},${DISTANT_IRON.pickets},${DISTANT_IRON.cross});
    profile = dot(1.-step(vec4(.0001),abs(depths-yardSize.z)),vec4(1.,2.,3.,4.));
  }
  vYardFinish = vec4(yardLevel,mineral-profile,glass,pillar-trim);
`;

const surface = /* glsl */ `
  vec2 yardMetres = vYardFace.xy;
  // Break up repetitions along long walls, keeping runoff vertical.
  vec4 aggregate = texture2D(map,mat2(1.54,.74,-.74,1.54)*yardMetres);
  float patchTone = texture2D(map,mat2(.154,.073,-.126,.301)*yardMetres).g;
  float runs = texture2D(map,mat2(1.85,.18,0.,.14)*yardMetres).g;
  float stone = max(0.,vYardFinish.y);
  vec2 edge = (vec2(.5)-abs(vMapUv-.5))*vYardFace.zw;
  float boundary = min(edge.x,edge.y);
  float pixel = max(fwidth(yardMetres).x,fwidth(yardMetres).y);
  // Preserve the openwork at the detail switch, including the top
  // rail, side stiles, bay posts and solid kick plate of an open leaf.
  float profile = -vYardFinish.y;
  if(profile>.5){
    bool leaf = profile>2.5;
    bool crossed = leaf ? profile>3.5 : profile>1.5;
    vec2 size = vYardFace.zw;
    float foot = leaf ? .31*(size.y+.079) : 0.;
    float bays = leaf ? 1. : ceil(size.x/3.14);
    float bay = size.x/bays;
    float x = fract(vMapUv.x*bays)*bay;
    float y = vMapUv.y*size.y-foot;
    float h = size.y-foot;
    if(y>.029 && y<h-.053 && min(x,bay-x)>(leaf ? .073 : .107)){
      float bars = crossed ? (leaf ? 1. : max(1.,floor(bay/.748+.5)))
                           : (leaf ? 6. : max(1.,floor((bay-.206)/.28+.5)));
      float pitch = bay/bars;
      float u = fract(x/pitch);
      float gap = crossed ? abs(abs(u-.5)-abs(y/h-.5))*pitch*h/length(vec2(pitch,h))
                          : abs(fract(u+(leaf ? .5 : 0.))-.5)*pitch;
      if(gap>.018+min(.016,pixel*.28))discard;
    }
  }
  float close = 1.-smoothstep(.012,.058,pixel);
  float glint = close*(1.-smoothstep(.001,.007+pixel*.45,boundary));
  float underCap = 1.-smoothstep(.005,.082,(1.-vMapUv.y)*vYardFace.w);
  float grit = aggregate.r-.5;
  float variation = .43*grit+.39*(aggregate.g-.5)+.52*(patchTone-.5);
  float tide = .064+.24*patchTone+.103*runs+.092*grit;
  float damp = 1.-smoothstep(tide-.15,tide+.05,vYardFinish.x);
  float settle = 1.-smoothstep(.0,.14,vYardFinish.x);
  float streak = smoothstep(.55,.93,runs)*(.38+.62*patchTone);
  float mineralTone = 1.05+variation-.23*streak-.26*underCap+.16*glint;
  float enamelTone = 1.+.26*variation+.46*glint;
  diffuseColor.rgb *= mix(enamelTone,mineralTone,stone);
  diffuseColor.rgb *= vec3(1.)-stone*damp*vec3(.29,.24,.32);
  diffuseColor.rgb *= 1.-.28*settle;
  vec2 delta = (vMapUv-vec2(.5,1.))*vYardFace.zw;
  float lampPool = 1.-smoothstep(.025,.39,length((delta+vec2(0.,.13))*vec2(1.58,1.)));
  totalEmissiveRadiance *= vYardFinish.z + .093*lampPool*max(0.,vYardFinish.w);
`;

const hardware = /* glsl */ `
  // Flush hardware uses the existing plate UVs. Fade the millimetre
  // details before they become subpixel as the camera moves away.
  float fitting = -vYardFinish.w;
  if(fitting>.5 && fitting<1.5 && pixel<.009){
    float aa = max(.0004,pixel*.55);
    vec2 pin = (vMapUv-vec2(.5,.316))*vYardFace.zw;
    float radius = length(pin);
    float trim = 1.-smoothstep(.013-aa,.013+aa,radius);
    float seam = 1.-smoothstep(.001,.001+aa,abs(radius-.009));
    float keyway = 1.-smoothstep(.001,.001+aa,max(abs(pin.x),abs(pin.y)*.19));
    vec2 screw = (abs(vMapUv-.5)-vec2(0.,.428))*vYardFace.zw;
    float head = 1.-smoothstep(.003-aa,.003+aa,length(screw));
    vec3 brass = vec3(.54,.302,.087)*(.98+grit*.18);
    vec3 metal = brass*(1.-.75*seam)*(1.-.976*keyway);
    vec3 plate = mix(diffuseColor.rgb,metal,trim);
    plate = mix(plate,brass,head);
    diffuseColor.rgb = mix(diffuseColor.rgb,plate,1.-smoothstep(.003,.009,pixel));
  } else if(fitting>1.5 && pixel<.016){
    float aa = max(.0004,pixel*.55);
    vec3 coat=diffuseColor.rgb;
    if(fitting<2.5){
      // Pressed perimeter bead and four flush fasteners on both faces.
      // Size the press from the short edge, including narrow custom gates.
      float rim=min(.041,vYardFace.w*.18);
      float bead=boundary-rim;
      float ridge=1.-smoothstep(.002,.006+aa,abs(bead));
      float valley=1.-smoothstep(.002,.005+aa,abs(bead-.007));
      float stud=length(edge-vec2(.016));
      float seat=1.-smoothstep(.006-aa,.006+aa,stud);
      float head=1.-smoothstep(.004-aa,.004+aa,stud);
      coat*=1.+1.25*ridge-.68*valley-.58*seat;
      coat+=vec3(.19,.16,.12)*head;
    } else if(fitting<3.5){
      // Each of the four drain sections ends at a support bar. Keep
      // every slot inside the rails, with rounded ends in metre space.
      float bay=vYardFace.z*.25;
      float pitch=bay/max(1.,floor(bay/.046));
      float u=fract(vMapUv.x*4.)*bay;
      float dx=abs(mod(u,pitch)-pitch*.5);
      float slot=length(vec2(dx,max(0.,.038-edge.y)));
      float cut=1.-smoothstep(.009-aa,.009+aa,slot);
      float lip=1.-smoothstep(.001,.003+aa,abs(slot-.011));
      coat=coat*vec3(1.8,1.9,2.)*(1.-.92*cut)+vec3(.044)*lip;
    } else if(fitting<4.5){
      // Two pin shoulders on each of the exposed hinge knuckles.
      float ring=abs(edge.y-.023);
      coat*=1.+1.6*(1.-smoothstep(.002,.004+aa,ring));
    } else {
      // Rolled rings run around all four faces of a vertical picket.
      float groove=abs(abs(edge.y-.161)-.015);
      float line=1.-smoothstep(.002,.004+aa,groove);
      coat=mix(coat,vec3(.23,.155,.062),.74*line);
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,coat,1.-smoothstep(.005,.016,pixel));
  }
`;

/** Shared by the instanced near and distant yards. The existing city
 * lighting registry supplies the street-light and rain levels. */
export function yardMaterial(): T.MeshStandardMaterial {
  const map = new T.DataTexture(plaster(),side,side,T.RGBAFormat);
  map.name='Oborret · lime plaster';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  const material = new T.MeshStandardMaterial({map,roughness:.88,emissive:0xffe2b4,emissiveIntensity:0});
  material.name='Oborret · garden walls and enamel';
  material.userData.environmentSurface=true;
  material.userData.environmentLight='street';
  material.userData.nightIntensity=1.5;
  material.customProgramCacheKey=()=>'tirana-yard-weathering-v4';
  material.onBeforeCompile = shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+varyings)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+face);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+varyings)
      .replace('#include <map_fragment>',surface)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+hardware)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        roughnessFactor *= mix(.62,.98+.17*grit,stone);
        metalnessFactor = .23*(1.-stone);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 yardRight = cross(viewMatrix[1].xyz,normal);
        vec3 yardUp = cross(normal,yardRight);
        normal = normalize(normal + stone*close*.45*
          (yardRight*(aggregate.b-.5)+yardUp*(aggregate.a-.5)));
      `);
  };
  return material;
}
