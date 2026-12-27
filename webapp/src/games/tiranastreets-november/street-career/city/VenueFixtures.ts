import * as T from 'three';
import { acquireDistanceTreeTexture } from '../../../tirana-street-life/DistantBroadleafLayer';
import { grassSurface } from '../../../tirana-environment/grassSurface';
import { squarePavingTexture } from '../../../tirana-environment/SquarePaving';
import { Parts } from '../../../tirana-environment/parkEquipment';
import { courtKit } from '../../../tirana-environment/courtEquipment';
import { courtTexture } from '../../../tirana-environment/courtPaint';
import type { VenueSite } from './venueSites.mjs';

const iron = 0x233b46, ivory = 0xfff4dc, wood = 0xae6437;

// Use the same markings, sagging net and white tape as Tirana's mapped courts.
export function tennisCourt(width: number, depth: number, clay = false) {
  const court = new T.Group();
  const map = courtTexture(clay ? 'redTennis' : 'tennis');
  const floor = new T.Mesh(
    new T.BoxGeometry(width, .08, depth),
    new T.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x497862, roughness: .95 })
  );
  floor.position.y = -.04;
  floor.receiveShadow = true;
  const net = new T.Mesh(courtKit('tennis'), new T.MeshStandardMaterial({ vertexColors: true }));
  net.scale.set(width * .085, width < 10 ? .84 : 1, 1);
  net.name = 'Tennis net';
  court.add(floor, net);
  return court;
}

function parkTable(parts: Parts, domino: boolean) {
  parts.rod([0, .04, 0], [0, .75, 0], .17, iron);
  parts.rod([0, 0, 0], [0, .06, 0], .4, iron);
  parts.box([0, .74, 0], [1.3, .1, 1.3], wood);
  parts.box([0, .79, 0], [1.18, .02, 1.18], domino ? 0x25495c : 0x14654f);
  for (const side of [-1, 1]) {
    for (const axis of [0, 1]) {
      const x = axis ? side : 0, z = axis ? 0 : side;
      parts.rod([x, 0, z], [x, .43, z], .09, iron);
      for (let i = -1; i <= 1; i++) {
        parts.box([x * (1 + i * .14), .44, z * (1 + i * .14)],
          axis ? [.13, .065, .55] : [.55, .065, .13], wood);
      }
    }
  }
  if (domino) {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * .116;
      parts.box([x, .815, 0], [.11, .03, .054], ivory);
      parts.box([x, .831, 0], [.002, .002, .052], iron);
      for (const side of [-1, 1]) {
        const n = side < 0 ? i : i + 1;
        const pip = (a: number, b: number) => {
          const u = x + side * .0275 + a * .014;
          parts.rod([u, .83, b * .014], [u, .832, b * .014], .004, iron);
        };
        if (n % 2) pip(0, 0);
        for (const t of [-1, 1]) {
          if (n >= 2) pip(t, t);
          if (n >= 4) pip(t, -t);
          if (n === 6) pip(t, 0);
        }
      }
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        parts.box([i * .108, .802, side * .36], [.1, .004, .146], ivory);
        parts.box([i * .108, .805, side * .36], [.087, .002, .132], 0x8e2d3b);
      }
    }
    for (let i = -1; i <= 1; i++) {
      parts.box([i * .126, .802, 0], [.112, .004, .16], ivory);
      for (const sign of [-1, 1])
        parts.box([i * .126, .805, sign * .033], [.031, .002, .031], i ? 0xbb1726 : iron);
    }
  }
}

function pingPong(parts: Parts) {
  parts.box([0, .73, 0], [1.525, .06, 2.74], 0x18528b);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) parts.box([side * .63, .35, end * 1.12], [.065, .7, .065], iron);
    parts.box([0, .761, side * 1.36], [1.525, .002, .02], ivory);
    parts.box([side * .752, .761, 0], [.02, .002, 2.74], ivory);
    parts.box([side * .78, .834, 0], [.025, .18, .035], iron);
    parts.rod([side * .37, .764, side * .91], [side * .37, .783, side * .91], .09,
      side > 0 ? 0xca293b : 0x161c25, 16);
    parts.box([side * .37, .775, side * 1.05], [.036, .026, .14], wood);
  }
  parts.box([0, .761, 0], [.008, .002, 2.74], ivory);
  parts.box([0, .84, 0], [1.56, .15, .009], 0x1d2e44);
  parts.box([0, .918, 0], [1.56, .008, .011], ivory);
}

function racingFlag(parts: Parts) {
  parts.box([0, .07, 0], [.52, .14, .52], iron);
  parts.rod([0, .14, 0], [0, 2.67, 0], .035, iron);
  parts.box([0, 1.5, 0], [.7, .13, .055], 0xf34d24);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 6; y++)
    parts.box([(x - 1.5) * .175, 1.65 + y * .175, 0], [.175, .175, .05], (x + y) % 2 ? 0x101621 : ivory);
}

