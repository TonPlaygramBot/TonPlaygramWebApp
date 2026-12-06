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

function wear(geometry, low) {
  const g=geometry.clone();
  const p=g.getAttribute('position');
  let width=0;
  for(let i=0;i<p.count;i++)width=Math.max(width,Math.abs(p.getX(i)));
  const packed=new Uint8Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const section=width?Math.abs(x)/width:0;
    const radial=Math.hypot(y,z);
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

function addMachinedRim(mesh, wheel, side) {
  const original=mesh.geometry;
  if(!original.index||!['position','normal','uv'].every(k=>original.hasAttribute(k))||
      Object.keys(original.attributes).length!==3)return;
  const rubber=wheel.children.find(c=>c.isMesh&&c.material?.name===tyre);
  const pos=rubber?.geometry.getAttribute('position');
  if(!pos?.count)return;
  let width=0,radius=0;
  for(let i=0;i<pos.count;i++){
    width=Math.max(width,Math.abs(pos.getX(i)));
    radius=Math.max(radius,Math.hypot(pos.getY(i),pos.getZ(i)));
  }
  if(width<.07||radius<.15)return;
  mesh.updateMatrix();
  const toMesh=mesh.matrix.clone().invert();
  // A machined bead on the outer face and four low-profile fasteners, all
  // inside the tyre envelope and merged into the original rim draw call.
  const pieces=[];
  const bead=new T.TorusGeometry(radius*.595,.0035,4,22);
  bead.rotateY(Math.PI/2).translate(side*(width-.012),0,0).applyMatrix4(toMesh);
  pieces.push(bead);
  for(let i=0;i<4;i++){
    const t=(i+.5)*Math.PI/2;
    const stud=new T.CylinderGeometry(.009,.010,.009,6);
    stud.rotateZ(Math.PI/2).translate(side*(width-.009),.045*Math.cos(t),.045*Math.sin(t)).applyMatrix4(toMesh);
    pieces.push(stud);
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
  for(const m of slots){
    const source=m.material;
    if(!mats.has(source))mats.set(source,newFinish(source,low,roughnessMap));
    m.material=mats.get(source);
    if(source.name===tyre||skinnedSurfaces.has(source.name)){
      originalGeometry.add(m.geometry);
      m.geometry=source.name===tyre?wear(m.geometry,low):panelPatina(m,low);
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
