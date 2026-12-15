import * as T from 'three';
import {FENCE_RAILS,POST_TOP,POST_WIDTH,postCenter} from './fenceProfile.mjs';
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
  const block=stone ? 54 : concrete ? 128 : 39;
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

// Thin, double-faced criss-cross wire strips clipped *inside* the supports.
// Solid cubes per diamond would multiply the triangle budget on long runs.
function lattice(){
  const positions:number[]=[],indices:number[]=[];
  for(const dir of [-1,1])for(let i=0;i<15;i++){
    const intercept=-.531+.151*i;
    const left=Math.max(-.45,(.176-intercept)/1.22);
    const right=Math.min(.45,(.894-intercept)/1.22);
    if(left>=right)continue;
    const index=positions.length/3;
    for(const face of [-1,1]){
      for(const x of [left,right])for(const offset of [-.004,.004])
        positions.push(dir*x,intercept+1.22*x+offset,dir*.047+face*.002);
      const n=face===-1 ? index : index+4;
      if(dir===face)indices.push(n,n+2,n+1,n+2,n+3,n+1);
      else indices.push(n,n+1,n+2,n+2,n+1,n+3);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.BufferAttribute(new Float32Array(positions.length/3*2),2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

// Folded finials on four flat facets. The lower end is buried in the
// crossbar so its two hidden triangles can go towards the peak instead.
// Split the normals at each crease without creating any extra draw calls.
function ironPicket(x:number,tip:number){
  const positions:number[]=[],indices:number[]=[];
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const foot=.173, shoulder=tip-.068;
  for(let i=0;i<4;i++){
    const [a,b]=corners[i], [c,d]=corners[(i+1)%4];
    const j=positions.length/3;
    positions.push(x+.006*a,foot,.104*b, x+.006*c,foot,.104*d,
      x+.010*a,shoulder,.117*b, x+.010*c,shoulder,.117*d,
      x+.010*a,shoulder,.117*b, x,tip,0, x+.010*c,shoulder,.117*d);
    indices.push(j,j+2,j+1,j+2,j+3,j+1,j+4,j+5,j+6);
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
    box(postCenter(side,POST_WIDTH),.48,0,POST_WIDTH,.96,.73,1);
    box(postCenter(side,.063),.056,0,.063,.112,.94,1.47);
    box(postCenter(side,.059),.946,0,.059,.03,.92,.62);
    box(postCenter(side,.064),POST_TOP-.015,0,.064,.03,1,1.42);
  }
  const [lower,upper]=FENCE_RAILS[style];
  box(...lower,wire?.87:.77);
  box(...upper,wire?1.13:timber?.77:.81);
  if(wire){
    add(lattice(),1.36);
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
    box(0,.79,.133,.922,.019,.182,1.26);
    for(let i=0;i<10;i++){
      const x=-.39+i*.78/9;
      const tip=.96-.2*x*x-.048*(Math.min(i,9-i)%2);
      add(ironPicket(x,tip),.95+.068*(i%3));
    }
  }
  return finish();
}
