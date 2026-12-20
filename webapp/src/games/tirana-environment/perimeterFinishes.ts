import * as T from 'three';
import {FENCE_RAILS,POST_TOP,fenceBeam,fencePost,ironPickets,postCenter,wireLattice} from './fenceProfile.mjs';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {FenceStyle} from './fenceVisualArt';

export const stoneTones={
  masonry:[0xd8bca4,0xd4b294,0xd4c3ad,0xdec7b0,0xd3baa0],
  stone:[0xb0aa99,0xa79c8b,0xb5aa95,0xb7ac9d],
  concrete:[0xc9c3b9,0xc3bdb1,0xc8c3b8]
};
export type StoneStyle=keyof typeof stoneTones;
const tones={
  ...stoneTones,
  'metal-rail':[0x454f52,0x40534e,0x4f4c49,0x3e4956],
  'wire-mesh':[0x63736d,0x637c74,0x72807c,0x627371],
  'wood-rail':[0x967357,0x846551,0x8e755d]
};

// Stable per mapped way, including pieces on opposite sides of a cell seam.
export function boundaryTint(style:StoneStyle|FenceStyle,id:number){
  const palette=tones[style];
  return new T.Color(palette[(Math.imul(id,2654435761)>>>0)%palette.length]);
}

// A single, tiled linear greyscale relief map doubles as the bump map.
// Upper quarter of the sheet is plain dressed stone for trim and piers.
export function wallFinish(style:StoneStyle){
  const width=256,height=128, pixels=new Uint8Array(width*height*4);
  const stone=style==='stone', concrete=style==='concrete';
  const course=stone ? 16 : concrete ? 48 : 12;
  // Eight whole bricks across the tile. The half-block shift must land
  // on a texel, otherwise every second course loses all vertical joints.
  const block=stone ? 54 : concrete ? 128 : width/8;
  const hash=(x:number,y:number)=>((Math.imul(x+71,374761393)^Math.imul(y+49,668265263))>>>8)/16777216;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const row=Math.floor(y/course);
    const u=x+(row%2)*block/2+(stone ? Math.floor(15*hash(row,49)) : 0);
    const col=Math.floor(u/block), dx=u%block, dy=y%course;
    const mottling=.016*Math.sin(x*.113+y*.52)+.013*Math.cos(x*.39-y*.25);
    let value=.89+mottling+.095*(hash(x,y)-.5);
    if(y<96){
      value+=(hash(col,row)-.5)*(stone ? .23 : .065);
      const joint=dx===0||dy===0;
      if(joint)value*=concrete ? .82 : stone ? .6 : .74;
      else if(dy===1||dx===1)value+=.065;
      if(concrete && Math.hypot(Math.min(dx,block-dx)-12,Math.min(dy,course-dy)-10)<1.8)value*=.65;
      // Porous sections wick up moisture to different heights. Thin runnels
      // under the coping and a rough darker foot keep the centre legible.
      const damp=11+4*Math.sin(x*Math.PI/32)+3*Math.cos(x*Math.PI/8)+2*hash(x,y);
      const run=Math.max(0,Math.cos(x*Math.PI/16)+.25*Math.sin(x*Math.PI/4)-.81);
      value*=1-.18*(1-T.MathUtils.smoothstep(y,damp-5,damp+4))
                -.28*run*T.MathUtils.smoothstep(y,58,95);
      value*=.78+.22*T.MathUtils.smoothstep(Math.min(y,95-y),0,13);
    }
    const i=4*(y*width+x);
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,Math.round(value*255));
    pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name='Tirana · '+style+' relief';
  map.wrapS=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return new T.MeshStandardMaterial({vertexColors:true,roughness:concrete?.87:.93,
    map,bumpMap:map,bumpScale:stone?.014:.006});
}

// All details are inside the source bay: X and Z in [-.5,.5], Y in [0,1].
// Bake contact shading into the shared geometry rather than adding shadow
// passes per cell. All parts have indexed vertices, normals, colours and UVs.
function moduleParts(){
  const parts:T.BufferGeometry[]=[];
  function add(geometry:T.BufferGeometry,light:number,face=false){
    const {position:p,normal:n,uv}=geometry.attributes;
    const rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
    for(let i=0;i<p.count;i++){
      const k=light*(1+.13*n.getY(i))*(.81+.19*T.MathUtils.smoothstep(p.getY(i),0,.32));
      rgb.setXYZ(i,k,k,k);
      uv.setY(i,face ? .012+.721*uv.getY(i) : .8+.16*uv.getY(i));
    }
    geometry.setAttribute('color',rgb);
    parts.push(geometry);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,light:number){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),light);
  }
  function finish(){
    const geometry=mergeGeometries(parts)!;
    for(const part of parts)part.dispose();
    geometry.computeBoundingBox();
    return geometry;
  }
  return {add,box,finish};
}

/** Adjacent half-piers meet at the actual end of each bay. Projecting
 * courses stop at the original coping envelope, even beside a clipped gate. */
