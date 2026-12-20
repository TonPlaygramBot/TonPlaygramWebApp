import * as THREE from 'three';
import { createTrucks } from './waterCycle.mjs';

// The live and neighbouring renders expose the same set of tanks as the
// camera and street contacts. Hidden and refilling vehicles have no shadow.
/** @param {{visible?:boolean,offStreet:boolean,state:string}} tank */
export function truckOnStreet(tank) {
  return tank.visible !== false && !tank.offStreet && tank.state !== 'refill';
}

export const kuvendiDistrict = 4;

// The local 6.2 m carriageway runs from (-.07,-3) to (-.15,-51).
// Leave its white edge lines and crossing intact. Only surface the verges
// occupied by each vehicle's parking and service run in this gathering.
export function createTruckLayBys() {
  const trucks = createTrucks(0,kuvendiDistrict);
  /** @type {number[]} */
  const points = [];
  /** @type {number[]} */
  const colours = [];
  /** @type {number[]} */
  const uv = [];
  const colour = new THREE.Color();
  let seed = 179;
  const random = () => (seed = Math.imul(seed,16807) >>> 0) / 4294967296;

  /** @param {number} side @param {number} back @param {number} front @param {number} outer */
  function bay(side,back,front,outer) {
    // Taper the outer corners at both entrances. The service strip has
    // dark expansion joints, a cut-stone kerb and a recessed road gutter.
    const inner = 3.082, gutter = inner+.31, edge = outer-.21;
    const rows = Math.ceil((front-back)/1.07), step = (front-back)/rows;
    /** @param {number} across @param {number} z @param {number} h */
    function vertex(across,z,h) {
      const taper = Math.max(0, 1.24 - Math.min(z-back,front-z));
      const x = side*(across-taper*Math.max(0,across-outer+2)*.42)
        + (-.07 + .08*(z+3)/48)*Math.max(0,1-(across-inner)/2);
      points.push(x,h,z);
      colours.push(colour.r,colour.g,colour.b);
      uv.push((Math.abs(x)-8.15)/4,z/4);
    }
    /** @param {number} a @param {number} b @param {number} z0 @param {number} z1
     * @param {number} h @param {number} tint @param {number} [value] */
    function slab(a,b,z0,z1,h,tint,value=1) {
      colour.setHex(tint).multiplyScalar(value);
      const left = side>0 ? a : b, right = side>0 ? b : a;
      vertex(left,z0,h); vertex(left,z1,h); vertex(right,z1,h);
      vertex(left,z0,h); vertex(right,z1,h); vertex(right,z0,h);
    }
    const col = (edge-gutter)/5;
    for (let j=0;j<rows;j++) {
      const z = back+j*step;
      // All heights are relative to the road frame. The bed sits above
      // the city's asphalt, below the slab faces and the vehicle shadows.
      slab(inner,outer,z,z+step,-.012,0x484a49);
      slab(inner,gutter-.012,z+.01,z+step-.01,-.005,0x595c5d,.92+.16*random());
      slab(edge+.01,outer,z+.014,z+step-.014,.014,0x95938a,.89+.21*random());
      for (let i=0;i<5;i++) {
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

  for (const side of [-1,1]) {
    const spans = trucks.filter(t=>side*t.x>0).map(t=>({
      back:t.z-t.travelLimit-4,front:t.z+4,outer:Math.abs(t.x)+1.87
    })).sort((a,b)=>a.back-b.back);
    let run = spans[0];
    if (!run) continue;
    for (const next of spans.slice(1)) {
      // Merge nearly touching bays, preserving the lawn between distant ones.
      if (next.back-run.front<=1.25) {
        run.front=Math.max(run.front,next.front);
        run.outer=Math.max(run.outer,next.outer);
      } else {
        bay(side,run.back,run.front,run.outer);
        run=next;
      }
    }
    bay(side,run.back,run.front,run.outer);
  }

  // One repeating aggregate texture for all paving. The paired worn tracks
  // run along local Z and stay fixed on the ground as the tankers move.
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
  const material = new THREE.MeshLambertMaterial({map,vertexColors:true});
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'Kuvendi · paved tanker bays';
  mesh.receiveShadow=true;
  return {mesh,dispose() {geometry.dispose(); material.dispose(); map.dispose();}};
}
