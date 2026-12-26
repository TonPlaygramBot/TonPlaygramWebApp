import * as THREE from 'three';
import { footTransfer, weightTransfer } from '../shared/racketReach';
import { bindRacketGrip, type RacketGripFit } from '../shared/racketGrip';
import { clamp, side, GRAVITY, BALL_RADIUS, type MatchState, type Seat } from './engine';
import { STRING_CENTRE } from '../shared/racketEquipment';

type BootProfile = { ankleToSole: number; flatOrientation: THREE.Quaternion };
type Rig = {
  model: THREE.Group;
  bones: Map<string, THREE.Bone>;
  rest: Map<THREE.Bone, THREE.Quaternion>;
  floorY: number;
  authored: boolean;
  detail?: boolean;
  verifiedSemantic?: boolean;
  soles?: Record<'l'|'r', Array<{mesh:THREE.SkinnedMesh,index:number}>>;
  grip?: ReturnType<typeof bindRacketGrip>;
  servePalmAdvance?: number;
  servePalm?: { center: THREE.Vector3; normal: THREE.Vector3 };
  boots?: Record<'l'|'r', BootProfile>;
  contact?: { at:number; wing:number; height:number; spin:number; serve:boolean; across:number; ahead:number };
};
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// The authored boot has a deeper sole than the generic athlete's shoe.
// Measure its actual bind geometry once, including skin and toe weights.
// Capture the flat authored foot orientation in the model's court space.
function authoredBootProfiles(model: THREE.Group, bones: Map<string, THREE.Bone>) {
  const l = bones.get('foot_l'), r = bones.get('foot_r');
  if (!l || !r) return undefined;
  const positions = {l:l.getWorldPosition(vec()),r:r.getWorldPosition(vec())};
  const lowest = {l:Infinity,r:Infinity};
  const point = vec();
  model.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const vertices = mesh.geometry.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
      if (point.y>Math.max(positions.l.y,positions.r.y)+.04) continue;
      const side = Math.abs(point.x-positions.l.x)<Math.abs(point.x-positions.r.x)?'l':'r';
      lowest[side]=Math.min(lowest[side],point.y);
    }
  });
  const profile = (side:'l'|'r',bone:THREE.Bone) => ({
    ankleToSole:positions[side].y-lowest[side],
    flatOrientation:bone.getWorldQuaternion(new THREE.Quaternion())
  });
  const result = { l:profile('l',l),r:profile('r',r) };
  return Object.values(result).every(p=>p.ankleToSole>.035&&p.ankleToSole<.25) ? result : undefined;
}

/** Bind Mixamo names to the existing court IK without renaming the source rig. */
export function bindTuriAthlete(model: THREE.Group, fit?: RacketGripFit & { servePalmAdvance?: number }, mapped?:{bone(semantic:string):THREE.Bone|undefined}): Rig {
  const bounds = new THREE.Box3().setFromObject(model);
  const scale = 1.75 / (bounds.max.y - bounds.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y = -bounds.min.y * scale;
  model.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<THREE.Bone, THREE.Quaternion>();
  const source = new Map<string, THREE.Bone>();
  model.traverse((o) => {
    const bone = o as THREE.Bone;
    if (bone.isBone) {
      source.set(bone.name.toLowerCase().replace(/[^a-z0-9]/g, ''), bone);
      rest.set(bone, bone.quaternion.clone());
    }
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });
  const aliases: Record<string, string> = { spine_02: 'Spine2', Head: 'Head' };
  for (const [suffix, side] of [
    ['l', 'Left'],
    ['r', 'Right']
  ]) {
    for (const [key, name] of Object.entries({
      thigh: 'UpLeg',
      calf: 'Leg',
      foot: 'Foot',
      ball: 'ToeBase',
      upperarm: 'Arm',
      lowerarm: 'ForeArm',
      hand: 'Hand'
    }))
      aliases[`${key}_${suffix}`] = `${side}${name}`;
    for (const finger of ['index', 'middle', 'ring', 'pinky', 'thumb'])
      for (let joint = 1; joint <= 3; joint++)
        aliases[`${finger}_0${joint}_${suffix}`] =
          `${side}Hand${finger[0].toUpperCase()}${finger.slice(1)}${joint}`;
  }
  // Only an exact verified decoded scene may supply semantic aliases. If
  // any binding is missing or belongs to a different scene, use the entire
  // established legacy alias path, not a mixed partial rig.
  const verifiedEntries=new Map(mapped?Object.entries(aliases).map(([alias,semantic])=>[alias,mapped.bone(semantic)] as const):[]);
  const verifiedSemantic=verifiedEntries.size===Object.keys(aliases).length&&[...verifiedEntries.values()].every(bone=>!!bone&&rest.has(bone));
  for (const [alias,name] of Object.entries(aliases)) {
    const bone=verifiedSemantic?verifiedEntries.get(alias):source.get(`mixamorig${name.toLowerCase()}`);
    if(bone)bones.set(alias,bone);
  }
  for (const required of [
    'upperarm_r',
    'lowerarm_r',
    'hand_r',
    'thigh_l',
    'foot_l'
  ])
    if (!bones.has(required))
      throw Error(`Turi athlete joint missing: ${required}`);
  const soles: Rig['soles']=fit?{l:[],r:[]}:undefined;
  if(soles){
    const left=bones.get('foot_l')!.getWorldPosition(vec()),right=bones.get('foot_r')!.getWorldPosition(vec());
    const p=vec();
    model.traverse(o=>{
      const mesh=o as THREE.SkinnedMesh;
      if(!mesh.isSkinnedMesh)return;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
        if(p.y<.19)soles[Math.abs(p.x-left.x)<Math.abs(p.x-right.x)?'l':'r'].push({mesh,index:i});
      }
    });
  }
  return {
    model, bones, rest, floorY: model.position.y, authored: true, detail: !!fit, verifiedSemantic, soles,
    boots: authoredBootProfiles(model,bones),
    servePalmAdvance: fit?.servePalmAdvance,
    grip: bindRacketGrip(bones.get('hand_r'), .022, fit)
  };
}