export function wallUnit(style:StoneStyle){
  const {box,add,finish}=moduleParts();
  const depth=style==='stone' ? .35/.405 : .24/.295;
  add(new T.BoxGeometry(1,.935,depth).translate(0,.4675,0),1,true);
  box(0,.055,0,1,.11,depth+.045,.77);
  box(0,.117,0,1,.017,depth+.066,1.02);
  box(0,.932,0,1,.029,depth+.025,.57);
  box(0,.961,0,1,.036,.983,1.11);
  for(const side of [-1,1]){
    box(side*.475,.461,0,.05,.922,.948,.94);
    box(side*.471,.926,0,.058,.034,.972,.72);
    box(side*.466,.971,0,.068,.058,1,1.12);
  }
  return finish();
}

// Fold the upper strap to catch a highlight from either side. Its ends
// disappear into the posts, so the eight facets need no end plates.
function ironStrap(){
  const shape=[[-1,-.68],[-.68,-1],[.68,-1],[1,-.68],[1,.68],[.68,1],[-.68,1],[-1,.68]];
  const positions:number[]=[],indices:number[]=[];
  for(let i=0;i<shape.length;i++){
    const j=positions.length/3;
    for(const [y,z] of [shape[i],shape[(i+1)%shape.length]])
      for(const x of [-.461,.461])positions.push(x,.79+y*.0095,.133+z*.091);
    indices.push(j,j+2,j+1,j+1,j+2,j+3);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.BufferAttribute(new Float32Array(positions.length/3*2),2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export function fenceCloseUp(style:FenceStyle){
  const {box,add,finish}=moduleParts();
  const timber=style==='wood-rail',wire=style==='wire-mesh';
  for(const side of [-1,1]){
    add(fencePost(side,.96),1);
    box(postCenter(side,.063),.056,0,.063,.112,.94,1.47);
    box(postCenter(side,.059),.946,0,.059,.03,.92,.62);
    box(postCenter(side,.064),POST_TOP-.015,0,.064,.03,1,1.42);
  }
  const [lower,upper]=FENCE_RAILS[style];
  add(fenceBeam(lower),wire?.87:.77);
  add(fenceBeam(upper),wire?1.13:timber?.77:.81);
  if(wire){
    add(wireLattice(true),1.36);
  }else if(timber){
    for(let i=0;i<7;i++){
      const x=-.39+i*.78/6, h=.688+.021*(i%3);
      const bar=new T.BoxGeometry(.075,h,.275).translate(x,.136+h/2,.135);
      const p=bar.attributes.position;
      for(let j=0;j<p.count;j++)if(p.getY(j)>.8)
        p.setY(j,p.getY(j)+(p.getX(j)-x)*.19);
      bar.computeVertexNormals();
      add(bar,.92+.094*(i%3));
    }
  } else {
    add(ironStrap(),1.26);
    ironPickets(true).forEach((bar,i)=>add(bar,.95+.068*(i%3)));
  }
  return finish();
}

// A clipped hedge panel has its long axis on X. The same evergreen core,
// including its two end faces beside a gate, survives at both distances.
// Folded leaves stay inside the cleared footprint, without alpha planes.
export function hedgeUnit(detail:boolean) {
  const positions:number[]=[],colours:number[]=[],indices:number[]=[];
  let seed=357;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const tone=new T.Color();
  function point(x:number,y:number,z:number,tint:number,light:number){
    tone.setHex(tint).multiplyScalar(light);
    colours.push(tone.r,tone.g,tone.b);
    positions.push(x,y,z);
    return positions.length/3-1;
  }
  const section=[[-.26,0],[-.39,.15],[-.43,.66],[-.34,.86],[-.17,.94],
    [.14,.94],[.34,.88],[.43,.63],[.385,.15],[.26,0]];
  const stride=section.length,steps=4;
  for(let j=0;j<=steps;j++){
    for(const [i,[z,y]] of section.entries()){
      const v=point(j/steps-.5,y*(.95+.076*random()),z*(.94+.094*random()),
        y>.8?0x617939:y>.5?0x345828:0x283d23,.48+.44*y+.2*random());
      if(j&&i)indices.push(v-stride-1,v,v-1,v-stride-1,v-stride,v);
    }
  }
  const last=steps*stride;
  for(let i=1;i<stride-1;i++)indices.push(0,i+1,i,last,last+i,last+i+1);
  if(detail)for(let i=0;i<81;i++){
    const side=(i%2?1:-1),top=i%3===0;
    const x=(random()-.5)*.91, dx=.02+random()*.019;
    const y=top?.891+random()*.03:.125+random()*.664;
    const z=top?(random()-.5)*.56:side*(.378+.051*random());
    const tip=top?.017:side*.061;
    const tint=i%5?0x668b42:0x8da048,light=.32+y*y*.73+random()*.14;
    const a=point(x-dx,y-.02,z,tint,.62*light);
    point(x+dx*.27,y-.009,z+tip*.8,tint,.86*light);
    point(x+dx,y+.076,z+tip,tint,light*1.17);
    point(x-dx*.73,y+.042,z+tip*.35,tint,light);
    indices.push(a,a+1,a+2,a,a+2,a+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
