import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {polygonContains} from '../tiranastreets/shared/architecture.mjs';
import {segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {parkGeometry,Parts} from './parkEquipment';
import {MAPPED_PARKS} from './mappedAmenitiesCore.mjs';
import {bridgeRibOffsets, downtownPlayPoint, etcRoofText, findEtcWalkBridge, gardenBedCentres} from './etcCorridor.mjs';

type Point = {x: number; z: number};
type Detail = {anchor: Point; radius: number; make: () => T.Group; object?: T.Group};
type Part = T.BufferGeometry[];

function box(into: Part, x: number, y: number, z: number, width: number, height: number, depth: number, pitch = 0) {
  into.push(new T.BoxGeometry(width,height,depth).rotateX(pitch).translate(x,y,z));
}
function batch(root: T.Group, parts: Part, material: T.MeshStandardMaterial) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  if (!geometry) { material.dispose(); return; }
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;
  root.add(mesh);
}
function material(color: number, roughness = 0.64, metalness = 0.16) {
  return new T.MeshStandardMaterial({color,roughness,metalness});
}
function rib(width: number, z: number) {
  // An original curved steel ribbon, not a trace or extrusion of a sponsor logo.
  const face = new T.Shape();
  face.moveTo(-width,0.19);
  face.bezierCurveTo(-width,2.6,-0.95,4.45,0.86,4.92);
  face.quadraticCurveTo(0.16,4.14,0.31,3.32);
  face.quadraticCurveTo(width,2.27,width,0.19);
  face.lineTo(width-0.17,0.19);
  face.quadraticCurveTo(width-0.17,2.10,0.12,3.14);
  face.quadraticCurveTo(-0.05,3.84,0.43,4.57);
  face.bezierCurveTo(-1.05,3.88,-width+0.19,2.53,-width+0.19,0.19);
  face.closePath();
  return new T.ExtrudeGeometry(face,{depth:0.16,bevelEnabled:false,curveSegments:8}).translate(0,0,z-0.08);
}
function makeBridge(road: NonNullable<ReturnType<typeof findEtcWalkBridge>>, offsets: number[]) {
  const root = new T.Group(), ribs: Part = [], collars: Part = [];
  const dx = road.b[0]-road.a[0], dz = road.b[1]-road.a[1];
  const width = road.w/2+0.10;
  // Six evenly spaced ribs with clear entrances and the original walking width.
  for (const z of offsets) {
    ribs.push(rib(width,z));
    for (const side of [-1,1]) box(collars,side*(width-0.055),0.34,z,0.25,0.28,0.25);
  }
  batch(root,ribs,material(0xc52034,0.37,0.38));
  batch(root,collars,material(0xb9bfc0,0.43,0.54));
  root.position.set((road.a[0]+road.b[0])/2,0,(road.a[1]+road.b[1])/2);
  root.rotation.y = Math.atan2(dx,dz);
  root.name = 'Ura e Vodafone-it · Lana';
  return root;
}

function makeEtcText(site: NonNullable<ReturnType<typeof etcRoofText>>) {
  const root = new T.Group(), letters: Part = [], supports: Part = [];
  const t = 0.23, h = 1.7, w = 1.1, spacing = 1.46, centre = 1.14;
  const add = (x: number,y: number,ww: number,hh: number) => box(letters,x,centre+y,0.14,ww,hh,0.25);
  for (const offset of [-spacing,spacing]) {
    add(offset-w/2+t/2,0,t,h);
    for (const sign of [-1,1]) add(offset+t/2,sign*(h-t)/2,w-t,t);
  }
  add(-spacing+t/2,0,w-t-0.16,t);
  add(0,(h-t)/2,w,t);
  add(0,-t/2,t,h-t);
  for (const x of [-1.50,0,1.50]) box(supports,x,0.22,-0.02,0.12,0.44,0.45);
  box(supports,0,0.37,-0.03,4.18,0.12,0.18);
  batch(root,letters,new T.MeshStandardMaterial({color:0xe8e0d5,roughness:0.36,metalness:0.12,emissive:0xa35639,emissiveIntensity:0.22}));
  batch(root,supports,material(0x323c41));
  root.position.set(site.x,site.roof+groundHeight(site.x,site.z),site.z);
  root.rotation.y = site.yaw;
  root.name = 'Galeria ETC · roof identifier';
  return root;
}

