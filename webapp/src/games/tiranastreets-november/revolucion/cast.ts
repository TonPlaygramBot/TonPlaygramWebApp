import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Role = 'turi' | 'marcher' | 'officer' | 'reporter';
type Point = [number, number, number];

const ink = 0x171728, scarlet = 0xee2334, navy = 0x173569, cream = 0xfff6dc;
const labels = ['ZGJEDHJE TË LIRA', 'DORËHEQJE', 'POLICIA', 'TV'];
let material: THREE.MeshLambertMaterial | undefined;

export function drawEagle(c: CanvasRenderingContext2D) {
  c.save();
  // A symmetrical two-headed eagle, legible even on the back of Turi's jacket.
  c.fillStyle = '#10101b';
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    c.fill(new Path2D('M-2 -37 L19 -70 L53 -66 L60 -54 L38 -56 L21 -41 L18 -29 L57 -45 L94 -90 L90 -42 L64 0 L23 12 L12 51 L-2 73 Z'));
    for (let i = 0; i < 5; i++) {
      c.fill(new Path2D(`M19 ${i*10-28} L96 ${i*27-70} Q99 ${i*27-52} 80 ${i*24-42} L22 ${i*10-17} Z`));
    }
    c.fill(new Path2D('M0 23 L38 53 L63 51 L51 58 L59 68 L40 63 L0 38 L36 89 L16 85 L0 105 L-2 102 Z'));
    c.restore();
  }
  c.restore();
}

// One atlas and one draw call per person, including their clothes and signs.
function castMaterial() {
  if (material) return material;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#ee2334';
  c.fillRect(0, 0, 384, 256);
  c.save();
  c.translate(192, 117);
  drawEagle(c);
  c.restore();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  labels.forEach((text, i) => {
    const y = 256 + i * 64;
    c.fillStyle = ['#fff3db', '#d51528', '#102144', '#076ab6'][i];
    c.fillRect(0, y, 448, 64);
    c.fillStyle = i === 0 ? '#171728' : '#fff';
    c.font = i === 0 ? '900 43px sans-serif' : '900 51px sans-serif';
    c.fillText(text, 224, y + 35, 420);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  material = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  material.addEventListener('dispose', () => { material = undefined; });
  return material;
}

function model(skinned = false) {
  const parts: THREE.BufferGeometry[] = [];
  const joints: THREE.Bone[] = [];
  let jointIndex = 0;
  function joint(parent: THREE.Bone | null, ...position: Point) {
    const bone = new THREE.Bone();
    bone.position.set(...position);
    parent?.add(bone);
    jointIndex = joints.push(bone) - 1;
    return bone;
  }
  function add(shape: THREE.BufferGeometry, color: number, at: Point, angle: Point = [0,0,0], print?: number) {
    shape.rotateX(angle[0]).rotateY(angle[1]).rotateZ(angle[2]).translate(...at);
    const tint = new THREE.Color(color);
    const uv = shape.getAttribute('uv');
    const colors = new Float32Array(uv.count * 3);
    const indices = skinned ? new Uint16Array(uv.count * 4) : null;
    const weights = skinned ? new Float32Array(uv.count * 4) : null;
    for (let i = 0; i < uv.count; i++) {
      tint.toArray(colors, i * 3);
      if (print === undefined) uv.setXY(i, .96, .5);
      else {
        const x = uv.getX(i), y = uv.getY(i);
        if (print === -1) uv.setXY(i, (3 + x*378)/512, (259 + y*250)/512);
        else {
          const width = print === 3 ? 100 : print === 2 ? 292 : 440;
          uv.setXY(i, (224 + (x-.5)*width)/512, (195 - 64*print + y*58)/512);
        }
      }
      if (indices && weights) {
        indices[4*i] = jointIndex;
        weights[4*i] = 1;
      }
    }
    if (indices && weights) {
      shape.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      shape.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(shape);
  }
  function box(color: number, at: Point, size: Point, angle?: Point) {
    add(new THREE.BoxGeometry(...size), color, at, angle);
  }
  function round(color: number, at: Point, [w,h,d]: Point, taper = 1, angle?: Point) {
    const geometry = new THREE.CylinderGeometry(.54*taper, .54, h, 8, 1, false, Math.PI/8);
    add(geometry.scale(w,1,d), color, at, angle);
  }
  function label(index: number, at: Point, w: number, h: number, turn = 0) {
    const cloth = index === -1 && w > 1;
    const face = new THREE.PlaneGeometry(w,h,cloth ? 12 : 1).rotateY(turn);
    if (cloth) {
      const pos = face.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i)/w + .5;
        pos.setY(i, pos.getY(i) - .09*u*u);
        pos.setZ(i, .105*Math.sin(7.6*u));
      }
      face.computeVertexNormals();
    }
    add(face, 0xffffff, at, [0,0,0], index);
  }
  function geometry() {
    return mergeGeometries(parts)!;
  }
  function prop() {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry(), castMaterial()));
    return group;
  }
  return { box, round, label, joint, joints, geometry, prop };
}

