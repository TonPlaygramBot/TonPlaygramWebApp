import * as T from 'three';
import {FENCE_RAILS,POST_TOP,POST_WIDTH,fenceBeam,ironPickets,wireLattice} from './fenceProfile.mjs';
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
  // Integral repeats prevent a broken joint along the horizontal tile seam.
  const block=stone ? 64 : concrete ? 128 : width/8;
  const wrap=(n:number,period:number)=>(n%period+period)%period;
  const hash=(x:number,y:number,period=256)=>{
    let n=Math.imul(wrap(x,period)+71,374761393)^Math.imul(y+49,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  // Each pair of rows shares the same noise lattice across the full bay.
  // Cache just its two active scanlines, not another texture. This also
  // keeps the horizontal repeat exact where neighbouring piers meet.
  const noiseBand=(period:number)=>{
    const step=width/period;
    let lo=new Float64Array(width),hi=new Float64Array(width),last=-2;
    const row=new Float64Array(width);
    function fill(out:Float64Array,k:number){
      for(let x=0;x<width;x++){
        const u=x/step,i=Math.floor(u),a=u-i,t=a*a*(3-2*a);
        out[x]=hash(i,k,period)*(1-t)+hash(i+1,k,period)*t;
      }
    }
    return (y:number)=>{
      const v=y/step,j=Math.floor(v),b=v-j,t=b*b*(3-2*b);
      if(j!==last){
        if(j===last+1)[lo,hi]=[hi,lo];
        else fill(lo,j);
        fill(hi,j+1);
        last=j;
      }
      for(let x=0;x<width;x++)row[x]=lo[x]*(1-t)+hi[x]*t;
      return row;
    };
  };
  const broadBand=noiseBand(8),grainBand=noiseBand(32);
  // Precompute periodic course edges and damp heights once per column.
  const edges=stone ? Array.from({length:Math.ceil(height/course)+3},(_,i)=>{
    const r=i-1;
    return Float32Array.from({length:width},(_,x)=>{
      const knot=x/16,k=Math.floor(knot),t=knot-k;
      return r*course+2.9*(T.MathUtils.lerp(hash(k,r+91,16),hash(k+1,r+91,16),t)-.5);
    });
  }) : undefined;
  // Mineral splashback and narrow runoff below the coping. Render and
  // brick used to have the same evenly spaced, sinusoidal drip stripes.
  // Offset the noise rows per finish, leaving dressed stone unchanged.
  const offset=stone?0:concrete?23:11;
  const foot=broadBand(17+offset),pore=noiseBand(24)(34+offset);
  const wet=Float32Array.from(foot,(f,x)=>8+8*f+5*pore[x]);
  const streaks=Float32Array.from(noiseBand(48)(93+offset),v=>Math.max(0,(v-.62)*2.1));
  for(let y=0;y<height;y++){
    const broadRow=broadBand(y),grainRow=grainBand(y);
    for(let x=0;x<width;x++){
      const broad=broadRow[x],grain=grainRow[x],fine=hash(x,y);
      // Each dry-stone course has separately dressed, slightly angular
      // edges. Linear interpolation at fixed periodic knots avoids a
      // repeating sine wave while retaining the horizontal atlas seam.
      let row=Math.floor(y/course),dy=y%course;
      if(edges) {
        let lo=edges[row+1][x],hi=edges[row+2][x];
        if(y<lo){row--;hi=lo;lo=edges[row+1][x];}
        else if(y>=hi){row++;lo=hi;hi=edges[row+2][x];}
        dy=course*T.MathUtils.clamp((y-lo)/(hi-lo),0,1);
      }
      const cutX=stone ? x+2.1*(grain-.5)+.9*(broad-.5) : x;
      const u=cutX+(row%2)*block/2+(stone ? Math.floor(15*hash(row,49)) : 0);
      const col=Math.floor(u/block), dx=wrap(u,block);
      const mottling=(broad-.5)*.085+(grain-.5)*.07;
      let value=.89+mottling+.065*(fine-.5);
      if(y<96){
        value+=(hash(col,row,width/block)-.5)*(stone ? .19 : concrete ? .028 : .055);
        const joint=Math.min(dx,block-dx,dy,course-dy);
        const mortar=1-T.MathUtils.smoothstep(joint,0,1.35);
        const shoulder=T.MathUtils.smoothstep(joint,.8,1.6)*(1-T.MathUtils.smoothstep(joint,2.1,3.5));
        value*=1-(concrete ? .14 : stone ? .34 : .24)*mortar;
        value+=.043*shoulder;
        if(stone) {
          // Uneven mineral grain and shallow pores only on the exposed
          // stone face, never painted across the mortar. Keep the same map
          // and bump sampler so the weathering adds no rendering resources.
          const face=T.MathUtils.smoothstep(joint,1.2,3.1);
          const mineral=(broad-.5)*.055+(grain-.5)*.038;
          const pits=Math.max(0,fine-.86)*.24;
          value+=(mineral-pits)*face;
        }
        if(concrete){
          const tieX=Math.min(dx,block-dx)-12,tieY=Math.min(dy,course-dy)-10;
          if(tieX*tieX+tieY*tieY<1.8*1.8)value*=.65;
        }
        const damp=wet[x],run=streaks[x]*(.45+.55*broad);
        value*=1-.18*(1-T.MathUtils.smoothstep(y,damp-5,damp+4))
                  -.28*run*T.MathUtils.smoothstep(y,58,95);
        value*=.78+.22*T.MathUtils.smoothstep(Math.min(y,95-y),0,13);
      } else if(stone) {
        // Dressed coping carries small pinholes and subdued mineral flecks,
        // distinct from the rough wall face but still matte and understated.
        value+=.035*(broad-.5)+.022*(grain-.5);
        value-=.018*T.MathUtils.smoothstep(fine,.89,.98);
      }
      const i=4*(y*width+x);
      pixels[i]=pixels[i+1]=pixels[i+2]=Math.max(0,Math.min(255,Math.round(value*255)));
      pixels[i+3]=255;
    }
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

// Preserve the authored mortar, stone courses, coping and damp marks in the
// small relief atlas. Sample Poly Haven's CC0 rough_concrete only for mineral
// colour and roughness. The original bump map still defines the joints.
export function updateWallScan(material:T.MeshStandardMaterial,scan?:T.MeshStandardMaterial){
  const ready=scan?.map&&scan.roughnessMap;
  const colour=ready?scan.map:material.bumpMap;
  if(material.map===colour)return;
  material.map=colour;
  material.roughnessMap=ready||null;
  material.onBeforeCompile=ready?compileScannedWall:T.Material.prototype.onBeforeCompile;
  material.needsUpdate=true;
}

const compileScannedWall:T.MeshStandardMaterial['onBeforeCompile']=shader=>{
  // Bay widths vary from short gate returns to full spans. Project each box
  // face in metres along its own axes, without restarting at the next pier.
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    #ifdef USE_INSTANCING
      mat4 wallFrame=modelMatrix*instanceMatrix;
      vec3 wallPoint=(wallFrame*vec4(position,1.)).xyz;
      vec3 wallMetres=vec3(dot(wallPoint,normalize(wallFrame[0].xyz)),
                           dot(wallPoint,normalize(wallFrame[1].xyz)),
                           dot(wallPoint,normalize(wallFrame[2].xyz)));
      vec2 wallFace=abs(normal.y)>.5?wallMetres.xz:abs(normal.x)>.5?wallMetres.zy:wallMetres.xy;
      vMapUv=wallFace/1.4;
      vRoughnessMapUv=vMapUv;
    #endif`);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <map_fragment>',`
      // Return to the existing palette before the 62 m detail switch.
      float wallDetail=1.-smoothstep(16.*16.,50.*50.,dot(vViewPosition,vViewPosition));
      vec3 mineral=texture2D(map,vMapUv).rgb/vec3(.49,.47,.34);
      float relief=texture2D(bumpMap,vBumpMapUv).r;
      diffuseColor.rgb*=relief*mix(vec3(1.),clamp(mineral,vec3(.42),vec3(1.5)),.72*wallDetail);`)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughness,roughnessFactor,.36*wallDetail);`);
};

// All details are inside the source bay: X and Z in [-.5,.5], Y in [0,1].
// Bake contact shading into the shared geometry rather than adding shadow
// passes per cell. All parts have indexed vertices, normals, colours and UVs.
function moduleParts(){
  const parts:T.BufferGeometry[]=[];
  function add(geometry:T.BufferGeometry,light:number,tint?:T.Color){
    const {position:p,normal:n,uv}=geometry.attributes;
    const rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
    for(let i=0;i<p.count;i++){
      const k=light*(1+.13*n.getY(i))*(.81+.19*T.MathUtils.smoothstep(p.getY(i),0,.32));
      if(tint)rgb.setXYZ(i,k*tint.r,k*tint.g,k*tint.b);
      else rgb.setXYZ(i,k,k,k);
      uv.setY(i,.8+.16*uv.getY(i));
    }
    geometry.setAttribute('color',rgb);
    parts.push(geometry);
  }
  function finish(extra?:T.BufferGeometry){
    if(extra)parts.push(extra);
    const geometry=mergeGeometries(parts)!;
    for(const part of parts)part.dispose();
    geometry.computeBoundingBox();
    return geometry;
  }
  return {add,finish};
}

// Two specific street faces, described in docs/tirana-yard-enclosures.md.
// Everything fits the old wall or fence envelope. The rail and coping meet
// at the same height in both meshes, including across a streaming seam.
export type RailedWall='qemal-stafa'|'zhan-dark';
export function railedWallUnit(site:RailedWall,detail:boolean){
  const {add,finish}=moduleParts();
  const gilt=site==='zhan-dark',sill=gilt?.255:.745;
  const stone=new T.Color(gilt?0xdac9b1:0xd6d2cb);
  const metal=new T.Color(gilt?0xb8894d:0x363437);
  const block=(x:number,y:number,w:number,h:number,d:number,c:T.Color,light=1)=>
    add(new T.BoxGeometry(w,h,d).translate(x,y,0),light,c);
  // Pale rendered wall or short stone base. The lower course is darkened
  // by splashback and the coping throws a narrow shadow under its lip.
  block(0,(sill-.032)/2,1,sill-.032,.84,stone);
  block(0,sill-.016,1,.032,1,stone,1.12);
  if(detail){
    block(0,.037,1,.074,.872,stone,.71);
    block(0,sill-.042,1,.02,.868,stone,.62);
  }
  if(gilt){
    // Retain the pointed heads and the same alternate uprights at distance.
    const scale=(.995-sill)/(.96-.173);
    for(const picket of ironPickets(detail))add(picket.scale(1,scale,1).translate(0,sill-.173*scale,0),1.18,metal);
    for(const y of [sill+.05,.817])block(0,y,1,.018,.18,metal);
    if(detail)block(0,.795,1,.009,.156,metal,1.25);
  }else{
    for(const y of [sill+.038,.911])block(0,y,1,.016,.128,metal);
    for(let i=0;i<12;i+=detail?1:2){
      const x=(i+.5)/12-.5;
      block(x,(sill+.961)/2,detail?.01:.014,.961-sill,.095,metal);
      if(detail){
        // Fold the tips toward the street, on the same face along both
        // runs. The elbow stays inside the coping's projected footprint.
        add(new T.BoxGeometry(.01,.128,.022).rotateX(1.34).translate(x,.97,.06),1.22,metal);
      }
    }
  }
  return finish();
}

// A course gives its height, half depth and the light on the band above it.
// The two outer pier faces also close exposed ends next to clipped gates.
// Keep every shoulder inside the original coping and leave the foot open
// below grade. The sloping cap sheds to either side of the wall.
type Course=readonly [height:number,halfDepth:number,light:number];
export function wallUnit(style:StoneStyle){
  const depth=style==='stone' ? .175/.405 : .12/.295;
  const body:Course[]=[
    [0,depth+.022,.71],[.098,depth+.022,.70],[.108,depth+.033,1.01],
    [.119,depth+.033,1.06],[.135,depth,1],[.917,depth,.53],
    [.937,.486,1.08],[.964,.486,1.12],[.978,0,1]
  ];
  const pier:Course[]=[
    [0,.474,.76],[.119,.474,1.02],[.135,.45,.97],[.918,.45,.64],
    [.942,.5,1.13],[.984,.5,1.12],[1,0,1]
  ];
  const positions:number[]=[],colours:number[]=[],uv:number[]=[],indices:number[]=[];
  function vertex(x:number,y:number,z:number,u:number,v:number,k:number){
    positions.push(x,y,z);
    colours.push(k,k,k);
    uv.push(u,v);
  }
  function profile(left:number,right:number,rows:Course[],isPier:boolean){
    for(let i=1;i<rows.length;i++){
      const [y0,r0,light]=rows[i-1],[y1,r1]=rows[i];
      const field=!isPier&&i===5;
      const xs=field?[left,left+.041,right-.041,right]:[left,right];
      // Split the jamb contact bands in the same draw as the brick face.
      // The UVs follow the bay, so a mortar joint continues through them.
      for(const side of [-1,1]){
        const first=positions.length/3;
        for(const x of xs){
          const shade=field&&(x===left||x===right) ? .64 : 1;
          const u=field?x+.5:(x-left)/(right-left);
          vertex(side*x,y0,side*r0,u,field?.012+.721*y0/.935:.8,shade*light*(y0===0?.7:1));
          vertex(side*x,y1,side*r1,u,field?.012+.721*y1/.935:.96,shade*light);
        }
        for(let j=0;j<xs.length-1;j++){
          const a=first+j*2;
          indices.push(a,a+2,a+1,a+2,a+3,a+1);
        }
      }
      if(!isPier)continue;
      for(const side of [-1,1]){
        const x=side===1?right:left;
        const a=positions.length/3;
        for(const z of [-side,side]){
          vertex(x,y0,z*r0,.5+z*r0,.8,light*(y0===0?.7:1));
          if(z===-side||r1>0)vertex(x,y1,z*r1,.5+z*r1,.96,light);
        }
        indices.push(a,a+1,a+2);
        if(r1>0)indices.push(a+2,a+1,a+3);
      }
    }
  }
  profile(-.45,.45,body,false);
  profile(-.5,-.45,pier,true);
  profile(.45,.5,pier,true);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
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

// Two half-posts meet at the surveyed bay endpoint. Use the same shaft
// as the distant mesh, with a continuous cast shoe and a peaked cap at
// close range. The old overlapping boxes also had hidden horizontal faces.
// Reuse those triangles for the sockets that hold the upper metal rail.
function fenceEnds(style:FenceStyle,rise:number){
  type Point=[number,number,number];
  const positions:number[]=[],colours:number[]=[],indices:number[]=[];
  const [,rail]=FENCE_RAILS[style];
  for(const side of [-1,1]){
    function face(a:Point,b:Point,c:Point,d:Point|null,light:number){
      const start=positions.length/3;
      for(const [x,y,z] of d?[a,b,c,d]:[a,b,c]){
        // A half turn at the other end preserves outward winding. Bake
        // foot weathering and contact shade under the overhanging lip.
        positions.push(side*x,y,side*z);
        const dust=1-T.MathUtils.smoothstep(y,0,.112);
        const shade=light*(1-.23*dust);
        colours.push(shade*(1+.28*dust),shade,shade*(1-.19*dust));
      }
      indices.push(start,start+1,start+2);
      if(d)indices.push(start,start+2,start+3);
    }
    function band(first:Point[],second:Point[],light:number){
      for(let i=0;i<4;i++){
        const next=(i+1)%4;
        face(first[i],first[next],second[next],second[i],light);
      }
    }
    function profile(w:number,y:number,z:number):Point[]{
      return [[.5-w,y,z],[.5,y,z],[.5,y,-z],[.5-w,y,-z]];
    }
    // Leave the shoe embedded at its original footing while keeping
    // its tapered shoulder visible above an attached pavement.
    const shoe=profile(.063,0,.47),base=profile(POST_WIDTH,.112+1.25*rise,.365);
    const shoulder=profile(POST_WIDTH,.927,.365);
    const lip=profile(.064,.951,.5),rim=profile(.064,.967,.5);
    band(shoe,base,1.24);
    band(base,shoulder,.98);
    band(shoulder,lip,.58);
    band(lip,rim,1.32);
    for(let i=0;i<4;i++)
      face(rim[i],rim[(i+1)%4],[.5,POST_TOP,0],null,1.49);

    if(style==='wood-rail')continue;
    // One flared collar per end. Its narrow end nests inside the beam
    // and its wide end inside the post, so no end plates are visible.
    const [,y,offset,,h,d]=rail;
    const z=side*offset;
    function socket(x:number,rise:number,reach:number):Point[]{
      return [[x,y+rise,z+reach],[x,y-rise,z+reach],
        [x,y-rise,z-reach],[x,y+rise,z-reach]];
    }
    band(socket(.405,h/2-.001,d/2-.003),socket(.449,h/2+.012,d/2+.06),1.46);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(positions.length/3*2),2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// The shaft has four planar sides meeting at hard right angles. Roll the
// highlights on its long edges and keep the forged head faceted. Weight by
// the two half widths in bay space so the instance normal matrix can apply
// the actual width and depth of a clipped span. No change to the silhouette.
function dressIron(bar:T.BufferGeometry){
  const {position:p,normal:n,color}=bar.attributes;
  bar.computeBoundingBox();
  const bounds=bar.boundingBox!;
  const x=(bounds.min.x+bounds.max.x)*.5;
  const normal=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const dx=p.getX(i)-x,z=p.getZ(i);
    const isTip=Math.abs(dx)<1e-6;
    const isHead=n.getY(i)>.02;
    const foot=p.getY(i)===bounds.min.y;
    if(!isHead&&!isTip){
      normal.fromBufferAttribute(n,i);
      if(Math.abs(normal.x)>.5)normal.z+=.32*Math.abs(dx)/z;
      else normal.x+=.32*Math.abs(z)/dx;
      normal.normalize();
      n.setXYZ(i,normal.x,normal.y,normal.z);
    }
    // A darker oxide wash at the crossbar, with slightly polished peaks.
    const light=color.getX(i)*(foot?.76:isTip?1.6:isHead?1.23:1.05);
    color.setXYZ(i,light*(foot?1.38:1),light,light*(foot?.78:1.04));
  }
}

// Each strand has two four-vertex faces. Bend their edge normals around the
// strand centreline, including where a raised lower rail shortens the weave.
// The normal matrix scales these from bay coordinates into the narrow depth
// of the real mesh. Keep the distant wire flat to limit specular shimmer.
function dressWire(wire:T.BufferGeometry){
  const {position:p,normal:n}=wire.attributes;
  const normal=new T.Vector3();
  for(let i=0;i<p.count;i+=4){
    const dx=p.getX(i+2)-p.getX(i),dy=p.getY(i+2)-p.getY(i);
    const len=Math.hypot(dx,dy);
    if(!len)continue;
    const face=n.getZ(i);
    for(let j=0;j<4;j++){
      const roll=(j%2?6:-6)*Math.sign(dx)/len;
      normal.set(-dy*roll,dx*roll,face).normalize();
      n.setXYZ(i+j,normal.x,normal.y,normal.z);
    }
  }
}

export function fenceCloseUp(style:FenceStyle,rise=0){
  const {add,finish}=moduleParts();
  const timber=style==='wood-rail',wire=style==='wire-mesh';
  const [lower,upper]=FENCE_RAILS[style];
  add(fenceBeam(lower,rise),wire?.87:.77);
  add(fenceBeam(upper),wire?1.13:timber?.77:.81);
  if(wire){
    const lattice=wireLattice(true,rise);
    dressWire(lattice);
    add(lattice,1.36);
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
    ironPickets(true,rise).forEach((bar,i)=>{
      add(bar,.95+.068*(i%3));
      dressIron(bar);
    });
  }
  return finish(fenceEnds(style,rise));
}

// A shared linear texture carries the fine foliage under the folded
// leaves. Layer overlapping, tapered leaf pairs over a dark understorey.
// Tile at the edges and mip down at distance without an alpha pass.
export function hedgeFinish(){
  const size=256,mask=size-1,pixels=new Uint8Array(size*size*4);
  let seed=491;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<pixels.length;i+=4){
    const v=55+random()*29;
    pixels[i]=v*.83;pixels[i+1]=v;pixels[i+2]=v*.87;pixels[i+3]=255;
  }
  for(let i=0;i<1400;i++){
    const x=Math.floor(random()*size),y=Math.floor(random()*size),tilt=random()*6.28;
    const length=4.5+random()*6;
    for(const side of [-1,1]){
      const a=tilt+side*.63,dx=Math.cos(a),dy=Math.sin(a);
      const light=108+random()*116;
      const width=length*.28;
      const x0=Math.floor(Math.min(0,dx*length)-width),x1=Math.ceil(Math.max(0,dx*length)+width);
      const y0=Math.floor(Math.min(0,dy*length)-width),y1=Math.ceil(Math.max(0,dy*length)+width);
      for(let u=x0;u<=x1;u++)for(let v=y0;v<=y1;v++){
        const t=(u*dx+v*dy)/length;
        if(t<0||t>1)continue;
        const across=v*dx-u*dy;
        if(Math.abs(across)>length*1.12*t*(1-t))continue;
        const k=4*(((y+v)&mask)*size+((x+u)&mask));
        const value=light*(.71+.26*t+(across>=0?.16:0));
        pixels[k]=value*(.8+.2*t);pixels[k+1]=value;pixels[k+2]=value*.83;
      }
    }
  }
  const map=new T.DataTexture(pixels,size,size);
  map.name='Tirana · hedge leaf pairs';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return new T.MeshStandardMaterial({map,color:new T.Color(1.81,1.58,1.85),
    vertexColors:true,side:T.DoubleSide,roughness:.94});
}

// A clipped hedge panel has its long axis on X. The same evergreen core,
// including its two end faces beside a gate, survives at both distances.
// Folded leaves stay inside the cleared footprint, without alpha planes.
export function hedgeUnit(detail:boolean) {
  const positions:number[]=[],colours:number[]=[],indices:number[]=[],uv:number[]=[];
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
  const contour=[0,.10,.39,.5,.56,.64,.70,.81,1.1,1.2];
  for(let j=0;j<=steps;j++){
    for(const [i,[z,y]] of section.entries()){
      // A neighbouring bay may be rotated by 180 degrees. Pin both end
      // rings to one symmetric profile so its clipped shoulders meet ours.
      const end=j===0||j===steps;
      const [otherZ,otherY]=section[stride-1-i];
      const height=y*(.95+.076*random()),width=z*(.94+.094*random());
      const v=point(j/steps-.5,end?(y+otherY)*.5:height,end?(z-otherZ)*.5:width,
        y>.8?0x617939:y>.5?0x345828:0x283d23,.48+.44*y+.2*random());
      uv.push(j/steps,contour[i]);
      if(j&&i)indices.push(v-stride-1,v,v-1,v-stride-1,v-stride,v);
    }
  }
  const last=steps*stride;
  // End faces use their own normals and UVs. Sharing their vertices
  // with the crown darkened every join, especially on short panels.
  for(const end of [0,last]){
    const first=positions.length/3;
    for(let i=0;i<stride;i++){
      const k=(end+i)*3;
      positions.push(positions[k],positions[k+1],positions[k+2]);
      colours.push(colours[k],colours[k+1],colours[k+2]);
      uv.push(positions[k+2]*.34,positions[k+1]*.65);
    }
    for(let i=1;i<stride-1;i++)indices.push(first,first+i+(end?0:1),first+i+(end?1:0));
  }
  // Attach the stem to an actual triangle on the undulating shell.
  // A uniform depth left leaves floating off the sides or buried in the
  // crown. Spend more samples on the two broad flanks than on the top.
  const strips=[1,7,2,6,1,7,3,5,4];
  if(detail)for(let i=0;i<81;i++){
    const strip=strips[i%strips.length],bay=i%steps;
    const triangle=6*(bay*(stride-1)+strip)+3*Math.floor(random()*2);
    const u=.14+.49*random(),w=(1-u)*(.16+.68*random());
    const at=(axis:number)=>positions[3*indices[triangle]+axis]*u+
      positions[3*indices[triangle+1]+axis]*w+positions[3*indices[triangle+2]+axis]*(1-u-w);
    const x=at(0),y=at(1),z=at(2),side=z<0?-1:1;
    const drift=(random()-.5)*.038,half=side*(.012+random()*.014);
    const reach=side*Math.min(.495-Math.abs(z),.071+.038*random());
    const rise=strip>=3&&strip<=5 ? Math.min(.997-y,.048+random()*.03) : -.057-random()*.049;
    const tint=i%5?0x668b42:0x8da048,light=.34+y*y*.64+random()*.19;
    const a=point(x,y,z,tint,.64*light);
    point(x+.44*drift-half,y+.44*rise,z+.32*reach,tint,.86*light);
    point(x+drift,y+rise,z+reach,tint,light*1.17);
    point(x+.55*drift+half,y+.55*rise,z+.44*reach,tint,light);
    // Keep each relief leaf on a single small patch of the texture.
    const su=x+.5,sv=y*.64;
    uv.push(su,sv,su-.006,sv+.012,su,sv+.024,su+.006,sv+.012);
    indices.push(a,a+1,a+2,a,a+2,a+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
