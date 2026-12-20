import * as THREE from 'three';
import { WORLD } from '../shared/centralWorld.mjs';
import { facadeEdges } from '../../tirana-city-source/sourceCore.mjs';
import { toLocal } from './cityWalk.mjs';
import { toptaniIndex, toptaniPosts } from './toptani.mjs';

// The live and neighbouring renders expose the same set of tanks as the
// camera and street contacts. Hidden and refilling vehicles have no shadow.
/** @param {{visible?:boolean,offStreet:boolean,state:string}} tank */
export function truckOnStreet(tank) {
  return tank.visible !== false && !tank.offStreet && tank.state !== 'refill';
}

export const kuvendiDistrict = toptaniIndex;

// The three posts are stationary. The Kuvendi driveway already has a
// 6.2 m carriageway wide enough for the entire reserve truck.
export function createTruckLayBys() {
  /** @type {number[]} */
  const points = [];
  /** @type {number[]} */
  const colours = [];
  /** @type {number[]} */
  const uv = [];
  const colour = new THREE.Color();
  let seed = 179;
  const random = () => (seed = Math.imul(seed,16807) >>> 0) / 4294967296;

  // Project the centre onto a mapped kerb. Each short extension follows
  // the actual street edge, so the aggregate and seams turn with the bay.
  /** @param {{x:number,z:number}} post
   * @param {number} ax @param {number} az @param {number} bx @param {number} bz
   * @param {number} inner @param {number} outer @param {number} columns
   * @param {number} start @param {number} end */
  function bay(post,ax,az,bx,bz,inner,outer,columns,start,end) {
    const length = Math.hypot(bx-ax,bz-az);
    const ux = (bx-ax)/length, uz = (bz-az)/length;
    const centre = (post.x-ax)*ux+(post.z-az)*uz;
    const edge = outer-.19, gutter = columns ? inner+.31 : edge;
    const rows = Math.ceil((end-start)/1.07), step = (end-start)/rows;
    /** @param {number} across @param {number} along @param {number} h */
    function vertex(across,along,h) {
      const taper = Math.max(0, .66 - Math.min(along-start,end-along));
      const offset = across - taper*.4*(across-inner)/(outer-inner);
      points.push(ax+ux*(centre+along)+uz*offset,h+.012,az+uz*(centre+along)-ux*offset);
      colours.push(colour.r,colour.g,colour.b);
      uv.push((across-inner)/4,along/4);
    }
    /** @param {number} a @param {number} b @param {number} z0 @param {number} z1
     * @param {number} h @param {number} tint @param {number} [value] */
    function slab(a,b,z0,z1,h,tint,value=1) {
      colour.setHex(tint).multiplyScalar(value);
      vertex(a,z0,h); vertex(a,z1,h); vertex(b,z1,h);
      vertex(a,z0,h); vertex(b,z1,h); vertex(b,z0,h);
    }
    const col = columns ? (edge-gutter)/columns : 0;
    for (let j=0;j<rows;j++) {
      const z = start+j*step;
      // All heights are relative to the road frame. The bed sits above
      // the city's asphalt, below the slab faces and the vehicle shadows.
      slab(inner,outer,z,z+step,-.012,0x484a49);
      slab(inner,gutter-.012,z+.01,z+step-.01,-.005,0x595c5d,.92+.16*random());
      slab(edge+.01,outer,z+.014,z+step-.014,.014,0x95938a,.89+.21*random());
      for (let i=0;i<columns;i++) {
        const x = gutter+i*col;
        const tone = (.89+.21*random())*(i===0 ? .82 : 1);
        slab(x+.011,x+col-.011,z+.012,z+step-.012,0,0x817f78,tone);
      }
      if (j%7===3) {
        slab(inner+.027,gutter-.037,z+.15,z+.78,.001,0x343737);
        for (let i=0;i<9;i++) {
          const gap=z+.181+i*.067;
          slab(inner+.044,gutter-.054,gap,gap+.026,.006,0x75756f);
        }
      }
    }
  }

  // Local coordinates of the WORLD road segments. The black tanker
  // overhangs the asphalt slightly. End its gutter before the diagonal
  // footpath. The white tanker needs a wider apron beside the 3 m path.
  bay(toptaniPosts[0],-.1515,-51.0386,-.0119,-59.3988,3.1,3.73,0,-3.38,4);
  bay(toptaniPosts[1],5.0792,-52.1654,27.2354,-56.9073,1.5,3.94,3,-4.15,4.15);

  // One repeating aggregate texture for both strips.
  const size = 128, pixels = new Uint8Array(size*size*4);
  for (let z=0;z<size;z++) for (let x=0;x<size;x++) {
    const track = Math.abs((x+.5)*4/size-2)-1;
    const grain = random()*.18+.77-.14*Math.exp(-24*track*track)+.035*Math.sin(x*.34+z*.13);
    const k=(z*size+x)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=Math.min(255,255*grain);
    pixels[k+3]=255;
  }
  const map = new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({map,vertexColors:true,
    polygonOffset:true,polygonOffsetFactor:-.6,polygonOffsetUnits:-2});
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'Kuvendi · paved tanker bays';
  mesh.receiveShadow=true;
  return {mesh,dispose() {geometry.dispose(); material.dispose(); map.dispose();}};
}