const jackets = [0xffffff,0xd34c33,0x4882a9,0x145f68,0xd99c34,0xbc2445,0x23354f,0xb898c6];
const skins = [0xfbb37d,0xf6cc9a,0xc28258,0xda9363];
const hairColors = [0x271c22,0x5b3931,0x241d25,0x907460];

export function createPerson(role: Role, seed: number) {
  const turi = role === 'turi', officer = role === 'officer', tv = role === 'reporter';
  const flag = role === 'marcher' && seed % 6 === 0;
  const sign = role === 'marcher' && seed % 6 === 2;
  const coat = turi ? scarlet : officer ? navy : tv ? 0x356da1 : jackets[seed % jackets.length];
  const trousers = officer ? 0x122445 : seed % 3 && !turi ? 0x3b4768 : 0x232333;
  const skin = skins[turi ? 0 : (seed * 3) % skins.length];
  const hair = hairColors[turi ? 0 : Math.floor(seed/3) % hairColors.length];
  const {box, round, label, joint, joints, geometry} = model(true);
  const hips = joint(null,0,.84,0);
  round(trousers, [0,.86,0], [.4,.19,.29]);
  const chest = joint(hips,0,0,0);
  round(coat, [0,1.15,0], [.41,.57,.31], 1.19);
  round(coat, [0,1.43,0], [.49,.09,.37], .67);
  round(ink, [0,.9,0], [.426,.06,.33]);
  round(skin, [0,1.5,0], [.16,.16,.16]);
  if (turi) {
    label(-1,[0,1.2,.191],.35,.28);
    round(0xb80c28, [0,1.45,.075], [.41,.12,.35], .92);
    round(ink, [0,1.49,.03], [.33,.055,.29]);
  } else if (tv || officer) {
    round(ink,[0,1.22,0],[.496,.34,.371]);
    label(tv ? 3 : 2,[0,1.29,.19],.29,.088);
    label(tv ? 3 : 2,[0,1.29,-.19],.29,.088, Math.PI);
    round(0xbfcfda,[0,1.1,0],[.51,.034,.38]);
  }
  const head = joint(chest,0,.65,0);
  round(skin,[0,1.636,0],[.286,.276,.295],1.06);
  round(hair,[0,1.782,.014],[.331,.14,.334],.81);
  box(hair,[0,1.7,.111],[.26,.132,.108]);
  if (turi) {
    box(hair,[0,1.79,-.091],[.249,.1,.151],[-.23,0,0]);
    round(0x462727,[0,1.542,-.015],[.284,.07,.293]);
  }
  box(0x864c40,[0,1.598,-.151],[.063,.009,.012]);
  for (const side of [-1,1]) {
    box(ink,[side*.062,1.669,-.15],[.036,.026,.015]);
    box(skin,[side*.15,1.635,0],[.037,.078,.052]);
  }
  if (officer) {
    round(0x184384,[0,1.8,0],[.367,.126,.369],.84);
    box(navy,[0,1.754,-.171],[.27,.035,.113]);
  } else if (tv) {
    round(hair,[0,1.624,.175],[.167,.321,.162],1.23,[-.3,0,0]);
    round(0xf0aa42,[0,1.745,.144],[.192,.054,.214]);
  } else if (!turi && seed % 4 === 1) {
    round(hair,[0,1.573,.116],[.27,.3,.18],.8);
  }

  const limbs = [-1,1].map(side => {
    const x = .112*side;
    const thigh = joint(hips,x,0,0);
    round(trousers,[x,.662,0],[.175,.413,.186],1.13);
    const calf = joint(thigh,0,-.38,0);
    round(trousers,[x,.282,0],[.141,.382,.15],1.18);
    const shoe = joint(calf,0,-.35,0);
    round(ink,[x,.085,-.049],[.163,.119,.291],.92);
    round(officer ? ink : cream,[x,.022,-.049],[.173,.044,.298]);
    const armX = side*.294;
    const arm = joint(chest,armX,.54,0);
    round(coat,[armX,1.269,0],[.14,.33,.173],1.19);
    if (turi || officer) round(cream,[armX,1.276,0],[.177,.054,.2]);
    const elbow = joint(arm,0,-.275,0);
    round(coat,[armX,1.009,0],[.117,.301,.134],1.19);
    round(ink,[armX,.876,0],[.134,.064,.148]);
    round(skin,[armX,.792,0],[.139,.148,.15]);
    return {side, thigh, calf, shoe, arm, elbow};
  });
  let banner: THREE.Bone | undefined;
  if (flag || sign) {
    banner = joint(chest,flag ? .294 : 0,.8,-.27);
    if (flag) {
      round(0xd8b18f,[.294,1.969,-.27],[.047,2.23,.047]);
      label(-1,[.964,2.614,-.27],1.34,.89);
      label(-1,[.964,2.614,-.27],1.34,.89,Math.PI);
    } else {
      const text = Math.floor(seed / 6) % 2;
      box(0xba8f56,[0,2.14,-.27],[1.42,.444,.05]);
      label(text,[0,2.14,-.244],1.406,.43);
      label(text,[0,2.14,-.296],1.406,.43,Math.PI);
    }
  } else if (tv) {
    joint(chest,.294,.55,-.25);
    box(ink,[.294,1.56,-.235],[.255,.237,.483]);
    round(0x28344a,[.294,1.565,-.52],[.205,.134,.205],1,[Math.PI/2,0,0]);
    round(0x68c8f1,[.294,1.565,-.59],[.145,.022,.145],1,[Math.PI/2,0,0]);
    box(scarlet,[.294,1.695,-.36],[.084,.038,.071]);
  }

  const body = new THREE.SkinnedMesh(geometry(), castMaterial());
  body.add(hips);
  body.bind(new THREE.Skeleton(joints));
  // Keep the animated limbs and raised placards within the culling volume.
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1.34,0),flag ? 2.47 : 1.62);
  const group = new THREE.Group();
  group.add(body);
  if (!turi) group.scale.setScalar(.926 + ((seed * 13) % 11)*.012);
  const offset = seed*2.4;
  function animate(timeSeconds: number, stride: number, rally: number) {
    const phase = timeSeconds*(turi ? 11 : 8.5) + offset;
    const step = Math.sin(phase)*stride;
    const cheer = Math.sin(timeSeconds*5 + offset);
    hips.position.y = .84 + Math.abs(step)*.054 + rally*(.052 + .05*cheer);
    chest.rotation.set(-.153*stride,.128*step,.023*step + .031*cheer*rally);
    head.rotation.set(.09*stride,.102*Math.sin(timeSeconds*1.75 + offset),0);
    for (const {side, thigh, calf, shoe, arm, elbow} of limbs) {
      const swing = side*step;
      thigh.rotation.x = .71*swing + .16*stride;
      calf.rotation.x = -stride*(.26 + .87*Math.max(0,side*Math.cos(phase)));
      shoe.rotation.x = -(thigh.rotation.x + calf.rotation.x)*.65;
      if (sign) {
        arm.rotation.x = 2.58;
        elbow.rotation.x = .25;
      } else if (flag && side > 0) {
        arm.rotation.x = .09;
        elbow.rotation.x = 2.22;
      } else if (tv) {
        arm.rotation.x = 1.29;
        elbow.rotation.x = 1.48;
        arm.rotation.y = side < 0 ? -.95 : 0;
      } else {
        const lift = officer ? 0 : rally;
        arm.rotation.x = THREE.MathUtils.lerp(-.63*swing - .14,2.51 + .31*cheer,lift);
        arm.rotation.z = side*(.09 + .15*lift);
        elbow.rotation.x = .39 + .7*stride*(1-lift);
      }
    }
    if (banner) {
      banner.rotation.z = .063*cheer;
      banner.rotation.y = .28*Math.sin(timeSeconds*3 + offset);
    }
  }
  animate(0,0,0);
  return {group,animate};
}

