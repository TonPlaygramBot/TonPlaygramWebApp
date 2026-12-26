import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const paint = 'paint';
const tyre = 'Slick vulcanised rubber';
const alloy = 'Brushed alloy';
const skinnedSurfaces=new Set([paint,'Livery ivory','Moulded bumper polymer','Satin composite','Seat fabric']);
const wheelLabel = /^wheel_(f[lr]|r[lr])$/;

// Appearance only: all positions on the factory rigs, game dimensions and
// suspension contacts stay untouched. LOD has the same base finish, without
// the close-up clearcoat or the additional rim triangles.
function newFinish(source, low, roughnessMap) {
  const name=source.name;
  if(name===paint&&!low){
    const m=new T.MeshPhysicalMaterial({name,color:source.color.clone(),metalness:.18,
      roughness:.40,clearcoat:.48,clearcoatRoughness:.31,side:source.side,vertexColors:true,roughnessMap});
    return m;
  }
  const m=source.clone();
  if(name===paint){m.metalness=.18;m.roughness=.43;}
  if(name===tyre){m.color.set('#303234');m.roughness=.92;m.metalness=0;m.vertexColors=true;}
  if(name===alloy){m.color.set('#a0a5a6');m.roughness=.44;m.metalness=.75;}
  if(name==='Magnesium wheel centres'){m.color.set('#a2947d');m.roughness=.46;m.metalness=.65;}
  if(name==='Steel fasteners'){m.color.set('#686b6d');m.roughness=.42;m.metalness=.77;}
  if(name==='Moulded bumper polymer'){m.color.set('#252728');m.roughness=.83;}
  if(name==='Satin composite'){m.color.set('#292e30');m.roughness=.62;}
  if(name==='Seat fabric'){m.color.set('#242526');m.roughness=.98;}
  if(skinnedSurfaces.has(name))m.vertexColors=true;
  if(name===tyre||name===alloy||name==='Seat fabric'||name==='Moulded bumper polymer')m.roughnessMap=roughnessMap??m.roughnessMap;
  return m;
}

// One deterministic 16 KiB roughness tile per close-up model. Share it
// between the painted shell, metal, rubber and upholstery, with no fetch.
function microFinish(){
 const size=64, pixels=new Uint8Array(size*size*4);
 let seed=0xad481;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const brushing=Math.sin((y+.22*Math.sin(x*Math.PI/16))*Math.PI/4);
  const g=Math.max(176,Math.min(255,Math.round(230+16*brushing+24*(seed/4294967296-.5))));
  const i=(y*size+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=g;pixels[i+3]=255;
 }
 const t=new T.DataTexture(pixels,size,size,T.RGBAFormat);
 t.name='Racing wear and fine surface grain';
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,3);
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
 t.generateMipmaps=true;t.needsUpdate=true;
 return t;
}