// Free Protest uses the lightweight street view. Fill the missing stretch
// of the Kalaja promenade there, including the footpath to George Bush.
// One mitered ribbon, with a continuous stone course around each turn.
export function createKalajaPaving() {
  // The first junction meets the asphalt at x=3.02 in the Bush frame.
  // Beyond the white tanker the 3 m connector opens into the promenade.
  // The centre line follows WORLD and Kalaja way 458859558. The widths
  // follow the game corridor and include both ends of each barrier.
  const points = [
    [393.21,42.97,2.5,1.5],
    [388.53,56.79,2.7,1.5],
    [385.94,64.43,3.3,3.3],
    [382.84,65.14,3.45,3.45],
    [379.36,65.96,3.6,3.6],
    [373.78,67.86,3.7,3.7],
    [363.41,71.39,3.85,3.85],
    [347.21,76.91,3.95,3.95],
    [344.04,78.10,3.95,3.95],
    [340.72,79.35,3.95,3.95],
    [274.75,104.16,3.95,3.95]
  ].map(([x,z,left,right])=>({...toLocal(kuvendiDistrict,{x,z}),left,right}));
  const start=toLocal(kuvendiDistrict,{x:394.92,z:37.90});
  const first=points[0];
  points.unshift({...first,x:3.02,z:start.z+(first.z-start.z)*(3.02-start.x)/(first.x-start.x)});
  const segments=points.slice(1).map((b,i)=>{
    const a=points[i], dx=b.x-a.x, dz=b.z-a.z, length=Math.hypot(dx,dz);
    return {x:dz/length,z:-dx/length,length};
  });
  /** @type {number[]} */
  const positions=[];
  /** @type {number[]} */
  const colours=[];
  /** @type {number[]} */
  const uvs=[];
  const colour=new THREE.Color();
  let distance=0;
  const rows=points.map((p,i)=>{
    const before=segments[i-1] ?? segments[0], after=segments[i] ?? before;
    if (i) distance+=before.length;
    const scale=1/(1+before.x*after.x+before.z*after.z);
    // Cut the first end square to the carriageway instead of projecting
    // the inside corner across the white line.
    const nx=i ? (before.x+after.x)*scale : 0;
    const nz=i ? (before.z+after.z)*scale : 1/after.z;
    const l=-p.left,r=p.right;
    return [l,l,l+.18,l+.36,l+.45,0,r-.45,r-.36,r-.18,r,r].map((offset,j)=>({
      x:p.x+nx*offset,z:p.z+nz*offset,y:j===0 || j===10 ? -.096 : .002,
      u:offset/3,v:distance/3
    }));
  });
  /** @param {typeof rows[number][number]} v */
  function vertex(v) {
    positions.push(v.x,v.y,v.z);
    colours.push(colour.r,colour.g,colour.b);
    uvs.push(v.u,v.v);
  }
  const stone=0xc8bba4;
  const bands=[0x787264,0xadab9e,0x6d6b64,0xe0d8c5,stone,stone,0xe0d8c5,0x6d6b64,0xadab9e,0x787264];
  for (let i=0;i<segments.length;i++) {
    const a=rows[i], b=rows[i+1];
    // Drop the outer border across the 6.2 m Kuvendi driveway.
    const driveway=i===8 || i===9;
    for (let j=0;j<bands.length;j++) {
      if (driveway && j===9) continue;
      colour.setHex(driveway && j>=6 ? stone : bands[j]);
      vertex(a[j]); vertex(b[j]); vertex(b[j+1]);
      vertex(a[j]); vertex(b[j+1]); vertex(a[j+1]);
    }
  }
  // Continue the same stone under the Bush barricades. The inner
  // edges follow both white lines, leaving the carriageway open.
  const bushEdge=[];
  for (const side of [-1,1]) {
    const [a,b]=[-49,-24].map(z=>{
      const centre=-.1515+.0815*(z+51.0386)/48.0186;
      const offsets=[3.1,3.1,3.28,3.46,3.55,5.125,6.7,6.79,6.97,7.15,7.15];
      if (side>0 && z===-49) offsets[5]=rows[1][1].x-centre;
      const strip=offsets.map((offset,j)=>{
        const x=centre+side*offset;
        let end=z;
        if (side>0 && z===-49) {
          // Trim the mall-side paving to the actual angled edge. A
          // square end leaves a wedge of lawn between the two walks.
          const k=x<rows[1][1].x ? 0 : 1;
          const p=rows[k][1],q=rows[k+1][1];
          end=p.z+(q.z-p.z)*(x-p.x)/(q.x-p.x);
        }
        return {x,y:j===0 || j===10 ? -.096 : .002,z:end,u:side*offset/3,v:end/3};
      });
      if (side>0) bushEdge.push(strip[9]);
      return side<0 ? strip.reverse() : strip;
    });
    for (let j=0;j<bands.length;j++) {
      colour.setHex(bands[j]);
      vertex(a[j]); vertex(b[j]); vertex(b[j+1]);
      vertex(a[j]); vertex(b[j+1]); vertex(a[j+1]);
    }
  }
  // Fit the two walks to the mitred 1.68 m Toptani threshold. Its
  // southeast return touches the existing promenade, so cut the infill
  // into two polygons at the actual intersections. No new draw or solid.
  const mall=WORLD.buildings.find(b=>b.id==='177186612');
  if (mall) {
    const edges=facadeEdges(mall.p);
    const lip=edges.map((e,i)=>{
      const p=edges[(i+edges.length-1)%edges.length];
      const scale=1.68/(1+p.nx*e.nx+p.nz*e.nz);
      return toLocal(kuvendiDistrict,{x:e.a[0]+scale*(p.nx+e.nx),z:e.a[1]+scale*(p.nz+e.nz)});
    });
    const walk=rows.map(row=>row[1]);
    const along=(a,b,t)=>({x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z)});
    const meet=(a,b,c,d)=>{
      const side=p=>(p.x-c.x)*(d.z-c.z)-(p.z-c.z)*(d.x-c.x);
      return along(a,b,side(a)/(side(a)-side(b)));
    };
    function infill(outline) {
      const plan=outline.map(p=>new THREE.Vector2(p.x,p.z));
      colour.setHex(stone);
      for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(plan,[])) {
        for(const i of [a,c,b]){
          const {x,z}=outline[i];
          vertex({x,z,y:.002,u:x/3,v:z/3});
        }
      }
    }
    const end=along(lip[17],lip[18],(-24-lip[17].z)/(lip[18].z-lip[17].z));
    infill([bushEdge[1],bushEdge[0],...walk.slice(2,7),meet(lip[7],lip[6],walk[6],walk[7]),
      ...lip.slice(7,18),end]);
    const west=along(walk[10],walk[11],(lip[0].x-walk[10].x)/(walk[11].x-walk[10].x));
    infill([meet(lip[6],lip[5],walk[7],walk[8]),...walk.slice(8,11),west,...lip.slice(0,6)]);
    // Opposite the mall, follow the three actual shop walls. Leave the
    // planted verge and its mapped trees open, linking both ends of the
    // existing Bush sidewalk to the narrow walk past the shop entrances.
    const frontage=[];
    for(const [id,indices] of [
      ['409325635',[19,18,17,16,15,14,13]],
      ['409325655',[0,10,9,8,7,6]],
      ['660616285',[2]]
    ]) {
      const host=WORLD.buildings.find(b=>b.id===id);
      if (!host) continue;
      for(const i of indices) {
        const [x,z]=host.p[i];
        frontage.push(toLocal(kuvendiDistrict,{x,z}));
      }
    }
    if(frontage.length){
      const verge=-9.92;
      infill([...frontage,{x:verge,z:frontage.at(-1).z},{x:verge,z:frontage[0].z}]);
      for(const z of [-47,-26]){
        const link=t=>({x:-.1515+.0815*(t+51.0386)/48.0186-7.15,z:t});
        infill([link(z),link(z+1.88),{x:verge,z:z+1.88},{x:verge,z}]);
      }
    }
  }
  // Staggered 75 × 37.5 cm flags. Bake joints, edge highlights and
  // limestone grain into one 3 m repeat instead of adding tile meshes.
  const size=256, pixels=new Uint8Array(size*size*4);
  let seed=458859558;
  const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const tones=Array.from({length:32},()=>.84+.13*rand());
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const row=y>>5, sx=(x+32*(row%2))%size, i=sx%64, j=y%32;
    const tile=tones[row*4+(sx>>6)];
    const edge=!i || !j ? .55 : i===1 || j===1 ? 1.05 : i===63 || j===31 ? .87 : 1;
    const grain=tile*(.93+.14*rand())*edge;
    const k=4*(y*size+x);
    pixels[k]=pixels[k+1]=pixels[k+2]=Math.min(255,255*grain);
    pixels[k+3]=255;
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({map,vertexColors:true,
    polygonOffset:true,polygonOffsetFactor:-.45,polygonOffsetUnits:-2});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Kalaja · Murat Toptani';
  mesh.receiveShadow=true;
  return {mesh,dispose() {geometry.dispose(); material.dispose(); map.dispose();}};
}