export function dressAthlete(
  model: THREE.Group,
  seat: Seat,
  authored = false
): Rig {
  // Never replace Turi's atlas, face, outfit or mesh with the procedural sports kit.
  if (authored) return bindTuriAthlete(model);
  const bounds = new THREE.Box3().setFromObject(model);
  const scale = (seat === 0 ? 1.87 : 1.8) / (bounds.max.y - bounds.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y = -bounds.min.y * scale;
  model.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<THREE.Bone, THREE.Quaternion>();
  let body: THREE.SkinnedMesh | undefined;
  model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && /superhero/i.test(o.name)) body = o;
  });
  if (!body) throw Error('Athlete body is missing');
  for (const bone of body.skeleton.bones) {
    bones.set(bone.name, bone);
    rest.set(bone, bone.quaternion.clone());
  }
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats)
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.roughness = 0.82;
        mat.metalness = 0;
        mat.envMapIntensity = 0.45;
      }
    // The hairstyle ships on a second skeleton. Bake its rest pose and attach
    // it to the athlete's head, so it follows the same tennis animation.
    if (/^Hair_/.test(mesh.name) && mesh instanceof THREE.SkinnedMesh) {
      mesh.skeleton.update();
      const geometry = mesh.geometry.clone(),
        positions = geometry.attributes.position;
      const vertices = new Float32Array(positions.count * 3);
      for (let i = 0; i < positions.count; i++) {
        const p = vec().fromBufferAttribute(positions, i);
        mesh
          .applyBoneTransform(i, p)
          .applyMatrix4(mesh.matrixWorld)
          .toArray(vertices, i * 3);
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      geometry.deleteAttribute('skinIndex');
      geometry.deleteAttribute('skinWeight');
      geometry.computeVertexNormals();
      const hair = new THREE.Mesh(geometry, mesh.material);
      hair.name = 'Tennis hair';
      hair.castShadow = true;
      // Vertices above are in world space; attach preserves their placement.
      const staging = new THREE.Group();
      staging.add(hair);
      staging.updateMatrixWorld(true);
      bones.get('Head')?.attach(hair);
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
  body.skeleton.update();
  const geometry = body.geometry;
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const skin = new THREE.Color(seat === 0 ? '#c89470' : '#a97150');
  const shirt = new THREE.Color(seat === 0 ? '#e1eee6' : '#497cb6');
  const shorts = new THREE.Color(seat === 0 ? '#183f51' : '#273b47');
  const piping = new THREE.Color(seat === 0 ? '#437d81' : '#d7e3f2');
  const shoes = new THREE.Color('#eff0e5');
  const garment = new Uint8Array(positions.count);
  for (let i = 0; i < positions.count; i++) {
    const p = vec().fromBufferAttribute(positions, i);
    body.applyBoneTransform(i, p).applyMatrix4(body.matrixWorld);
    const y = p.y * (1.87 / (seat === 0 ? 1.87 : 1.8)),
      x = Math.abs(p.x);
    const top = y >= 1.04 && y < 1.66 && x < 0.49 && !(y > 1.6 && x < 0.105);
    const bottom = y > 0.68 && y < 1.045 && x < 0.37;
    garment[i] = top ? 1 : bottom ? 2 : y < 0.15 ? 3 : 0;
    const color =
      y < 0.15
        ? shoes
        : y < 0.28
          ? piping
          : bottom
            ? shorts
            : top
              ? y > 1.615 || y < 1.075 || (x > 0.24 && x < 0.28)
                ? piping
                : shirt
              : skin;
    // Slight weave variation keeps the kit matte rather than glossy plastic.
    const shade =
      top || bottom ? 0.975 + 0.025 * Math.sin(p.y * 170 + p.x * 83) : 1;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Skin stays smooth while the shirt and shorts read as opaque fabric.
  const old = Array.isArray(body.material) ? body.material : [body.material];
  body.material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0
  });
  // Build a separate, relaxed fabric shell on the same skeleton. Smooth the
  // anatomical muscle/toe detail out of the kit; do not just paint bare skin.
  const index = geometry.index!;
  const skinFaces: number[] = [],
    clothFaces: number[] = [];
  const neighbors = Array.from(
    { length: positions.count },
    () => new Set<number>()
  );
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const dressed = ids.filter((id) => garment[id] > 0).length >= 2;
    (dressed ? clothFaces : skinFaces).push(...ids);
    if (dressed)
      for (const id of ids)
        for (const other of ids) if (id !== other) neighbors[id].add(other);
  }
  const clothGeometry = geometry.clone();
  let clothPositions = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++)
    vec()
      .fromBufferAttribute(positions, i)
      .toArray(clothPositions, i * 3);
  for (let pass = 0; pass < 4; pass++) {
    const next = clothPositions.slice();
    for (let i = 0; i < positions.count; i++) {
      const adjacent = [...neighbors[i]];
      if (
        !garment[i] ||
        adjacent.length < 3 ||
        adjacent.some((id) => garment[id] !== garment[i])
      )
        continue;
      for (let axis = 0; axis < 3; axis++)
        next[i * 3 + axis] =
          clothPositions[i * 3 + axis] * 0.55 +
          (adjacent.reduce(
            (sum, id) => sum + clothPositions[id * 3 + axis],
            0
          ) /
            adjacent.length) *
            0.45;
    }
    clothPositions = next;
  }
  const normal = geometry.attributes.normal,
    worldScale = body.getWorldScale(vec());
  for (let i = 0; i < positions.count; i++) {
    const ease = garment[i] === 2 ? 0.025 : 0.016;
    clothPositions[i * 3] += (normal.getX(i) * ease) / worldScale.x;
    clothPositions[i * 3 + 1] += (normal.getY(i) * ease) / worldScale.y;
    clothPositions[i * 3 + 2] += (normal.getZ(i) * ease) / worldScale.z;
  }
  clothGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(clothPositions, 3)
  );
  clothGeometry.setIndex(clothFaces);
  clothGeometry.computeVertexNormals();
  geometry.setIndex(skinFaces);
  const kit = body.clone(false);
  kit.name = 'Tennis shirt, shorts and shoes';
  kit.geometry = clothGeometry;
  kit.material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98
  });
  body.parent!.add(kit);
  old.forEach((material) => {
    if (material instanceof THREE.MeshStandardMaterial) material.map?.dispose();
    material.dispose();
  });
  return { model, bones, rest, floorY: model.position.y, authored: false };
}

