import * as THREE from 'three';
import { drawPaneCrack } from './paneFracture';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type OfficerUnit = 'fnsh' | 'shqiponjat' | 'operacionalja';
const { PI, sin, cos } = Math;
const ink = 0x111823, edge = 0x333e4b, silver = 0x9aabb9, pearl = 0xf1f4f7;
export const hoodie = 0x666f7b;

// Profiles in the original GLBs' bind space (millimetres). Only the outer
// garment changes. Keep the actual animated head, eyes and skin underneath.
type Ring = [y:number, width:number, depth:number, z:number, nape?:number, opening?:number];
type Point = [x:number,y:number,z:number];
function section(ring: Ring, fraction: number): Point {
  const [y,w,d,z,rise = 0,opening = 0] = ring;
  const angle = opening + fraction * 2 * (PI - opening);
  return [w*sin(angle), y + .5*rise*(1-cos(angle)), z + d*cos(angle)];
}

function fabric() {
  const panels: THREE.BufferGeometry[] = [];
  function panel(shape: THREE.BufferGeometry, tint: number) {
    const colour = new THREE.Color(tint);
    const pixels = new Float32Array(shape.getAttribute('position').count * 3);
    for (let j = 0; j < pixels.length; j += 3) colour.toArray(pixels, j);
    shape.setAttribute('color',new THREE.BufferAttribute(pixels,3));
    panels.push(shape);
  }
  function surface(tint: number, steps: number, rows: number, sample: (u:number, j:number)=>Point) {
    const geometry = new THREE.PlaneGeometry(1,1,steps,rows);
    const {position,uv} = geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      position.setXYZ(i,...sample(uv.getX(i),Math.round(uv.getY(i)*rows)));
    geometry.computeVertexNormals();
    panel(geometry,tint);
  }
  function shell(tint: number, rows: Ring[]) {
    surface(tint,28,rows.length-1,(u,j) => section(rows[j],u));
  }
  function piping(tint: number, radius: number, points: Point[]) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    panel(new THREE.TubeGeometry(curve,Math.max(5,points.length*2),radius,5),tint);
  }
  function finish(name: string, roughness: number) {
    const geometry = mergeGeometries(panels)!;
    for (const panel of panels) panel.dispose();
    geometry.scale(.001,.001,.001);
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      vertexColors:true, roughness, side:THREE.DoubleSide
    }));
    mesh.name = name;
    mesh.userData.bakeUniform = true;
    return mesh;
  }
  return {panel,surface,shell,piping,finish};
}

type Fabric = ReturnType<typeof fabric>;

// Folded knit wraps the cheeks, with a raised seam over the nose.
function faceCover(m: Fabric) {
  m.shell(ink,[
    [1534,98,119,40],[1564,86,116,39],[1590,85,116,40],[1605,83,117,47],
    [1624,83,118,56],[1656,88,118,63],[1681,92,123,65],[1703,95,124,68,30]
  ]);
  m.surface(ink,28,1,(u,j) => {
    const a = u*2*PI;
    return [(95+j)*sin(a),1703 + 15*(1-cos(a)) + j*11*Math.max(0,cos(a))**12,68+(124+j)*cos(a)];
  });
  m.surface(edge,28,1,(u,j) => {
    const a = u*2*PI;
    return [96*sin(a),1703 + 15*(1-cos(a)) + 4*j + 11*Math.max(0,cos(a))**12,68+125*cos(a)];
  });
  for (const s of [-1,1]) {
    m.piping(0x313946,1.4,[[80*s,1695,134],[55*s,1663,158],[32*s,1632,169],[21*s,1612,165]]);
    m.piping(0x30231f,2.7,[[11*s,1752,164],[26*s,1756,162],[41*s,1757,154],[53*s,1752,144]]);
  }
}

function hood(m: Fabric) {
  faceCover(m);
  // Visible skin between the balaclava and nose seam is the face texture
  // from the officer GLB. Fold the lower rim out over the sweatshirt.
  m.shell(ink,[
    [1689,98,130,62,10,.70],[1724,98,128,63,0,.65],
    [1755,93,125,63,0,.58],[1767,92,120,64],[1811,88,108,61],[1862,22,38,59]
  ]);
  const drape: Ring[] = [
    [1530,140,140,36,-14],[1547,151,151,40,-21],[1564,146,148,41,-10],
    [1582,131,135,50,-7,.2],[1629,124,139,57,8,.56],[1697,121,147,57,0,.73],
    [1750,115,148,59,0,.73],[1788,108,141,56,0,.48],[1800,101,137,52],
    [1837,88,113,49],[1862,64,85,46],[1877,29,36,47],[1880,0,0,47]
  ];
  m.shell(hoodie,drape);
  const opening = drape.slice(2,9);
  for (const side of [0,1]) {
    const rim = opening.map(row => section(row,side));
    m.piping(0x404753,7,rim);
    m.piping(0x88919c,3,rim.map(([x,y,z]) => [x,y,z+5]));
  }
  m.piping(0x515865,2,[[0,1800,190],[0,1858,142],[0,1881,48],[0,1838,-67],[0,1760,-91]]);
  for (const s of [-1,1]) m.piping(0xb5babf,2.6,[
    [36*s,1560,186],[53*s,1520,183],[74*s,1492,190],[82*s,1469,205]
  ]);
}