export function createVan() {
  const {box, round, label, prop} = model();
  const blue = 0x185dab, glass = 0x243f5a, silver = 0xaabdd1;
  box(ink,[0,.64,0],[2.3,.32,5.3]);
  box(navy,[0,1.02,0],[2.47,.59,5.58]);
  box(blue,[0,1.56,0],[2.5,.85,5.53]);
  box(blue,[0,2.29,.24],[2.46,.82,4.95]);
  box(cream,[0,2.713,.21],[2.51,.12,5.12]);
  box(glass,[0,2.256,-2.248],[2.25,.702,.05]);
  box(silver,[0,.669,-2.829],[2.545,.231,.261]);
  box(ink,[0,1.227,-2.799],[1.38,.537,.11]);
  for (let i = 0; i < 4; i++) box(silver,[0,1.04+i*.118,-2.862],[1.28,.044,.029]);
  box(ink,[0,.588,2.805],[2.48,.27,.24]);
  box(cream,[0,1.519,2.777],[2.49,.235,.04]);
  label(2,[0,1.863,2.805],1.329,.334);
  label(2,[0,1.742,-2.784],1.25,.328,Math.PI);
  for (const side of [-1,1]) {
    for (const z of [-1.79,1.79]) {
      round(ink,[side*1.129,.526,z],[1.064,.41,1.064],1,[0,0,Math.PI/2]);
      round(silver,[side*1.346,.526,z],[.594,.061,.594],1,[0,0,Math.PI/2]);
      round(navy,[side*1.384,.526,z],[.269,.049,.269],1,[0,0,Math.PI/2]);
    }
    box(cream,[side*1.252,1.546,0],[.048,.27,5.49]);
    box(glass,[side*1.239,2.248,-1.495],[.055,.628,1.291]);
    box(ink,[side*1.326,2.159,-2.11],[.264,.352,.159]);
    box(glass,[side*.57,2.33,2.724],[.973,.468,.039]);
    box(0xffedb3,[side*.995,1.246,-2.808],[.421,.218,.094]);
    box(scarlet,[side*1.039,1.202,2.81],[.312,.361,.084]);
    box(side < 0 ? 0x38b9ff : 0xff313d,[side*.427,2.865,-1.523],[.81,.207,.282]);
    label(2,[side*1.283,1.547,.57],1.53,.334,side*Math.PI/2);
  }
  return prop();
}

export function createDrone() {
  const {box, round, prop} = model();
  box(ink,[0,0,0],[.556,.277,.457]);
  box(cream,[0,.139,0],[.541,.089,.439]);
  box(0x117eba,[0,0,.231],[.394,.179,.032]);
  for (const x of [-1,1]) {
    box(ink,[0,0,0],[1.624,.079,.081],[0,x*.726,0]);
    for (const z of [-1,1]) {
      round(ink,[x*.598,.062,z*.527],[.197,.167,.197]);
      box(0xc4d8ec,[x*.598,.172,z*.527],[.764,.027,.06],[0,x*z*.77,0]);
      round(z < 0 ? 0x48d4ff : scarlet,[x*.598,-.029,z*.527],[.162,.049,.162]);
    }
  }
  round(ink,[0,-.244,0],[.284,.279,.284]);
  round(0x65c9e7,[0,-.267,-.133],[.163,.045,.163],1,[Math.PI/2,0,0]);
  return prop();
}