function aimBone(
  rig: Rig,
  name: string,
  childName: string,
  target: THREE.Vector3
) {
  const bone = rig.bones.get(name),
    child = rig.bones.get(childName);
  if (!bone || !child || !bone.parent) return;
  // The reads refresh their ancestor paths; walking the entire finger/foot
  // subtree here repeats work before its IK and grip are even finalized.
  const origin = bone.getWorldPosition(vec());
  const from = child.getWorldPosition(vec()).sub(origin).normalize();
  const to = target.clone().sub(origin).normalize();
  if (!to.lengthSq()) return;
  const delta = new THREE.Quaternion().setFromUnitVectors(from, to);
  const world = bone.getWorldQuaternion(new THREE.Quaternion());
  const parent = bone.parent
    .getWorldQuaternion(new THREE.Quaternion())
    .invert();
  bone.quaternion.copy(parent.multiply(delta.multiply(world)));
  // The next joint read refreshes this transform, and poseAthlete flushes
  // the complete hierarchy after all limb and grip adjustments.
}

/** Two-bone IK keeps elbows and knees articulated and the racket at the hand. */
function limb(
  rig: Rig,
  names: [string, string, string],
  target: THREE.Vector3,
  pole: THREE.Vector3
) {
  const [upper, lower, end] = names.map((name) => rig.bones.get(name));
  if (!upper || !lower || !end) return;
  const origin = upper.getWorldPosition(vec());
  const elbow = lower.getWorldPosition(vec());
  const l1 = origin.distanceTo(elbow),
    l2 = elbow.distanceTo(end.getWorldPosition(vec()));
  const dir = target.clone().sub(origin);
  const distance = clamp(
    dir.length(),
    Math.abs(l1 - l2) + 0.005,
    l1 + l2 - 0.005
  );
  dir.normalize();
  const cosine = clamp(
    (l1 * l1 + distance * distance - l2 * l2) / (2 * l1 * distance),
    -1,
    1
  );
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  elbow
    .copy(origin)
    .addScaledVector(dir, cosine * l1)
    .addScaledVector(pole, Math.sqrt(1 - cosine * cosine) * l1);
  aimBone(rig, names[0], names[1], elbow);
  aimBone(rig, names[1], names[2], target);
}