// Both authored and procedural tyre casings use the same eight lathe
// intervals from bead to bead. U follows the circumference. Store the
// circumferential mean in alpha so rotation can blur the paint and scuffs
// without blurring across the shoulder or needing additional shader reads.
function slickFinish(){
  const width=256,height=128,pixels=new Uint8Array(width*height*4);
  let seed=637;
  const grain=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
  for(let y=0;y<height;y++){
    const row=y*width*4;
    const edge=Math.min(y,111-y);
    const band=grain()*6;
    let total=0;
    for(let x=0;x<width;x++){
      const i=row+x*4,theta=x*Math.PI*2/width;
      // Scrubbed track rubber, circumferential mould lines and a ribbed
      // shoulder. A pair of worn compound stripes doubles as a rotation cue.
      const scrub=Math.sin(11*theta+.43*y+Math.sin(3*theta))*3;
      let value=25+grain()*7;
      if(edge>31)value+=9+band+scrub+grain()*9;
      else if(edge>16)value+=((x+Math.floor(edge/3))%4===0?7:-2);
      if(edge===4||edge===15||edge===37||edge===45)value*=.54;
      if(edge===5||edge===16||edge===38)value+=12;
      const stripe=(x+Math.floor((edge-6)*.6)+128)%128;
      const paint=edge>=7&&edge<=13&&(stripe<27||stripe>=30&&stripe<36||stripe>=39&&stripe<42);
      const ink=paint?145+grain()*88:0;
      pixels[i]=value+ink;
      pixels[i+1]=value+ink*.77;
      pixels[i+2]=value+ink*.34;
      total+=pixels[i+1];
    }
    for(let x=0;x<width;x++)pixels[row+x*4+3]=Math.round(total/width);
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name='Slick shoulder and scrub band';
  map.wrapS=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

// Install on the live material after clone(). Every wheel has its own
// angular velocity (including reverse, flight and brake lockup).
export function bindTyreSpin(wheel){
  const material=wheel.children.find(o=>o.material?.name===tyre)?.material;
  if(!material?.map)return;
  const blur={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.tyreBlur=blur;
    shader.fragmentShader='uniform float tyreBlur;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec4 slick = texture2D(map, vMapUv);
       diffuseColor.rgb *= mix(slick.rgb, slick.aaa, tyreBlur);`
    );
  };
  return blur;
}

function wear(geometry, low) {
  const g=geometry.clone();
  const p=g.getAttribute('position');
  const uv=g.getAttribute('uv');
  let width=0;
  for(let i=0;i<p.count;i++)width=Math.max(width,Math.abs(p.getX(i)));
  const packed=new Uint8Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const section=width?Math.abs(x)/width:0;
    const radial=Math.hypot(y,z);
    // The cross tyres also contain box-mapped tread blocks. Keep their
    // factory faces on the running band, away from the sidewall paint.
    if(!low && uv && section<.98 && (uv.getY(i)===0||uv.getY(i)===1))uv.setY(i,.43);
    // Darken the shoulder; give the road-contact band a mild worn finish.
    // Small non-repeating value variation follows the tyre as it spins.
    const shoulder=Math.exp(-((section-.73)**2)/.055);
    const grain=low?0:.027*Math.sin(91*y+53*z+31*x)*Math.cos(73*z-25*y);
    const value=Math.round(255*T.MathUtils.clamp(.94-.17*shoulder+grain-.06*(radial<.16),0,1));
    packed[3*i]=packed[3*i+1]=packed[3*i+2]=value;
  }
  g.setAttribute('color',new T.BufferAttribute(packed,3,true));
  return g;
}

// Baked local gradient (no added texture/shader fetch). Lower body panels
// and outside corners collect scuffs and road dirt, while the protected
// upper fairing retains its original team colour. Mix on matching vertices
// so seams don't appear across MikkTSpace/normal splits.
function panelPatina(mesh, low){
  const g=mesh.geometry.clone(),p=g.getAttribute('position');
  const data=new Uint8Array(p.count*3);
  const name=mesh.material.name,soft=name==='Satin composite'||name==='Seat fabric';
  const node=mesh.parent?.name;
  const isChassis=node==='body'||node==='front_fairing';
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+mesh.position.x,y=p.getY(i)+mesh.position.y,z=p.getZ(i)+mesh.position.z;
    const grime=isChassis?(.74+.25*T.MathUtils.smoothstep(y,.18,.48)):1;
    const corner=isChassis?.13*T.MathUtils.smoothstep(Math.abs(x),.43,.89)*T.MathUtils.smoothstep(z,.66,1.31):0;
    const texture=low?0:(soft?.11:.07)*Math.sin(74*x+40*z)*Math.cos(77*y-32*z);
    const light=T.MathUtils.clamp(grime-corner+texture,.56,1);
    const soiling=1-light;
    data[3*i]=Math.round(255*light);
    data[3*i+1]=Math.round(255*light*(1-.14*soiling));
    data[3*i+2]=Math.round(255*light*(1-.24*soiling));
  }
  g.setAttribute('color',new T.BufferAttribute(data,3,true));return g;
}

// A centre stripe makes countersteer legible over the driver's shoulder.
// Project across the curved top of the rim in wheel space so the tape wraps
// the tube and stays aligned on both GLB and procedural karts. The lower
// half of this small atlas supplies the boss with a woven cover and studs.
function steeringTrim(){
  const width=128,height=64,pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width-.5,v=((y%32)+.5)/32-.5;
    const i=(y*width+x)*4;
    if(y>=32){
      const stripe=y>44?Math.abs(u):1;
      const shade=39+3*Math.sin(13*x+7*y);
      if(stripe<.064)pixels.set([250,179,50,255],i);
      else if(stripe>.085&&stripe<.106)pixels.set([240,236,218,255],i);
      else pixels.set([shade,shade+2,shade+4,255],i);
    }else{
      const stud=Math.hypot((Math.abs(u)-.27)*2,Math.abs(v)-.28);
      const weave=42+6*Math.sin(x*.8+y*1.6);
      const dash=Math.abs(u-v*.16);
      const shade=stud<.032?24:stud<.067?156:stud<.088?20:weave;
      if(Math.abs(v)<.22&&dash<.085&&dash>.012)
        pixels.set(u-v*.16>0?[252,179,50,255]:[226,226,218,255],i);
      else pixels.set([shade,shade+4,shade+6,255],i);
    }
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name='Steering alignment tape and hub';
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

function dressSteering(mesh,map){
  const rim=mesh.material.name==='Moulded bumper polymer';
  const g=mesh.geometry,p=g.getAttribute('position'),uv=g.getAttribute('uv');
  if(!uv)return;
  // The concept karts have a narrower hub shifted up from the axle.
  if(!rim)g.computeBoundingBox();
  const width=rim?.16:(g.boundingBox.max.x-g.boundingBox.min.x)/.75;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    uv.setXY(i,.5+x/width,rim?Math.max(.55,.60+y*1.5):.25+y/.16);
  }
  // The polymer also appears on the bumpers. Isolate only these two slots.
  mesh.material=mesh.material.clone();
  mesh.material.color.set(0xffffff);
  mesh.material.map=map;
}

function addMachinedRim(mesh, wheel, side) {
  const original=mesh.geometry;
  if(!original.index||!['position','normal','uv'].every(k=>original.hasAttribute(k))||
      Object.keys(original.attributes).length!==3)return;
  const rubber=wheel.children.find(c=>c.isMesh&&c.material?.name===tyre);
  const pos=rubber?.geometry.getAttribute('position');
  if(!pos?.count)return;
  let width=0,beadRadius=Infinity;
  for(let i=0;i<pos.count;i++){
    width=Math.max(width,Math.abs(pos.getX(i)));
    beadRadius=Math.min(beadRadius,Math.hypot(pos.getY(i),pos.getZ(i)));
  }
  if(width<.07||beadRadius<.09)return;
  mesh.updateMatrix();
  const toMesh=mesh.matrix.clone().invert();
  // Seat the bead on the visible rim lip. The old ring sat 12 mm inside
  // opaque rubber. Keep within 272 triangles per wheel and the same draw
  // call. Concept karts have flush hubs and no extra room for centre nuts.
  const studded=wheel.children.some(c=>c.material?.name==='Steel fasteners');
  const bead=new T.TorusGeometry(beadRadius,.005,4,28);
  bead.rotateY(Math.PI/2).translate(side*(studded?width:width-.005),0,0).applyMatrix4(toMesh);
  const pieces=[bead];
  if(studded){
    const washer=new T.CylinderGeometry(.036,.036,.005,6);
    washer.rotateZ(Math.PI/2).translate(side*(width+.002),0,0).applyMatrix4(toMesh);
    const nut=new T.CylinderGeometry(.024,.024,.012,6);
    nut.rotateZ(Math.PI/2).translate(side*(width+.005),0,0).applyMatrix4(toMesh);
    pieces.push(washer,nut);
  }
  const g=mergeGeometries([original,...pieces]);
  pieces.forEach(p=>p.dispose());
  if(g)mesh.geometry=g;
}

export function applyRacingKartFinish(root, low=false) {
  if(root.userData.racingKartFinish)return root;
  const mats=new Map(),originalGeometry=new Set();
  const slots=[];
  root.traverse(node=>{
    if(node.isMesh&&node.material?.isMeshStandardMaterial&&!Array.isArray(node.material))slots.push(node);
  });
  const pivots=new Map();
  for(const m of slots){
    const wheel=wheelLabel.exec(m.parent?.name??'');
    if(wheel&&!low&&m.material.name===alloy)pivots.set(m,[m.parent,wheel[1].endsWith('l')?1:-1]);
  }
  for(const [mesh,[wheel,side]] of pivots){
    const old=mesh.geometry;
    addMachinedRim(mesh,wheel,side);
    if(mesh.geometry!==old)originalGeometry.add(old);
  }
  const roughnessMap=!low&&slots.some(m=>m.material.name===paint)?microFinish():null;
  const slickMap=!low&&slots.some(m=>m.material.name===tyre)?slickFinish():null;
  let steeringMap;
  for(const m of slots){
    const source=m.material;
    if(!mats.has(source))mats.set(source,newFinish(source,low,roughnessMap));
    m.material=mats.get(source);
    if(source.name===tyre&&slickMap){
      m.material.map=slickMap;
      m.material.color.set('#929598');
    }
    if(source.name===tyre||skinnedSurfaces.has(source.name)){
      originalGeometry.add(m.geometry);
      m.geometry=source.name===tyre?wear(m.geometry,low):panelPatina(m,low);
      if(!low&&m.parent?.name==='steering_wheel'&&
          (source.name==='Moulded bumper polymer'||source.name==='Satin composite')){
        dressSteering(m,steeringMap??=steeringTrim());
      }
    }
  }
  // Within each loaded GLB, materials and attributes may be shared.
  // Dispose only retained-original resources no longer referenced by the tree.
  const usedGeo=new Set(),usedMat=new Set();
  root.traverse(o=>{if(o.isMesh){usedGeo.add(o.geometry);if(Array.isArray(o.material))o.material.forEach(m=>usedMat.add(m));else usedMat.add(o.material);}});
  for(const geo of originalGeometry)if(!usedGeo.has(geo))geo.dispose();
  for(const mat of mats.keys())if(!usedMat.has(mat))mat.dispose();
  root.userData.racingKartFinish=low?'endurance-lod-v1':'endurance-close-v1';
  return root;
}