function hinge(m: Fabric, x: number, y: number, z: number) {
  for (const side of [-1,1]) for (const [radius,offset,tint] of [[19,0,ink],[14,3,edge],[7,6,silver]]) {
    const disc = new THREE.CylinderGeometry(radius,radius,5,12).rotateZ(.5*PI);
    m.panel(disc.translate(side*(x+offset),y,z),tint);
  }
}

// A curved lens, narrowing at each hinge. Both units share the same eye
// line. The bike helmet has an opaque smoked visor and a swept chin.
function lens(m: Fabric, bike: boolean) {
  const left = bike ? -1.33 : -1.47;
  const rows = bike ? [1665,1669,1680,1718,1753,1786,1792] : [1610,1614,1624,1680,1734,1787,1792];
  function point(u: number, j: number): Point {
    const t = 2*u-1, a = -left*t, curve = t**4;
    const z = cos(a);
    const lift = bike ? curve*(45-11*j) : curve*(59-10*j);
    const bulge = sin(j/6*PI);
    return [(128+5*bulge)*sin(a), rows[j]+lift, 63+(157+9*bulge)*z];
  }
  m.surface(ink,24,6,point);
  return point;
}

function fullFace(m: Fabric) {
  m.shell(pearl,[
    [1575,81,105,77,92],[1585,91,121,73,84],[1614,99,136,67,55],
    [1655,112,148,59,27],[1691,119,151,54,9],[1741,121,148,54],
    [1783,120,144,56],[1824,109,137,55],[1853,92,114,53],
    [1875,63,85,50],[1887,36,47,47],[1891,0,0,47]
  ]);
  m.shell(ink,[[1571,80,106,78,92],[1577,85,112,76,92],[1583,91,121,74,87]]);
  m.shell(0x384356,[[1603,101,135,69,68,1.48],[1616,104,139,67,67,1.43]]);
  // Thin silver arc on the gloss black lens and inset jaw vents.
  const point = lens(m,true);
  m.surface(0x536579,20,1,(u,j) => {
    const [x,y,z] = point(u,5);
    return [x,y-8+2*j,z+3];
  });
  m.surface(ink,8,1,(u,j) => {
    const x = (u-.5)*(48+29*j);
    return [x,1604+31*j,207 + j*2 - x*x*.0067];
  });
  for (const y of [1613,1624])
    m.piping(edge,2,[[-25,y,206],[0,y,211],[25,y,206]]);
  for (const s of [-1,1]) m.piping(ink,3.5,[
    [s*57,1617,183],[s*72,1626,165],[s*83,1633,147],[s*95,1648,122]
  ]);
  hinge(m,125,1738,101);
}

function fieldHelmet(m: Fabric) {
  faceCover(m);
  m.shell(0x182333,[
    [1766,99,128,62,-138],[1778,113,145,61,-132],[1798,113,148,56,-91],
    [1826,105,126,54,-38],[1854,88,103,53,-17],[1877,56,63,53,-10],[1885,0,0,53]
  ]);
  m.shell(ink,[[1762,106,139,62,-138],[1775,115,150,61,-134]]);
  m.shell(0x535f72,[[1769,115,151,61,-134],[1772,115,151,61,-134]]);
  // Liner visible behind the clear face screen.
  m.shell(ink,[[1633,98,124,59,0,.81],[1782,100,131,58,0,.80]]);
  hinge(m,116,1754,75);
}

// One small UV stamp shared by damaged close-up visors. It follows the
// original curved lens, leaving the eyes, shell and distant atlas untouched.
export function fracturedVisor(intact:THREE.MeshStandardMaterial) {
  const material=intact.clone();
  material.name='FNSH · fractured visor';
  material.roughness=.36;
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=128;
  const ctx=canvas.getContext('2d');
  if (!ctx) {
    material.opacity=.4;
    return material;
  }
  ctx.fillStyle='rgba(171,218,238,.15)';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(.34,0,0,.31,70,-22);
  drawPaneCrack(ctx,9287);
  material.map=new THREE.CanvasTexture(canvas);
  material.map.colorSpace=THREE.SRGBColorSpace;
  material.opacity=1;
  material.color.setHex(0xffffff);
  return material;
}

export function headwear(unit:OfficerUnit) {
  const m = fabric();
  const group = new THREE.Group();
  group.name = unit + ' · headwear';
  const casual = unit === 'operacionalja';
  if (casual) hood(m);
  else if (unit === 'shqiponjat') fullFace(m);
  else fieldHelmet(m);
  group.add(m.finish(casual ? 'Hood and knit mask' : unit === 'shqiponjat' ?
    'White motorcycle helmet · black visor' : 'FNSH shell and mask',casual ? .9 : .44));
  if (unit === 'fnsh') {
    const screen = fabric();
    lens(screen,false);
    const clear = screen.finish('Clear face screen',.18);
    clear.material.vertexColors = false;
    clear.material.color.setHex(0xabdaee);
    clear.material.transparent = true;
    clear.material.depthWrite = false;
    clear.material.opacity = .15;
    clear.material.forceSinglePass = true;
    clear.userData.bakeUniform = false;
    group.add(clear);
  }
  return group;
}