// Rotate the actual forearm around its longitudinal axis for the underhand
// toss, instead of twisting the wrist 180 degrees. The wrist position and
// elbow IK are retained. Palm normal is left-hand anatomical forward × across.
function servePalmPose(rig: Rig, weight: number) {
  const elbow = rig.bones.get('lowerarm_l');
  const wrist = rig.bones.get('hand_l');
  const index = rig.bones.get('index_01_l');
  const pinky = rig.bones.get('pinky_01_l');
  const middle = rig.bones.get('middle_01_l');
  if (!elbow?.parent || !wrist || !index || !middle || !pinky) return;
  const origin = wrist.getWorldPosition(vec());
  const axis = origin.clone().sub(elbow.getWorldPosition(vec())).normalize();
  const palmCenter = () => middle.getWorldPosition(vec()).lerp(origin,.40);
  const palmNormal = () => vec().crossVectors(
    middle.getWorldPosition(vec()).sub(origin),
    index.getWorldPosition(vec()).sub(pinky.getWorldPosition(vec()))
  ).normalize();
  const normal = palmNormal();
  const from = normal.clone().addScaledVector(axis,-normal.dot(axis)).normalize();
  const up = vec(0,1,0);
  const to = up.clone().addScaledVector(axis,-up.dot(axis)).normalize();
  if (from.lengthSq() < .5 || to.lengthSq() < .5) return;
  const angle = Math.atan2(axis.dot(vec().crossVectors(from,to)),from.dot(to));
  const roll = new THREE.Quaternion().setFromAxisAngle(axis,angle*weight);
  const worldQ = elbow.getWorldQuaternion(new THREE.Quaternion());
  elbow.quaternion.copy(elbow.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(roll.multiply(worldQ)));
  elbow.updateWorldMatrix(false,true);
  const center = palmCenter();
  // A long cuff needs the held ball farther along the palm toward the fingers.
  if (rig.servePalmAdvance) {
    center.addScaledVector(center.clone().sub(origin).normalize(), rig.servePalmAdvance);
  }
  rig.servePalm = {center, normal:palmNormal()};
}

/** Racket preparation and ball follow the same release from the left hand. */
export function holdOffset(state: MatchState) {
  if(state.phase==='serve')return .43;
  if(state.phase!=='toss')return 0;
  return .43 * (1-clamp((state.time-state.phaseAt)/.18,0,1));
}

// Local X points to the player's left and local Z toward the net. A distance
// clock keeps footfalls tied to travel in a live point and in slow replays.
export function courtStep(
  stride:number, foot:1|-1, across:number, ahead:number,
  split=0, stance=0, extension=0
) {
  const pace=Math.min(1,Math.hypot(across,ahead)/5);
  const travel=Math.max(.01,Math.hypot(across,ahead));
  const weight=Math.sin(stride)*pace*foot;
  const lift=Math.max(0,Math.cos(stride)*foot)*pace;
  const lateral=across/travel;
  const straight=ahead/travel;
  return {
    x:foot*(.19 + pace*.052 + split*.062 + stance*.035)
      + lateral*weight*.134,
    z:straight*weight*.27 + foot*(stance*.125-extension*.112),
    y:.105 + lift*.14 + split*.047,
    toe:foot*.044 + lateral*pace*.067
  };
}