export function streetFixture(site: VenueSite) {
  const group = new T.Group();
  group.name = 'TPG · ' + site.id + ' · ' + site.slug;
  if (site.slug === 'tennisroyal') {
    group.add(tennisCourt(site.w, site.d));
  } else {
    const parts = new Parts();
    if (site.slug === 'tabletennisroyal') pingPong(parts);
    else if (site.slug === 'kartroyale') racingFlag(parts);
    else parkTable(parts, site.slug === 'domino-royal');
    const mesh = new T.Mesh(parts.finish(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .6 }));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.rotation.y = site.yaw;
  return group;
}

// A small backdrop for paused game previews. In free roam the surrounding
// landscape, walking paths and vegetation are already part of the city.
export function outdoorSetting(dirty:()=>void, tennis=false) {
  const group = new T.Group();
  const parts = new Parts();
  const z = tennis ? -15.5 : 0;
  const turf=new T.MeshStandardMaterial({roughness:1,vertexColors:true});
  grassSurface(turf,'park');
  const lawn = new T.PlaneGeometry(tennis?150:60,tennis?150:60,60,60).rotateX(-Math.PI/2);
  const points=lawn.attributes.position;
  const shades=new Float32Array(points.count*3);
  for(let i=0;i<points.count;i++){
    const radius = Math.hypot(points.getX(i)*.22,points.getZ(i)-z+6.5);
    // Soft cover beneath the two rows of trees. No extra light or depth pass.
    const shade=.56+.44*T.MathUtils.smoothstep(radius,1,5.5);
    shades.fill(shade,i*3,i*3+3);
  }
  lawn.setAttribute('color',new T.BufferAttribute(shades,3));
  const lawnMesh=new T.Mesh(lawn,turf);
  lawnMesh.position.y=-.03;
  group.add(lawnMesh);
  const pavement = typeof document==='undefined' ? null : squarePavingTexture(true);
  if(tennis)pavement?.repeat.set(2,3.5);
  const deck = new T.Mesh(new T.PlaneGeometry(tennis?20:4.9,tennis?35:4.9).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({map:pavement,roughness:.87}));
  group.add(deck);
  // A stone rim, shaded soil and irregularly sized shrubs in a single batch.
  const hedge = new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshStandardMaterial({roughness:.9}),7*24);
  const dummy = new T.Object3D();
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.1;
    parts.box([x, .18, -3.15], [2.06, .38, .78], 0x958574);
    parts.box([x, .38, -3.15], [2.09, .07, .82], 0xd2c4b5);
    parts.box([x, .42, -3.15], [1.92, .02, .67], 0x423127);
    for(let j=0;j<24;j++){
      const k=(i+3)*24+j;
      dummy.position.set(x+(j%8-3.5)*.235,.54+.04*Math.sin(k),-3.15+.22*(Math.floor(j/8)-1));
      dummy.scale.set(.19,.18+.056*Math.sin(k*2.11),.17);
      dummy.rotation.set(k,0,k*.56);
      dummy.updateMatrix();
      hedge.setMatrixAt(k,dummy.matrix);
      hedge.setColorAt(k,new T.Color([0x486125,0x34552e,0x527934,0x3f6527][k%4]));
    }
  }
  const beds = new T.Mesh(parts.finish(), new T.MeshStandardMaterial({ vertexColors: true }));
  hedge.position.z=beds.position.z=z;
  group.add(hedge,beds);
  // The camera stays on one side of this preview. Reuse the city's
  // distant tree silhouettes without loading a forest of individual GLBs.
  const trees = acquireDistanceTreeTexture('/assets/tirana-streets/city-realism/urban-tree-distance-v1.webp');
  const leaves = new T.MeshBasicMaterial({alphaTest:.42});
  const grove = new T.InstancedMesh(new T.PlaneGeometry(1,1),leaves,18);
  grove.visible=false;
  for(let i=0;i<18;i++){
    const far=i>=9,h=(far?7:4.2)+.78*Math.sin(i*1.3);
    dummy.position.set((i%9-4)*(far?4:2.65)+(far?1.4:0),h*.452,z+(far?-10:-5.2));
    dummy.rotation.set(0,.13,0);
    dummy.scale.set(h*(.94+.11*Math.sin(i)),h*1.045,1);
    dummy.updateMatrix();
    grove.setMatrixAt(i,dummy.matrix);
    grove.setColorAt(i,new T.Color(far?0xaebeb9:i%2?0xeae8cb:0xffffff));
  }
  group.add(grove);
  let released=false;
  leaves.addEventListener('dispose',()=>{released=true;trees.release();});
  void trees.ready.then(map=>{
    if(released)return;
    leaves.map=map;
    // releaseTree leaves borrowed maps to their owner.
    grove.userData.borrowedMap=map;
    grove.visible=true;
    dirty();
  }).catch(()=>{}); // The court and plants remain usable without the skyline.
  return group;
}