function makePlayground(site: Point) {
  const root=new T.Group();
  const frame=new T.Mesh(parkGeometry('lookout'),new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  frame.receiveShadow=true;
  root.add(frame);
  root.position.set(site.x,groundHeight(site.x,site.z),site.z);
  root.name='Downtown One · Kënd lojërash';
  return root;
}

function gardenBeds(centres:readonly (readonly [number,number])[]) {
  const root=new T.Group(), parts=new Parts();
  // A low stone kerb with soil, planting and a short slatted seat on one end.
  parts.box([0,.086,0],[2.76,.17,5.44],0xb6afa0);
  parts.box([0,.17,0],[2.45,.07,5.13],0x647644);
  for(const sign of [-1,1]){
    parts.box([1.313*sign,.19,0],[.134,.13,5.44],0xd7d2c9);
    parts.box([0,.19,2.646*sign],[2.49,.13,.148],0xd7d2c9);
    parts.box([.76*sign,.315,2.32],[.16,.24,.42],0x575855);
  }
  for(let i=0;i<4;i++)parts.box([0,.469,2.12+i*.126],[2.19,.068,.111],i%2?0x956140:0xa86f46);
  for(let i=0;i<13;i++){
    const x=(i%2?-.68:.68)+Math.sin(i)*.124,z=-2.12+i*.298;
    const h=.31+.1*Math.cos(3.7*i);
    parts.rod([x,.18,z],[x,h+.28,z],.037,0x574b32);
    for(let j=0;j<3;j++){
      const a=j*2.094+i;
      parts.crown([x+.16*Math.cos(a),h+.14+(j%2)*.16,z+.16*Math.sin(a)],[.32,.34,.26],
        [0x476333,0x658545,0x587637][j],a);
    }
  }
  const mesh=new T.InstancedMesh(parts.finish(),new T.MeshStandardMaterial({vertexColors:true,roughness:.87}),centres.length);
  mesh.receiveShadow=true;
  const matrix=new T.Matrix4();
  centres.forEach(([x,z],i)=>mesh.setMatrixAt(i,matrix.makeRotationY(.654+(i%2)*Math.PI).setPosition(x,groundHeight(x,z),z)));
  mesh.computeBoundingSphere();
  root.add(mesh);
  root.name='7 Xhuxhat · lulishte';
  return root;
}

export class EtcCorridorDetails {
  readonly group = new T.Group();
  private readonly items: Detail[] = [];

  constructor(world: typeof WORLD, options: StreetDetailOptions) {
    this.group.name = 'Tirana:ETC-and-Downtown-corridor';
    const excluded = options.track ? ribbonExclusion(options.track) : () => false;
    const road = findEtcWalkBridge(world.roads);
    if (road) {
      const x = (road.a[0]+road.b[0])/2, z = (road.a[1]+road.b[1])/2;
      const offsets = bridgeRibOffsets(road,excluded);
      if (offsets.length) this.items.push({anchor:{x,z},radius:300,make:() => makeBridge(road,offsets)});
    }
    const site = etcRoofText(world.buildings);
    if (site) this.items.push({anchor:site,radius:640,make:() => makeEtcText(site)});
    const play = downtownPlayPoint(MAPPED_PARKS,world.buildings,(x,z,radius) =>
      !excluded(x,z,radius) &&
      !world.roads.some(r => segmentDistance(x,z,r.a,r.b) < radius+r.w/2) &&
      !world.buildings.some(b => polygonContains(x,z,b.p) ||
        b.p.some((p,i) => segmentDistance(x,z,p,b.p[(i+1)%b.p.length]) < radius))
    );
    const beds=gardenBedCentres(MAPPED_PARKS,world.buildings,excluded);
    if (beds.length) this.items.push({anchor:{x:482,z:348},radius:146,make:() => gardenBeds(beds)});
    if (play) this.items.push({anchor:play,radius:130,make:() => makePlayground(play)});
  }

  update(viewer: Point, battery: boolean) {
    for (const item of this.items) {
      const visible = Math.hypot(item.anchor.x-viewer.x,item.anchor.z-viewer.z) < item.radius*(battery?0.8:1);
      if (visible && !item.object) {
        item.object = item.make();
        this.group.add(item.object);
      }
      if (item.object) item.object.visible = visible;
    }
  }

  dispose() {
    this.group.traverse(o => {
      if (!(o instanceof T.Mesh)) return;
      if (o instanceof T.InstancedMesh) o.dispose();
      o.geometry.dispose();
      (o.material as T.Material).dispose();
    });
    this.group.removeFromParent();
    this.group.clear();
    this.items.length = 0;
  }
}