export function poseAthlete(
  rig: Rig,
  root: THREE.Group,
  racket: THREE.Group,
  state: MatchState,
  seat: Seat,
  stride: number,
  across: number,
  ahead = 0
) {
  for (const [bone, q] of rig.rest) bone.quaternion.copy(q);
  rig.model.position.x = rig.model.position.z = 0;
  const player = state.players[seat];
  const elapsed = state.time - player.swingAt;
  const hitting = elapsed >= 0 && elapsed < 0.55;
  const progress = hitting ? elapsed / 0.55 : 0;
  const toss = state.phase === 'toss' && state.score.server === seat;
  const sign = side(seat);
  const b = state.ball;
  // Capture the side and height at contact once. For a late render, undo
  // the short free flight so movement after the strike cannot swap arms.
  if(hitting && rig.contact?.at!==player.swingAt) {
    const age=b.last===seat && !b.bounces ? elapsed : 0;
    rig.contact={
      at:player.swingAt,
      wing:(b.x-b.vx*age-player.x)*sign < -.15 ? 1 : -1,
      across:clamp((player.x-b.x+b.vx*age)*sign,-2.2,2.2),
      ahead:clamp((player.z-b.z+b.vz*age)*sign,.19,2.2),
      height:clamp(b.y-b.vy*age-GRAVITY*age*age/2,.23,2.7),
      spin:b.spin,
      serve:b.serve && b.last===seat
    };
  }
  if(!hitting)rig.contact=undefined;
  const contact=rig.contact;
  const incoming=state.phase==='rally' && b.last!==seat;
  const ready=incoming && player.queued>state.time;
  const wing=contact?.wing??((b.x-player.x)*sign<-.15?1:-1);
  const distance=Math.hypot(b.x-player.x,b.z-player.z);
  const load=ready?1-THREE.MathUtils.smoothstep(distance,3.5,12):0;
  const reach=ready?1-THREE.MathUtils.smoothstep(distance,2,4.2):0;
  const loading=load*(1-reach);
  const serving=(state.phase==='serve'||toss) && state.score.server===seat;
  const wait=!serving && (state.phase==='serve'||state.phase==='toss');
  const arrival=state.time-state.phaseAt;
  const split=incoming && arrival<.28 ? Math.sin(Math.max(0,arrival)*Math.PI/.28) : 0;
  const tossTime=toss?Math.min(1,(state.time-state.phaseAt)/.6):0;
  const lift=Math.sin(tossTime*Math.PI*.92);
  const follow=Math.sin(progress*Math.PI);
  const drive=Math.min(1,progress*1.63);
  const reset=THREE.MathUtils.smoothstep(progress,.55,1);
  const moving = clamp(Math.hypot(across,ahead)/5,0,1);
  const step = Math.sin(stride) * moving;
  const breathe = Math.sin(state.time * 2.6) * 0.008;
  const low = contact ? clamp(1-contact.height,0,.5)*(1-reset) : 0;
  const extension = contact ? (1-reset)*clamp(contact.ahead-.65,0,1) : 0;
  const stance = serving ? 1 : contact?.serve ? 1-reset : 0;
  const spring = toss ? THREE.MathUtils.smoothstep(tossTime,.76,1)
    : contact?.serve ? 1-THREE.MathUtils.smoothstep(progress,0,.45) : 0;
  // Match the shorter authored rig to the fixed 2.7 m service contact.
  const jump = spring * (rig.authored ? .39 : .15);
  const settle = (wait ? .52 : 0) + loading*.48 + lift*.85;
  rig.model.position.y = rig.floorY - .076 + Math.abs(step)*.023 + breathe -
    low*.15 - settle*.08 + split*.038 + jump - extension*.048;
  const twist=wing*(loading*.46-follow*.61)-stance*.28;
  const torso = rig.bones.get('spine_02');
  if (torso) {
    torso.quaternion.multiply(
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-.08+lift*.16-low*.15-settle*.08-extension*.18,
          twist,wing*(loading*.105-follow*.13)-clamp(across/6,-1,1)*.14)
      )
    );
  }
  // Keep the head tracking play while the shoulders turn for a stroke.
  const look = clamp((player.x-b.x)*sign / Math.max(3,distance),-.57,.57);
  rig.bones.get('Head')?.quaternion.multiply(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-lift*.34,look*.62-twist*.67,0))
  );
  root.updateWorldMatrix(true, true);
  const world = (x: number, y: number, z: number) =>
    root.localToWorld(vec(x, y, z));
  const pole = (x: number, y: number, z: number) =>
    vec(x, y, z).transformDirection(root.matrixWorld);
  const wrist = vec(-.17,1.04+breathe-step*.05,.43);
  const direction = vec(.12,.78,.39);
  if (serving) {
    wrist.set(-.27,.98+breathe,.34);
    direction.set(-.57,.54,.46);
  }
  if(toss){
    const wind=THREE.MathUtils.smoothstep(tossTime,0,.68);
    const rise=THREE.MathUtils.smoothstep(tossTime,.67,1);
    wrist.lerp(vec(-.49,1.58,-.25),wind).lerp(vec(-.16,2.16,.32),rise);
    direction.lerp(vec(-.28,.64,-.67),wind).lerp(vec(.12,.97,.23),rise);
  } else if(contact?.serve) {
    wrist.lerp(vec(-.16+drive*.39,2.16-drive*1.07,.32+follow*.32),1-reset);
    direction.lerp(vec(.12+drive*.66,.97-drive*1.23,.23+follow*.54),1-reset);
  } else if(contact) {
    const slice=contact.spin<0;
    const height=clamp(contact.height,.86,1.67);
    const finish=slice?.91:contact.spin>0?1.64:1.37;
    const sideReach=clamp(Math.abs(contact.across)*.66,.26,.66);
    const front=clamp(contact.ahead*.53,.33,.73);
    wrist.lerp(vec(wing*(sideReach-drive*(sideReach+.29)),
      height+(finish-height)*drive,front+follow*.15),1-reset);
    direction.lerp(vec(wing*(.89-drive*1.53),
      (contact.height-height)*1.5+(slice?-.36:.76)*drive,
      clamp(contact.ahead-front,.15,.87)+follow*.12),1-reset);
  } else if(ready) {
    const slice=player.queuedInput?.shot==='slice';
    wrist.lerp(vec(.48*wing,slice?1.38:.98,.07),loading)
      .lerp(vec(.43*wing,clamp(b.y,.86,1.67),.53),reach);
    direction.lerp(vec(.92*wing,slice?.65:.34,-.42),loading)
      .lerp(vec(.89*wing,clamp(b.y-1.18,-.64,.64),.43),reach);
  }
  // Start the outside step while tracking an incoming ball. Keep the frozen
  // hit point through impact, then unwind towards the recovery step.
  const shift = vec();
  const serveRise = toss ? THREE.MathUtils.smoothstep(tossTime,.75,1) : 0;
  const alignment = contact ? 1 - THREE.MathUtils.smoothstep(elapsed, 0, .14) : serveRise;
  const transfer = contact ? 1 - THREE.MathUtils.smoothstep(elapsed,.055,.43) : Math.max(serveRise, reach);
  const shoulder = rig.bones.get('upperarm_r');
  const elbow = rig.bones.get('lowerarm_r');
  const hand = rig.bones.get('hand_r');
  let strike: THREE.Vector3 | undefined;
  if (transfer && shoulder && elbow && hand) {
    const arm = root.worldToLocal(shoulder.getWorldPosition(vec()));
    const forearm = root.worldToLocal(elbow.getWorldPosition(vec()));
    const length = arm.distanceTo(forearm) + forearm.distanceTo(root.worldToLocal(hand.getWorldPosition(vec())));
    const target = contact ? vec(contact.across, contact.height, contact.ahead)
      : toss ? vec(0,2.7,.5) : vec((player.x-b.x)*sign, clamp(b.y,.23,2.7), (player.z-b.z)*sign);
    if (!contact && distance > 2) { target.x *= 2/distance; target.z *= 2/distance; }
    const axis = toss || contact?.serve ? vec(.23,.97,.1) : vec(
      wing * Math.max(.32, Math.abs(target.x - arm.x)),
      target.y - arm.y,
      clamp((target.z - .41)*.72,.04,.76)
    );
    axis.normalize();
    // Offset along the actual face normal, not the court axis. The ball
    // touches the tilted strings without burying itself in the sweet spot.
    const face = vec(0,0,1).projectOnPlane(axis).normalize();
    const centre = target.addScaledVector(face, -BALL_RADIUS);
    const handle = centre.clone().addScaledVector(axis,-STRING_CENTRE);
    const aim = handle.clone();
    if (rig.grip) aim.sub(rig.grip.offset(axis,face));
    shift.copy(weightTransfer(arm, aim, length, 1.2, transfer));
    rig.model.position.add(shift);
    root.updateWorldMatrix(true,true);
    if (alignment) strike = centre;
    const aimWeight = contact || toss ? alignment : reach*.86;
    wrist.add(shift).lerp(handle, aimWeight);
    direction.lerp(axis, aimWeight);
  } else if (contact && alignment) {
    strike = vec(contact.across, contact.height, contact.ahead - BALL_RADIUS);
  }
  for (const [suffix, sign] of [
    ['l', 1],
    ['r', -1]
  ] as const) {
    const foot=courtStep(stride,sign,across,ahead,split,stance,extension);
    const offset = footTransfer(shift,sign);
    foot.x += offset.x;
    foot.z += offset.z;
    const boot=rig.boots?.[suffix];
    const raised=foot.y-.105;
    let supportReach=1;
    if (boot) {
      const hip=rig.bones.get(`thigh_${suffix}`), knee=rig.bones.get(`calf_${suffix}`), ankle=rig.bones.get(`foot_${suffix}`);
      if (hip && knee && ankle) {
        const origin=hip.getWorldPosition(vec()),mid=knee.getWorldPosition(vec());
        const reach=origin.distanceTo(mid)+mid.distanceTo(ankle.getWorldPosition(vec()))-.005;
        // A high reach or service leap may already lift the whole rig.
        // Preserve its original airborne pose if the support target is
        // outside the real leg span, rather than flattening a floating boot.
        const missing=origin.distanceTo(world(foot.x,.015+boot.ankleToSole+raised+jump,foot.z))-reach;
        supportReach=1-THREE.MathUtils.smoothstep(missing,-.025,.005);
      }
    }
    // Keep the established swing and service jump heights. Only replace
    // the generic shoe-depth assumption for the original Turi model.
    const ankle=boot ? THREE.MathUtils.lerp(foot.y+jump,.015+boot.ankleToSole+raised+jump,supportReach) : foot.y+jump;
    limb(
      rig,
      [`thigh_${suffix}`, `calf_${suffix}`, `foot_${suffix}`],
      world(foot.x,ankle,foot.z),
      pole(foot.toe*2.2,0,1)
    );
    aimBone(
      rig,
      `foot_${suffix}`,
      `ball_${suffix}`,
      world(foot.x+foot.toe,ankle-.04,foot.z+.19)
    );
    if (boot) {
      const ankleBone=rig.bones.get(`foot_${suffix}`);
      if (ankleBone?.parent) {
        // Level the supporting sole using the original boot orientation.
        // Fade into the old toe rocker for swing, split-step and takeoff.
        const plant=supportReach*(1-THREE.MathUtils.smoothstep(raised+jump,.015,.065));
        if (plant>0) {
          const yaw=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),Math.atan2(foot.toe,.19));
          const flat=root.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw).multiply(boot.flatOrientation);
          const parent=ankleBone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
          ankleBone.quaternion.slerp(parent.multiply(flat),plant);
          ankleBone.updateWorldMatrix(false,true);
        }
      }
    }
    if(rig.soles){
      const ankleBone=rig.bones.get(`foot_${suffix}`)!;
      const target=ankleBone.getWorldPosition(vec());
      const ankleQ=ankleBone.getWorldQuaternion(new THREE.Quaternion());
      const measure=()=>{root.updateMatrixWorld(true);let min=Infinity;const p=vec();
        for(const {mesh,index} of rig.soles![suffix]){
          mesh.getVertexPosition(index,p).applyMatrix4(mesh.matrixWorld);min=Math.min(min,p.y);
        }return min;};
      for(let correction=0;correction<2;correction++){
        const low=measure();
        if(low>=.012||!Number.isFinite(low))break;
        target.y+=Math.min(.05,.012-low);
        limb(rig,[`thigh_${suffix}`,`calf_${suffix}`,`foot_${suffix}`],target,pole(foot.toe*2.2,0,1));
        ankleBone.quaternion.copy(ankleBone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(ankleQ.clone()));
      }
    }
  }
  const palm = rig.grip?.offset(direction.clone().normalize(),vec(0,0,1));
  const wristTarget = palm ? wrist.clone().sub(palm) : wrist;
  limb(
    rig,
    ['upperarm_r', 'lowerarm_r', 'hand_r'],
    world(wristTarget.x, wristTarget.y, wristTarget.z),
    pole(-1, -0.5, 0)
  );
  // On the backhand the left hand guides the handle into the strike,
  // releases through the follow-through, then balances the recovery step.
  // A queued ball across the court should not snap the wrist to the grip.
  const supportWeight =
    wing <= 0 || contact?.serve
      ? 0
      : contact
        ? 1 - THREE.MathUtils.smoothstep(elapsed, .055, .32)
        : Math.max(loading, reach);
  const offHand = vec(
    .21+follow*.24+loading*.16+shift.x,
    1.12+step*.06-follow*.17+shift.y,
    .34+loading*.17+shift.z
  );
  if (serving) {
    const release = toss ? state.time-state.phaseAt : 0;
    // After the ball leaves the palm, let the lifting hand lag below
    // the toss rather than overtaking it through the ball.
    const lag = toss && rig.authored ? .27*THREE.MathUtils.smoothstep(release,.04,.12)*
      (1-THREE.MathUtils.smoothstep(release,.22,.34)) : 0;
    offHand.set(.12+holdOffset(state)*.7,1.18+Math.min(.8,lift*1.21)-lag,.31);
  }
  else if (rig.detail) offHand.add(vec(.16,0,-.10));
  else if (supportWeight > 0) offHand.lerp(
    wrist.clone().addScaledVector(direction, .105),
    supportWeight
  );
  limb(
    rig,
    ['upperarm_l', 'lowerarm_l', 'hand_l'],
    world(offHand.x, offHand.y, offHand.z),
    pole(1, -0.4, 0)
  );
  // Wrap the fingers around the grip instead of leaving a flat open hand.
  rig.servePalm = undefined;
  if (serving && rig.authored) {
    const rollWeight = toss ? 1-THREE.MathUtils.smoothstep(state.time-state.phaseAt,.12,.30) : 1;
    if (rollWeight>0) servePalmPose(rig,rollWeight);
    // servePalmPose mutates this optional field; TypeScript cannot infer the
    // assignment across that call after the explicit reset above.
    const servePalm=rig.servePalm as Rig['servePalm'];
    if(rig.detail&&servePalm)servePalm.center.addScaledVector(servePalm.normal,-.016);
  }
  if (rig.grip) rig.grip.close(root);
  else
    for (const finger of ['index', 'middle', 'ring', 'pinky'])
      for (const joint of ['01', '02', '03']) {
        rig.bones
          .get(`${finger}_${joint}_r`)
          ?.quaternion.multiply(
            new THREE.Quaternion().setFromAxisAngle(
              rig.authored ? vec(1, 0, 0) : vec(0, 0, 1),
              0.75
            )
          );
      }
  root.updateWorldMatrix(true, true);
  if (hand)
    racket.position.copy(root.worldToLocal(hand.getWorldPosition(vec())));
  if (palm) racket.position.add(palm);
  racket.quaternion.setFromUnitVectors(vec(0, 1, 0), direction.normalize());
  if (strike) {
    // At full reach point the racket from the solved wrist, never stretch
    // the arm. The face is then the forward vector projected onto the blade.
    const axis = strike.sub(racket.position).normalize();
    const across = vec().crossVectors(axis, vec(0, 0, 1));
    if (across.lengthSq() > .0001) {
      across.normalize();
      const basis = new THREE.Matrix4().makeBasis(across, axis, vec().crossVectors(across, axis));
      racket.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(basis), alignment);
    }
  }
  if (rig.detail && rig.grip && hand) {
    const shaft=vec(0,1,0).applyQuaternion(racket.quaternion);
    const face=vec(0,0,1).applyQuaternion(racket.quaternion);
    const corrected=rig.grip.offset(shaft,face).clone();
    const desired=racket.position.clone().sub(corrected);
    limb(rig,['upperarm_r','lowerarm_r','hand_r'],world(desired.x,desired.y,desired.z),pole(-1,-.5,0));
    rig.grip.close(root);
    racket.position.copy(root.worldToLocal(hand.getWorldPosition(vec()))).add(corrected);
    root.updateWorldMatrix(true,true);
  }
}

export function disposeAthlete(model: THREE.Object3D) {
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      Object.values(m).forEach((v) => {
        if (v instanceof THREE.Texture) v.dispose();
      });
      m.dispose();
    });
  });
}

