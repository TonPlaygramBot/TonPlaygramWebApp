import { officerBuild } from '../careerOfficerIdentity';
import { seats as quadSeats } from './quadSeats.mjs';
import { districts } from './districtLocations.mjs';
import { escortCycle } from './custodyMotion.mjs';
import { createFireKit } from './fireKit.mjs';
import { createSalineSpray } from './salineSpray.mjs';
import { sampleRig, visibleStride } from './castTiming.mjs';
import { frontRowPalette, marchColour as colour } from './marchPalette.mjs';
import { openFace, openPalette } from './marchIdentity.mjs';
import { distantHeadgear, distantOutfit, hoodedScale } from './distantHeadgear.mjs';
import { marcherBeat } from './crowdRhythm.mjs';
import type { District } from './districtLife.mjs';
import { ensembleYaw, joinWeight, panelFrame, sampleStreetPose, sprayYaw, streetPose } from './ensemblePose.mjs';
import { fallPose, posing } from './arcadeGrip.mjs';
import { starGesture, type startLight } from './mistLight.mjs';
import type { OfficerContact } from './arcadePose';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { spraySocket } from './equipmentDrops.mjs';
import { humanoidBones, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { crowdSizes, type startSession } from './session.mjs';
import type { CrowdAgent } from './crowdSim.mjs';
import type { loadCrowd } from './cast';
import type { loadPolice } from './police';

// The free-protest controller temporarily hides riders from the street.
type Agent = CrowdAgent & { hidden?:boolean; visible?:boolean; helmetBroken?:boolean; shieldLost?:boolean };
type March = { tour?:{district:number}|null; contact?: OfficerContact & {approachId?:number}; duel?: { light: ReturnType<typeof startLight> }; elapsed: number; player: {x:number, z:number, vx:number, vz:number}; session?: ReturnType<typeof startSession> | null };
type Person = ReturnType<Awaited<ReturnType<typeof loadCrowd>>['createPerson']>;
type Officer = ReturnType<Awaited<ReturnType<typeof loadPolice>>['officer']>;

const capacity = Math.max(...crowdSizes);
// Riders keep their IDs when dismounting. Reserve pose state for the
// four Career quads without increasing the skinned or atlas draw limits.
export const careerCastCapacity = capacity + 4*quadSeats.length;
// At most one full-detail cast and one extra cast worth of distant
// silhouettes. All streets share the same morph data and instance buffers.
const phases = 4;
const startJoin = phases+1;
const { smoothstep, damp } = THREE.MathUtils;

// A compact pose atlas for the actors outside the mixer budget. Collapse only
// vertices in the same small bind-space cell of the same piece of clothing.
// Keep the surviving skin indices, so subsequent poses never change topology.
function bakeBody(actor: Person | Officer) {
  const root = actor.group;
  const civilian = 'seed' in actor;
  const indices: number[] = [], uv: number[] = [], colours: number[] = [];
  const parts: { skin: THREE.Mesh; samples: number[] }[] = [];
  let vertices = 0;
  root.traverse(skin => {
    // Include the rigid, bone-mounted headwear in the same pose atlas.
    // No extra instances or draw calls for helmets behind the front ranks.
    if (!(skin instanceof THREE.Mesh) || !skin.visible || skin.userData.outerwear ||
      (!(skin instanceof THREE.SkinnedMesh) && !skin.userData.bakeUniform)) return;
    const source = skin.geometry;
    const position = source.getAttribute('position'), texel = source.getAttribute('uv');
    const colour = source.getAttribute('color');
    const material = skin.material as THREE.MeshStandardMaterial;
    const texturedSkin = material.name.includes('skin');
    const tint = texturedSkin ? new THREE.Color(0xbc8265) :
      material.name.includes('boots') || material.name.includes('eyes') ? new THREE.Color(0x23252b) : material.color;
    const samples: number[] = [];
    parts.push({skin, samples});
    const cell = new Map<number, number>();
    const remap = new Int32Array(position.count).fill(-1);
    function cluster(i: number) {
      if (remap[i] >= 0) return remap[i];
      const x = Math.round(position.getX(i) * 22);
      const y = Math.round(position.getY(i) * 22);
      const z = Math.round(position.getZ(i) * 22);
      // Keep the contrasting dark lens distinct from the white shell even
      // when both surfaces occupy the same coarse cell at long range.
      const u = civilian ? texel.getX(i) : skin.userData.bakeUniform && colour.getX(i) > .6 ? 1 : 0;
      const key = x + y * 256 + z * 65536 + u * 134217728;
      let dst = cell.get(key);
      if (dst === undefined) {
        dst = vertices++;
        cell.set(key, dst);
        samples.push(i);
        if (civilian) uv.push(u, .75);
        else if (colour && material.vertexColors && texturedSkin)
          colours.push(tint.r * colour.getX(i), tint.g * colour.getY(i), tint.b * colour.getZ(i));
        else if (colour && material.vertexColors) colours.push(colour.getX(i), colour.getY(i), colour.getZ(i));
        else colours.push(tint.r, tint.g, tint.b);
      }
      return remap[i] = dst;
    }
    const index = source.index?.array;
    for (let i = 0; i < (index?.length ?? position.count); i += 3) {
      const a = cluster(index?.[i] ?? i);
      const b = cluster(index?.[i+1] ?? i+1);
      const c = cluster(index?.[i+2] ?? i+2);
      if (a !== b && b !== c && a !== c) indices.push(a,b,c);
    }
  });

  const head = civilian ? root.getObjectByName('Head') : undefined;
  const gear = head && distantHeadgear();
  if (gear) {
    const texel = gear.getAttribute('uv');
    for (const i of gear.index!.array) indices.push(vertices+i);
    for (let i=0;i<texel.count;i++) uv.push(texel.getX(i),texel.getY(i));
    vertices+=texel.count;
  }
  const inverse = new THREE.Matrix4(), transform = new THREE.Matrix4();
  const point = new THREE.Vector3();
  function pose() {
    root.updateWorldMatrix(true, false);
    root.updateMatrixWorld(true);
    inverse.copy(root.matrixWorld).invert();
    const positions = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
    let i = 0;
    for (const {skin, samples} of parts) {
      transform.multiplyMatrices(inverse, skin.matrixWorld);
      for (const index of samples) {
        skin.getVertexPosition(index, point).applyMatrix4(transform);
        positions.setXYZ(i++, point.x, point.y, point.z);
      }
    }
    if (head && gear) {
      transform.multiplyMatrices(inverse,head.matrixWorld);
      const source = gear.getAttribute('position');
      for (let j=0;j<source.count;j++) {
        point.fromBufferAttribute(source,j).applyMatrix4(transform);
        positions.setXYZ(i++,point.x,point.y,point.z);
      }
    }
    return positions;
  }
  const body = new THREE.BufferGeometry();
  body.setIndex(indices);
  if (civilian) body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  else body.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  root.visible = true;
  actor.animate(0,0,0);
  body.setAttribute('position', pose());
  body.computeVertexNormals();
  const shapes = [];
  for (let i = 0; i < phases; i++) {
    // Keep walk samples aligned with each simulation identity on LOD changes.
    const interval = actor.walkDuration / phases;
    if (civilian) actor.animate(interval*i,1,0,-1,0,true,0,0,0,i/phases);
    else actor.animate(interval/1.7,1,0,0,false,i/phases);
    shapes.push(pose());
  }
  actor.animate(civilian ? 1 : .5, 0, 1);
  shapes.push(pose());
  if (civilian && actor.arcade) {
    // Sample one shared skeleton, not one mixer per distant marcher. The
    // original four walk phases and chant plus these three keys fit in
    // eight morph slots. Cinematic props are hidden during the sample.
    actor.animate(1.4,0,0,-1,0,true);
    for (const [kind,age] of [['chalk',.5],['chalk',1],['nova',1]] as const) {
      actor.arcade({action:{kind,age,wind:1,active:1,follow:1,recovery:1}},false);
      shapes.push(pose());
    }
    actor.arcade(null,false);
  } else if (!civilian && actor.arcade) {
    // Officers have the same eight-key ceiling. Reuse their actual hand
    // and spine layer for a warning, contact and a step back under pressure.
    actor.animate(.12,0,0);
    const cue = streetPose();
    cue.active = true;
    cue.warn = 1;
    actor.arcade({panelDown:true},false,undefined,-1,cue);
    shapes.push(pose());
    cue.warn = 0;
    actor.arcade({reach:1},false);
    shapes.push(pose());
    cue.retreat = 1;
    actor.arcade({panelDown:true},false,undefined,-1,cue);
    shapes.push(pose());
    actor.arcade(null,false);
  }
  actor.animate(0,0,0);
  root.visible = false;
  gear?.dispose();
  body.morphAttributes.position = shapes;
  return body;
}

function createBatches(scene: THREE.Group, people: Person[], officers: Officer[], dark: THREE.Material) {
  const meshes: THREE.InstancedMesh[] = [];
  const bodies = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const proxy = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());
  // The instancing texture stride depends on morph count. Civilian and
  // uniformed bodies can differ, so each batch keeps its own scratch row.
  const rows = new Map<THREE.InstancedMesh, number[]>();
  const panelPose = {x:0,y:0,z:0,roll:0,pitch:0,yaw:0,seat:0};
  const panelEuler = new THREE.Euler();
  const transform = new THREE.Object3D();
  const panel = new THREE.Matrix4();
  function batch(body: THREE.BufferGeometry, material: THREE.Material, borrowed = false) {
    const mesh = new THREE.InstancedMesh(body, material, capacity);
    if (!borrowed) {
      bodies.add(body);
      materials.add(material);
      // Allocate all rows before changing the instance count each frame.
      proxy.morphTargetInfluences = new Array<number>(body.morphAttributes.position!.length).fill(0);
      rows.set(mesh,proxy.morphTargetInfluences);
      mesh.setMorphAt(0, proxy);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    meshes.push(mesh);
    scene.add(mesh);
    return mesh;
  }
  const atlasSource = people.find(person => person.seed % 6 === 3)!;
  const bakedScale = atlasSource.group.children[0].scale.clone();
  const civilian = bakeBody(atlasSource);
  const palette = new Map<number, THREE.InstancedMesh>();
  const fabrics = new Set<THREE.Texture>();
  function dressed(source: THREE.Material, role?: string): THREE.Material {
    const outfit = distantOutfit(source,role);
    fabrics.add(outfit.map);
    materials.add(outfit);
    return outfit;
  }
  for (const {group,seed} of people) {
    if (palette.has(seed%8)) continue;
    const source = group.getObjectByName('Marcher') as THREE.SkinnedMesh;
    palette.set(seed%8,batch(civilian,dressed(source.material as THREE.Material)));
  }
  // Keep the eight civilian pose textures. Reserve two slots for the
  // black front row and red volunteers only while they are on the street.
  const civilians=palette.get(openPalette);
  const civilianSource=people.find(p=>p.seed%8===openPalette)?.group.getObjectByName('Marcher') as THREE.SkinnedMesh|undefined;
  const covered=civilians?.material as THREE.Material;
  let bare:THREE.Material|undefined;
  const helpers=palette.get(1);
  const burgundy=helpers?.material;
  const red=people[0].helperPalette && dressed(people[0].helperPalette,'helper');
  const frontFabric=dressed(dark,'front');
  const jackets = palette.get(7);
  const ordinary = jackets?.material;
  // While the Pyramid group is visible reuse one ordinary tone for its
  // hood-only silhouette. The eight existing pose textures never grow.
  const hoods = palette.get(6);
  const everyday = hoods?.material;
  let hoodFabric:THREE.Material|undefined;
  let hooded = false;
  let featured = false;
  const units = new Map<string, THREE.InstancedMesh>();
  for (const actor of officers) {
    if (units.has(actor.group.name)) continue;
    const material = new THREE.MeshLambertMaterial({ vertexColors:true });
    units.set(actor.group.name, batch(bakeBody(actor), material));
  }
  const glass = officers[0].group.getObjectByName('FNSH shield')!.children[0] as THREE.Mesh;
  const shields = batch(glass.geometry, glass.material as THREE.Material, true);
  shields.name='FNSH · distant shields';
  // The baton and can share one removable belt batch. Neither prop is
  // baked into the uniform, even on neighbouring streets or camera cuts.
  const belt=officers[0].group.getObjectByName('FNSH · belt baton');
  let batons:THREE.InstancedMesh|undefined;
  const socket=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(2.76,0,-.22))
    .setPosition(.231,1.025,.051);
  if (belt instanceof THREE.Mesh) {
    const shaft=new THREE.CylinderGeometry(.02,.024,.617,7).translate(0,.1975,0);
    const colors=new Float32Array(shaft.attributes.position.count*3);
    const tint=new THREE.Color(0x242830);
    for (let i=0;i<colors.length;i+=3) tint.toArray(colors,i);
    shaft.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const can=new THREE.CylinderGeometry(.036,.038,.22,7,4);
    const position=can.getAttribute('position');
    const wrap=new Float32Array(position.count*3);
    for (let i=0;i<position.count;i++)
      tint.setHex(position.getY(i)>.06 ? 0x1b2027 : 0xf56d27).toArray(wrap,i*3);
    can.setAttribute('color',new THREE.BufferAttribute(wrap,3));
    can.translate(spraySocket.x,spraySocket.y,spraySocket.z).applyMatrix4(socket.clone().invert());
    const gear=mergeGeometries([shaft,can])!;
    shaft.dispose();
    can.dispose();
    bodies.add(gear);
    batons=batch(gear,belt.material,true);
    batons.name='FNSH · distant batons';
  }
  return {
    clear(front = false, pyramid = false) {
      featured = front && !!jackets;
      hooded = featured && pyramid && !!hoods;
      if (hooded) hoodFabric ??= dressed(dark,'hood');
      if (hoods && everyday) hoods.material = hooded ? hoodFabric! : everyday;
      if (civilians && covered) civilians.material=covered;
      if (jackets && ordinary) jackets.material = featured ? frontFabric : ordinary;
      if (helpers && burgundy && red) helpers.material = featured ? red : burgundy;
      for (const mesh of meshes) {
        mesh.visible = false;
        mesh.count = 0;
      }
    },
    add(a: Agent, colour: number, floor: number, pitch: number, roll: number, stride: number, rally: number,
        phase: number, yaw: number, calm: boolean, cue: ReturnType<typeof streetPose>, x=a.x, z=a.z, posted=false) {
      const neutral = colour===1 ? 5 : Math.min(colour,hooded ? 5 : 6);
      const front = hooded && a.pyramidHood ? 6 : 7;
      const tone = a.helper ? 1 : !featured ? colour : a.frontRow != null ? front : neutral;
      // Source the open-face material from the original eight-colour map.
      // A newly delivered mask moves back to a covered palette in the far LOD.
      if (civilians && civilianSource && tone===openPalette && openFace(a)) {
        bare??=dressed(civilianSource.material as THREE.Material,'unmasked');
        civilians.material=bare;
      }
      const actor = a.faction === 'marcher' ? palette.get(tone===openPalette && a.plainClothes && !openFace(a) ? 3 : tone)! : units.get(a.unit)!;
      // A unit shared by several streets can fill its own batch before
      // the combined budget. Near actors are submitted first.
      if (actor.count >= capacity) return;
      const index = actor.count++;
      transform.position.set(x, floor, z);
      const duel = a.duel;
      const equipped = a.unit==='fnsh' && !a.equipmentDropped && !a.knockedOut;
      // A walker arriving at a new district has left the old duel. Its
      // previous lowered panel must not override the new standing pose.
      const panelActive = equipped && !a.shieldLost && !posted && duel && (duel.panelDown || duel.guard || duel.panelHit || duel.action || cue.warn || duel.reach);
      if (panelActive) {
        const side = duel.dx*Math.cos(yaw) - duel.dz*Math.sin(yaw);
        const reach = duel.reach ?? 0;
        const signal = reach+Math.max(cue.pair,cue.warn)*(1-reach);
        panelFrame(panelPose,duel,calm,side,signal,duel.action ? joinWeight(duel.action) : 0);
        panelPose.y -= .055*cue.tug;
        pitch += .10*panelPose.seat;
      }
      if (!calm) {
        pitch += .076*cue.tug-.084*cue.fatigue-.03*cue.breath-.098*cue.advance-.094*cue.held;
        pitch += -.18*cue.sprint-.053*cue.brace+.086*cue.unwind-.084*cue.settle;
        roll += .064*cue.effort+.072*cue.pivot-.042*cue.lateral;
      }
      transform.rotation.set(pitch,yaw,roll,'YXZ');
      if (a.pyramidHood && a.frontRow!=null) {
        hoodedScale(transform.scale,a.id,a.frontRow);
        transform.scale.divide(bakedScale);
      } else if (a.faction === 'police' && officers[0]?.identity) officerBuild(transform.scale,a.id);
      else transform.scale.setScalar(a.faction === 'marcher' ? .96 + .015 * (a.id % 7) : 1);
      transform.updateMatrix();
      actor.setMatrixAt(index,transform.matrix);
      const frame = Math.floor(phase);
      const weights = rows.get(actor)!;
      proxy.morphTargetInfluences = weights;
      weights.fill(0);
      const extended = weights.length > startJoin;
      const motion = extended && a.faction === 'marcher' ? duel?.action : null;
      let join = motion ? joinWeight(motion) : 0;
      if (motion) {
        if (motion.kind === 'ink' || motion.kind === 'nova') weights[startJoin+2] = join;
        else {
          const release = smoothstep(motion.age/motion.wind,.48,1);
          weights[startJoin] = join*(1-release);
          weights[startJoin+1] = join*release;
        }
      } else if (extended && a.faction === 'police') {
        // Keep some of the gait visible. A single budget leaves a convex
        // blend when a warning turns into a reach between rendered frames.
        const budget = 1-.39*stride;
        const contact = Math.max(duel?.reach ?? 0,cue.reach)*budget;
        const warn = Math.max(cue.warn,cue.pair)*(budget-contact);
        const retreat = Math.max(cue.retreat,.8*cue.cover,.76*cue.unwind)*(budget-contact-warn);
        weights[startJoin] = warn;
        weights[startJoin+1] = contact;
        weights[startJoin+2] = retreat;
        join = contact+warn+retreat;
      } else if (extended && cue.pair) {
        // Both forearms rise together in the existing two-handed key.
        join = cue.pair*(.71+.24*cue.reach)*(1-.33*stride);
        weights[startJoin+2] = join;
      }
      const alert = a.faction === 'marcher' ? rally : a.shield * (1 - stride);
      const gait = stride * (1-alert) * (1-join);
      weights[frame % phases] = (1-phase+frame)*gait;
      weights[(frame+1) % phases] = (phase-frame)*gait;
      weights[phases] = alert*(1-join);
      actor.setMorphAt(index,proxy);
      if (equipped && batons) batons.setMatrixAt(batons.count++,panel.multiplyMatrices(transform.matrix,socket));
      if (equipped && !a.shieldLost) {
        if (a.boarding || cue.assist || cue.limping) panel.makeRotationY(Math.PI).setPosition(0,1.03,.299);
        else if (panelActive) {
          panel.makeRotationFromEuler(panelEuler.set(panelPose.pitch,panelPose.yaw,panelPose.roll,'YXZ'));
          panel.setPosition(panelPose.x,panelPose.y,panelPose.z);
        } else panel.makeTranslation(0,.98 + .135*a.shield,-.33);
        panel.premultiply(transform.matrix);
        shields.setMatrixAt(shields.count++,panel);
      }
    },
    flush() {
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      for (const map of fabrics) map.dispose();
      for (const material of materials) material.dispose();
      for (const body of bodies) body.dispose();
      rows.clear();
      proxy.geometry.dispose();
      proxy.material.dispose();
    }
  };
}

// Drop the hips on a stumble but leave both shoes on the street. The same
// solver works on the Quaternius rig and the longer MakeHuman leg chain.
function balance(actor: Person | Officer) {
  const {group} = actor;
  const police = !('seed' in actor);
  const root = police ? group.children[0] : group.children[0].children[0];
  const bones = humanoidBones(root) as Map<string, THREE.Bone>;
  const legs = (['left', 'right'] as const).map(side => {
    if (police) {
      const suffix = side === 'left' ? 'L' : 'R';
      bones.set(side+'arm', root.getObjectByName('upperarm01'+suffix) as THREE.Bone);
      bones.set(side+'forearm', root.getObjectByName('lowerarm01'+suffix) as THREE.Bone);
      bones.set(side+'upleg', root.getObjectByName('upperleg01'+suffix) as THREE.Bone);
      bones.set(side+'leg', root.getObjectByName('lowerleg01'+suffix) as THREE.Bone);
    }
    const foot = bones.get(side+'foot')!;
    const joints = [bones.get(side+'upleg')!,bones.get(side+'leg')!,foot].map(bone =>
      ({bone, rotation:new THREE.Quaternion()}));
    return {side,foot,joints,point:new THREE.Vector3(),rotation:new THREE.Quaternion(),rest:foot.position.clone()};
  });
  const parent = new THREE.Quaternion();
  const arms = (['left','right'] as const).map(side => ({
    side, joints:['arm','forearm'].map(key=>({bone:bones.get(side+key)!, rotation:new THREE.Quaternion()}))
  }));
  let drop = 0, lying=false;
  return {
    restore() {
      if (!drop && !lying) return;
      for (const part of group.children) part.position.y += drop;
      for (const leg of legs) for (const joint of leg.joints) joint.bone.quaternion.copy(joint.rotation);
      if (lying) for(const leg of legs) leg.foot.position.copy(leg.rest);
      if (lying) for (const arm of arms) for (const joint of arm.joints) joint.bone.quaternion.copy(joint.rotation);
      drop = 0;
      lying=false;
    },
    lieDown() {
      // Idle has one foot forward. Place both heels on the same plane
      // and settle the wrists inside the side rails for this frame only.
      lying=true;
      for (const leg of legs) {
        const sign=leg.side==='left'?1:-1;
        for (const joint of leg.joints) joint.rotation.copy(joint.bone.quaternion);
        leg.foot.getWorldQuaternion(leg.rotation);
        // The authored foot is a separate controller. Drive the shin
        // through its existing ankle target, then bring the shoe with it.
        const {ankle,shin}=actor.rescue.sockets.arms[sign===1 ? 0 : 1];
        leg.rest.copy(leg.foot.position);
        if (ankle) {
          shin.worldToLocal(leg.foot.getWorldPosition(ankle.position));
          bones.set(leg.side+'foot',ankle);
        }
        solveHumanoidLimb(root,bones,leg.side,root.localToWorld(leg.point.set(sign*.096,.046,-.03)),true);
        if (ankle) {
          leg.foot.position.copy(leg.foot.parent!.worldToLocal(ankle.getWorldPosition(leg.point)));
          bones.set(leg.side+'foot',leg.foot);
        }
        leg.foot.quaternion.copy(leg.foot.parent!.getWorldQuaternion(parent).invert().multiply(leg.rotation));
      }
      for(const arm of arms) {
        for(const joint of arm.joints) joint.rotation.copy(joint.bone.quaternion);
        solveHumanoidLimb(root,bones,arm.side,root.localToWorld(legs[0].point.set(arm.side==='left'?.21:-.21,.97,.055)));
      }
    },
    apply(weight: number) {
      if (weight <= 0) return;
      for (const leg of legs) {
        for (const joint of leg.joints) joint.rotation.copy(joint.bone.quaternion);
        leg.foot.getWorldPosition(leg.point);
        leg.foot.getWorldQuaternion(leg.rotation);
      }
      drop = weight * (police ? .30 : .55);
      for (const part of group.children) part.position.y -= drop;
      for (const leg of legs) {
        solveHumanoidLimb(root,bones,leg.side,leg.point,true);
        leg.foot.quaternion.copy(leg.foot.parent!.getWorldQuaternion(parent).invert().multiply(leg.rotation));
      }
    }
  };
}

type Slot = {
  actor: Officer | Person;
  owner: number;
  elapsed: number;
  credit: number;
  fresh: boolean;
  balance?: ReturnType<typeof balance>;
  skin?: THREE.SkinnedMesh;
  wardrobe?: THREE.Material | THREE.Material[];
  hideProp?: boolean;
};
function slot(actor: Officer | Person): Slot {
  const skin = actor.group.getObjectByName('Marcher') as THREE.SkinnedMesh | undefined;
  return { actor, owner: -1, elapsed: 0, credit: 0, fresh: true, skin, wardrobe: skin?.material };
}

// A downward facing, screen-sized chevron keeps the player's silhouette
// identifiable even when a second row of people hides the ground halo.
function playerMarker() {
  const geometry = new THREE.BufferGeometry();
  const vertices = [], colours = [];
  for (const scale of [1.32,1]) {
    const colour = new THREE.Color(scale > 1 ? 0x271c32 : 0xffcd54);
    for (const side of [-1,1]) {
      vertices.push(0,-.46*scale,0, side*.64*scale,.4*scale,0, 0,.16*scale,0);
      for (let i = 0; i < 3; i++) colours.push(colour.r, colour.g, colour.b);
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  const marker = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide, vertexColors:true, transparent:true, depthTest:false, depthWrite:false, toneMapped:false
  }));
  marker.material.forceSinglePass = true;
  marker.name = 'Active player';
  marker.renderOrder = 20;
  marker.visible = false;
  return marker;
}

// Borrow the maps but never change shared uniforms. Restore the original
// materials before assigning a rig to another person or returning to Story.
function cameraFade() {
  const materials = new Map<THREE.Material, THREE.Material>();
  const sets = new Map<THREE.Material[], THREE.Material[]>();
  const touched = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  function translucent(source: THREE.Material) {
    let faded = materials.get(source);
    if (!faded) {
      faded = source.clone();
      faded.transparent = true;
      faded.opacity = .17;
      faded.depthWrite = false;
      materials.set(source, faded);
    }
    return faded;
  }
  function restore() {
    touched.forEach((source,mesh) => { mesh.material = source; });
    touched.clear();
  }
  return {
    restore,
    fade(group: THREE.Group) {
      group.traverseVisible(mesh => {
        // Keep dynamic uniforms on the real jet. A faded material clone
        // would freeze both its length and motion on the first FPS frame.
        if (!(mesh instanceof THREE.Mesh) || mesh.userData.liveSpray) return;
        const source = mesh.material;
        touched.set(mesh,source);
        if (Array.isArray(source)) {
          let faded = sets.get(source);
          if (!faded) sets.set(source,faded=source.map(translucent));
          mesh.material = faded;
        } else mesh.material = translucent(source);
      });
    },
    dispose() {
      restore();
      for (const material of materials.values()) material.dispose();
      materials.clear();
      sets.clear();
    }
  };
}

// Story and the new sessions never run together. Reuse the already loaded
// characters for the closest participants, assigning a rig until its owner
// leaves the detailed region. Batches don't allocate a mixer per NPC.
export function createDynamicCast(scene: THREE.Group, people: Person[], officers: Officer[], playerSockets?: Officer['rescue']['sockets']) {
  const roster = [...people,...officers].map(slot);
  const marker = playerMarker();
  const fade = cameraFade();
  scene.add(marker);
  const dark = frontRowPalette();
  const wardrobe = new Map(people.map((p,i) => [p.seed%8, roster[i].wardrobe!]));
  const frustum = new THREE.Frustum();
  const view = new THREE.Matrix4(), projection = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(),1.22);
  const poses = Array.from({length:careerCastCapacity}, (_, i) => ({
    x:0, z:0, phase: i * .618, distance: 0, colour: colour(i), rally: 0, stride: 0, street:streetPose(),
    slot: undefined as Slot | undefined, selected: false, beacon: 0, pyramidRow: -1
  }));
  const order: Agent[] = [];
  const shadows: {x:number,z:number}[] = [];
  const distantCue = streetPose();
  const rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(.42,.51,28).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xffac46,toneMapped:false,transparent:true,
      opacity:.88,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}), capacity);
  rings.name = 'Recovery · Flaka';
  rings.frustumCulled = rings.visible = false;
  rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ringMatrix = new THREE.Matrix4();
  scene.add(rings);
  let fireKit:ReturnType<typeof createFireKit>|undefined;
  let rinse:ReturnType<typeof createSalineSpray>|undefined;
  const wetTarget=new THREE.Vector3();
  const playerEyes=playerSockets?.group.getObjectByName('Tirana 27 · ice goggles');
  let primary: Agent[] | undefined;
  const wet: THREE.Group[] = [];
  let batches: ReturnType<typeof createBatches> | undefined;
  let active: March['session'];
  let mean = 1/60;
  let light = false;

  function reset() {
    fireKit?.hide();
    rinse?.hide();
    if (!active) return;
    fade.restore();
    for (const entry of roster) {
      entry.balance?.restore();
      if ('seed' in entry.actor) entry.actor.outfit?.clear(true);
      else {
        entry.actor.helmet?.(false);
        entry.actor.arcade?.(null,false);
      }
      if (entry.skin) entry.skin.material = entry.wardrobe!;
      entry.actor.group.rotation.set(0,0,0,'XYZ');
      entry.actor.group.visible = false;
      entry.elapsed = 0;
      entry.owner = -1;
    }
    for (let i = 0; i < poses.length; i++) {
      const pose = poses[i];
      pose.slot = undefined;
      pose.rally = pose.stride = 0;
      pose.street = streetPose();
      pose.phase = i * .618;
    }
    wet.length = shadows.length = order.length = 0;
    batches?.clear();
    rings.visible = false;
    primary = undefined;
    marker.visible = false;
    active = null;
  }

  function draw(march: March, camera: THREE.PerspectiveCamera, dt: number, floor: number, calm: boolean, target?: THREE.Vector3,
                neighbours: readonly District[] = [], travelling = false,
                walkers:readonly {x:number;y:number;z:number;yaw:number;speed:number;age:number;pose:Agent;arrived?:boolean}[] = [],
                replacements?:ReadonlySet<CrowdAgent>) {
    const s = march.session;
    const near = travelling ? neighbours[0] : undefined;
    const live: Agent[] | undefined = travelling ? near?.crowd.agents : s?.crowd.agents;
    if (s !== active || primary !== live) reset();
    if (!s) return;
    primary = live;
    fireKit?.hide();
    rinse?.hide();
    rings.count = 0;
    const yawOffset = near?.yaw ?? 0;
    const cos = Math.cos(yawOffset), sin = Math.sin(yawOffset);
    floor += near?.y ?? 0;
    active = s;
    batches ??= createBatches(scene, people, officers, dark);
    batches.clear(s.mode==='free',!!s.config?.pyramidStart || !!near && live?.some(a=>a.pyramidHood));
    fade.restore();
    for (const entry of roster) {
      entry.balance?.restore();
      entry.actor.group.visible = false;
    }
    wet.length = shadows.length = order.length = 0;
    if (dt > 0) mean = damp(mean,Math.min(.08,dt),1.5,dt);
    light = mean > (light ? .023 : .033);
    const focus = s.camera.kind === 'spectator' ? s.camera : march.player;
    const field=travelling ? undefined : s.field;
    const cot=field?.ambulance?.cot;
    const first = s.camera.kind === 'first';
    const farView = camera.position.y > 15;
    const follow = s.camera.kind === 'follow' || s.camera.kind === 'orbit';
    const right = Math.cos(s.camera.yaw), forward = Math.sin(s.camera.yaw);
    const boom = Math.max(.1,Math.hypot(camera.position.x-march.player.x,camera.position.z-march.player.z));
    const rain = s.weather === 'rain' || s.director.event === 'rain';
    if (target) {
      // Renderer will transform this camera to city space later. Test the
      // same perspective now, before paying for any bone or pose updates.
      view.lookAt(camera.position,target,camera.up).setPosition(camera.position).invert();
      const top = camera.near * Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const right = camera.aspect * top;
      projection.makePerspective(-right,right,top,-top,camera.near,camera.far);
      frustum.setFromProjectionMatrix(projection.multiply(view));
    }
    for (const a of live ?? []) {
      const pose = poses[a.id];
      pose.selected = false;
      if (a.hidden || a.visible===false || replacements?.has(a)) continue;
      const onCot=a.rescue==='loading' && cot?.carrying && field?.ambulance.patient===a.id;
      pose.x = onCot ? cot.x : near ? near.x + cos*a.x + sin*a.z : a.x;
      pose.z = onCot ? cot.z : near ? near.z - sin*a.x + cos*a.z : a.z;
      bounds.center.set(pose.x,floor+1.13,pose.z);
      if (target && !frustum.intersectsSphere(bounds)) continue;
      const eye = (camera.position.x - pose.x)**2 + (camera.position.z - pose.z)**2;
      const spraying = !travelling && a.faction==='police' &&
        (march.contact?.pepper?.ownerId===a.id || a.duel?.action?.variant==='mist');
      // Exclude a body crossing the lens, but keep the player collider active.
      if (!spraying && !onCot && camera.position.y < 2.1 && eye < .26) continue;
      const distance = (pose.x - focus.x)**2 + (pose.z - focus.z)**2;
      // Keep the actor in the current warning or release on a real rig,
      // even in a dense cluster with many closer bystanders.
      const contact = travelling ? undefined : march.contact;
      const involved = contact && (a.id === contact.ownerId || a.id === contact.approachId || a.id === contact.releasedId ||
        a.id === contact.attendingId || a.id === contact.marcherId || pose.street.partnerId>=0);
      // During a release or block prefer a real IK rig over an idle neighbour.
      // Never allocate beyond the existing tier budget on a busy street.
      const performing = a.duel?.action || a.duel?.panelHit || a.duel?.yieldTime ||
        a.state==='stumble' || a.state==='recover' || a.slipAge>=0 || a.duel?.fall;
      // The single visible emitter borrows a normal FNSH slot even in
      // overview. Keep the eight-key atlas and the existing rig budget.
      pose.beacon = !travelling && a.unit === 'fnsh' ? starGesture(march.duel?.light,a.id) : 0;
      // Keep nearby volunteers and the people receiving help in the rig
      // budget. Beyond the street, their red silhouette uses the atlas.
      const striking = a.faction==='police' && (a.duel?.action?.variant==='jab' ||
        contact?.baton?.ownerId===a.id && contact.baton.age>=0);
      const priority = a.boarding ? .025 : striking ? .08 : a.evac || a.knockedOut || a.limping ? .07 : a.helper ? .065 : a.receiving || a.together ? .12 :
        a.injury || a.eyeSting ? .24 : a.frontRow===0 || a.pyramidHood ? .25 : a.frontRow!=null ? .68 : 1;
      pose.distance = spraying ? -2.5 : a.custodyPose || a.pole ? -2 : !travelling && a.extinguishing ? -1.5 :
        pose.beacon ? -1 : !farView && !travelling && a.duel?.flareCue ? -.5 : Math.min(distance,eye) *
        Math.min(priority,involved ? .18 : performing ? .34 : pose.slot ? .72 : 1);
      // The atlas cannot plant a single boot or link two shoulders.
      // Keep a nearby pair together in the existing rig budget, using
      // the patient's distance even when the helper is slightly closer.
      const patient=a.evac ? live?.[a.evac.patient] : a;
      if (!travelling && patient?.legHit) {
        const range=Math.min((patient.x-focus.x)**2+(patient.z-focus.z)**2,
          (patient.x-camera.position.x)**2+(patient.z-camera.position.z)**2);
        if (range<14**2) pose.distance=Math.min(pose.distance,-.25+range*.001+(a.evac ? .0001 : 0));
      }
      if (field && (a.rescue || a.aiding || a.receiving) && Math.min(distance,eye)<16**2) {
        pose.distance=Math.min(pose.distance,-.7+Math.min(distance,eye)*.001);
      }
      if (onCot) pose.distance=-3;
      order.push(a);
    }
    order.sort((a,b) => poses[a.id].distance - poses[b.id].distance);
    const budget = {civilian: light ? 9 : 16, fnsh: light ? 3 : 7, shqiponjat: 2, operacionalja: 2};
    for (const a of order) {
      const pose = poses[a.id];
      if ((farView && pose.distance>=0) || pose.distance > (light ? 81 : 196)) break;
      if (budget[a.unit] > 0) {
        budget[a.unit]--;
        pose.selected = true;
      }
    }
    for (const entry of roster) {
      if (entry.owner >= 0 && !poses[entry.owner].selected) {
        if ('seed' in entry.actor) entry.actor.outfit?.clear();
        else entry.actor.helmet?.(false);
        poses[entry.owner].slot = undefined;
        entry.owner = -1;
      }
    }
    for (const a of order) {
      const pose = poses[a.id];
      if (pose.selected && !pose.slot) {
        // Each borrowed rig already has one fixed prop socket. Prefer a
        // matching rig without increasing the number of skinned actors.
        const prop = a.part==='flag' ? 0 : a.part==='sign' ? 2 : -1;
        const matching = a.frontRow==null ? undefined : roster.find(e => {
          if (e.owner>=0 || !('seed' in e.actor)) return false;
          const socket=e.actor.seed%6;
          return prop>=0 ? socket===prop : socket!==0 && socket!==2;
        });
        const actor = matching ?? roster.find(e => e.owner < 0 && (
          'seed' in e.actor ? a.faction === 'marcher' : a.unit === e.actor.group.name));
        if (actor) {
          pose.slot = actor;
          actor.owner = a.id;
          actor.elapsed = actor.credit = 0;
          actor.fresh = true;
        }
      }
      const pyramidRow = a.pyramidHood && !a.helper ? a.frontRow ?? -1 : -1;
      if (pose.slot && (pose.slot.fresh || pose.pyramidRow!==pyramidRow)) {
        const actor = pose.slot;
        pose.pyramidRow = pyramidRow;
        if (actor.skin) actor.skin.material = a.frontRow!=null && !a.helper ? dark : wardrobe.get(a.helper ? 1 : pose.colour)!;
        if ('seed' in actor.actor) actor.actor.outfit?.assign(a.id,!!a.helper,a.frontRow,a.part,pyramidRow>=0);
        else actor.actor.identity?.assign(a.id);
      }
      const cue = pose.street;
      if (s.mode === 'free' && !travelling) sampleStreetPose(cue,a,s.crowd.agents,march.contact,march.elapsed,dt,calm,pose.beacon);
      else if (travelling && (a.motion || a.custodyPose)) sampleStreetPose(cue,a,live,undefined,march.elapsed,dt,calm);
      else cue.yaw = ensembleYaw(a);
      const spraying = !travelling && a.id===march.contact?.pepper?.ownerId ? march.contact.pepper : undefined;
      const involved = !travelling && (spraying || a.id === march.contact?.ownerId || a.id === march.contact?.releasedId || cue.pair || cue.held);
      const carrying=a.rescue==='loading' && cot?.carrying && field?.ambulance.patient===a.id;
      const waterFall = (a.slipAge ?? -1) >= 0 ? 1.3-a.slipAge : 0;
      const steadying = a.supportFor>=0 && !a.duel?.action && !involved && !waterFall ?
        smoothstep(a.together,0,.34) : 0;
      const stumbling = a.state === 'stumble' || a.state === 'recover';
      const custody=cue.custodyPose;
      const engaged = !!a.rescue || !!a.extinguishing || !!cue.panic || !!custody || !!a.boarding || cue.dropped || cue.limping || stumbling || !!involved || !!cue.beacon || posing(a.duel) || !!a.duel?.panelHit ||
        !!(cue.assist || cue.care || a.aiding || a.eyeSting || a.injury || waterFall || a.receiving || steadying || a.careRest);
      const down = a.rescue && calm ? 1 : calm ? 0 : fallPose(waterFall || a.duel?.fall);
      const fall = calm || down ? 0 : a.state === 'stumble' ? smoothstep(a.stateTime,0,.42) :
        a.state === 'recover' ? 1 - smoothstep(a.stateTime,.08,.82) : 0;
      const flinch = a.state === 'react' && !a.duel?.panelHit ? Math.sin(Math.PI * smoothstep(a.stateTime,0,.31)) : 0;
      const press = a.state === 'contact' ? smoothstep(a.stateTime,0,.15)*(1-cue.pair) : 0;
      const yaw = spraying ? sprayYaw(cue.yaw,pose,march.player,spraying.age) :
        (a.helper && a.aiding ? a.yaw : cue.yaw) + yawOffset;
      const glow = a.duel?.flareCue ?? 0;
      if (glow > 0) {
        const r = (.94 + (calm ? 0 : .07 * Math.sin(glow*6))) * Math.min(1,glow*3);
        rings.setMatrixAt(rings.count++,ringMatrix.makeScale(r,1,r).setPosition(pose.x,floor+.046,pose.z));
      }
      // The skeletal fall already bends the torso and plants the feet.
      // Tilting its parent a second time drives one shoe into the ground.
      const tip = pose.slot?.actor.arcade ? 0 : fall;
      let pitch = calm ? 0 : .18*flinch - .105*press + .23*tip;
      let roll = calm ? 0 : (a.id%2 ? -1 : 1) * (.09*flinch + .15*tip);
      if (!calm && s.mode === 'free' && a.duel?.reaction && !a.duel.panelHit) {
        // Detailed bodies already take the impact through the spine and
        // legs. Apply the same local direction to the distant silhouette.
        const {dx,dz,reaction} = a.duel;
        const impact = pose.slot ? 0 : .168*Math.sin(Math.PI*smoothstep(reaction,0,.4));
        pitch = (dz*Math.cos(yaw)+dx*Math.sin(yaw))*impact;
        roll = (dz*Math.sin(yaw)-dx*Math.cos(yaw))*impact;
      }
      const eyes = smoothstep(a.eyeSting ?? 0,0,.45)*(1-smoothstep(a.help,0,.2));
      const regroupLean = a.relocating ? Math.min(.36,a.regroupAge) : Math.max(0,(a.regroupRest ?? 0)-2.64);
      const hurt = smoothstep(Math.max(a.injury ?? 0,a.condition?.remaining ?? 0,regroupLean,
        Math.max(0,(a.careRest ?? 0)-.65)),0,.48);
      // Same simulation weight on the borrowed skeleton and distant body.
      // Keep the existing raised-arm pose in reduced motion, without sway.
      const bracing = !travelling && !involved && !down && !fall && !hurt && !cue.beacon ? a.stance : 0;
      if (bracing && !calm) {
        pitch -= .076*bracing;
        roll += .028*bracing*Math.sin(a.phase);
      }
      const jointCare = (cue.care || cue.limping || cue.assist) && pose.slot?.actor.arcade;
      if (!jointCare && !calm && hurt && a.faction==='police' && !down && !fall) {
        pitch -= .095*hurt;
        roll += (a.id%2 ? .052 : -.052)*hurt;
      }
      if (!jointCare && !calm && a.faction === 'marcher' && !a.helper && !down && !fall) {
        pitch -= .07*hurt + .075*eyes + .085*steadying;
        roll += .04*eyes;
      }
      const gait = a.motion ?? a.gait;
      pose.stride = gait ? visibleStride(gait,calm)*(1-fall-down) :
        damp(pose.stride,Math.min(1,Math.hypot(a.vx,a.vz)/1.75)*(1-fall-down),12,dt);
      const chanting = s.mode==='free' ? marcherBeat(a,march.elapsed,calm) : 1;
      pose.rally = damp(pose.rally,a.state === 'chant' && !a.pyramidRunning ? chanting : press ? .62 : 0,8,dt);
      // Outcomes can move an officer backward while the shield is still
      // facing the gathering. Reverse the walk cycle on both detail tiers.
      const retreat = a.faction === 'police' && !!(bracing || a.duel?.yieldTime || cue.retreat > .01) &&
        a.vx*Math.sin(yaw)+a.vz*Math.cos(yaw) > .12;
      const step = dt * (2.2 + 3.4*pose.stride);
      pose.phase = gait ? gait.cycle*phases : (pose.phase + (retreat ? -step : step) + phases) % phases;
      if (custody) {
        pose.stride=custody.stride;
        pose.phase=escortCycle(custody.step)*phases;
        pitch=roll=0;
      }
      if (!pose.slot) {
        const rally = a.duel?.reach ? .64 : pose.rally;
        // The distant atlas can lean and turn without another morph key.
        const shift=calm || travelling || !cue.active ? 0 : 1;
        batches.add(a,pose.colour,floor+(custody?.rise ?? a.boardRise),pitch+.84*down-.18*shift*cue.nod-.18*a.duck,roll+.22*down+.05*shift*cue.lean,
          pose.stride,rally,pose.phase,yaw+.18*shift*cue.glance,calm,cue,pose.x,pose.z);
        shadows.push(pose);
        continue;
      }
      const entry = pose.slot;
      const {actor} = entry;
      const {group} = actor;
      group.visible = true;
      if ('seed' in actor) actor.outfit?.cover?.(!openFace(a));
      else actor.helmet?.(!!s.config?.career && !!a.helmetBroken);
      if ('seed' in actor) actor.outfit?.rinse(a.eyeSting && a.help && !a.rescue ? a.help : 0);
      if (a.wet || rain) wet.push(group);
      group.position.set(pose.x,floor+(custody?.rise ?? a.boardRise),pose.z);
      if (spraying) pitch=roll=0;
      group.rotation.set(pitch,yaw,roll,'YXZ');
      if (carrying && cot) {
        // The cot's origin is the mattress midpoint. This rig rotates
        // around its feet, so translate the soles toward the foot end.
        // The helmeted rig has a recessed head joint and a thicker vest.
        const clearance='seed' in actor ? .079 : .215;
        group.position.set(cot.x+.86*Math.sin(cot.yaw),cot.y+clearance,cot.z+.86*Math.cos(cot.yaw));
        group.rotation.set(Math.PI/2,cot.yaw+Math.PI,0,'YXZ');
        if ('seed' in actor) actor.animate(march.elapsed,0,0,-1,0,true,0,0,0,0,0,a);
        else {
          // Keep the stretcher clear of the standing pose and equipment.
          // The next normal actor.animate restores this borrowed uniform.
          actor.animate(0,0,0,0,false,0,0);
          cue.dropped=true;
          actor.arcade(null,calm,undefined,a.id,cue);
        }
        (entry.balance ??= balance(actor)).lieDown();
        continue;
      }
      const aid=a.extinguishing;
      if (aid && !travelling) {
        const patient=s.crowd.agents[aid.target];
        if (aid.vehicle || patient?.duel?.flareCue) {
          fireKit ??= createFireKit(scene);
          fireKit.draw(group,aid.panel ?? patient,aid.spray,camera,calm,aid.aim,!!aid.vehicle);
        }
      }
      // Test the player-to-lens corridor in camera space. A nearby placard
      // can mask the whole action on a phone even when its owner stands aside.
      const x = pose.x-march.player.x, z = pose.z-march.player.z;
      const ahead = x*forward-z*right;
      const side = Math.abs(x*right+z*forward);
      // A spare borrowed socket shouldn't give a bystander a placard or
      // turn a sign carrier into a flag bearer on a camera change.
      const socket = 'seed' in actor ? actor.seed%6 : -1;
      const wrongProp = s.mode==='free' && (socket===0 && a.part!=='flag' || socket===2 && a.part!=='sign');
      const hideProp = !!a.pole || !!a.pyramidRunning || wrongProp || !!a.helper || a.scattered || engaged ||
        (first ? ahead < 2.8 && side < 1.9 : follow && ahead < 1.5 && side < 1.9);
      const between = follow && ahead < -.1 && ahead > -boom && side < .56 &&
        1.1 - ahead*(camera.position.y-1.1)/boom < 1.96;
      const ally = a.faction === 'marcher';
      const atLens = first && ahead > 0 && ahead < (ally ? 1.97 : .91) && side < .51;
      const interval = pose.distance < 25 ? 0 : pose.distance < 64 ? 1/30 : 1/15;
      const volunteer = 'seed' in actor && actor.outfit?.volunteer;
      const sample = sampleRig(entry,dt,interval,a.pole || engaged || fall || flinch || (!volunteer && entry.hideProp !== hideProp));
      if (volunteer) {
        const visit=a.patient===-1 ? field?.player : live?.[a.patient];
        const rinsing=!!visit?.eyeSting && visit.help>0 && visit.assigned===a.id && !visit.rescue;
        if (sample) {
          volunteer.pose(a, march.elapsed,pose.stride,pose.phase*Math.PI/2,Math.max(fall,down),calm,rinsing,!!visit?.rescue);
          entry.elapsed=0;
        }
        if (between || atLens && !(a.patient===-1 && a.aiding)) fade.fade(group);
        continue;
      }
      if (sample) {
        // Custody supplies both planted feet directly from travelled metres.
        // Sample idle underneath it so a previous sprint cannot roll a boot.
        if (custody) {
          if ('seed' in actor) actor.animate(march.elapsed,0,0,-1,0,true,0,0,0,0,0,a);
          else actor.animate(entry.elapsed,0,0,0,false,0,march.elapsed+.37*a.id);
        } else if ('seed' in actor) {
          const handsFree = a.duel?.action ? 1-joinWeight(a.duel.action) : 1-Math.max(cue.pair,cue.held);
          actor.animate(march.elapsed,pose.stride,pose.rally*handsFree,-1,.57*Math.max(tip,flinch,press*handsFree),
            hideProp,Math.max(a.aiding,.9*steadying),eyes,hurt,a.gait?.cycle,
            a.gait?.landing ? a.gait.lastRun : a.gait?.run,s.mode==='free' ? a : undefined);
        }
        // An injured officer uses one planted boot throughout the rescue.
        // Keep the underlying walking clip from rocking it onto its toe.
        else actor.animate(entry.elapsed,cue.legHit ? 0 : pose.stride,Math.max(a.shield,flinch,press),0,retreat,a.motion?.cycle,
          a.motion ? march.elapsed+.37*a.id : undefined);
        entry.hideProp = hideProp;
        entry.elapsed = 0;
      }
      // Reuse the planted-foot pose on street slips, keeping the old
      // stumble/recover timing independent of the arcade simulation.
      if (a.rescue && calm) (entry.balance ??= balance(actor)).apply(1);
      else if (custody) actor.arcade(a.duel,calm,undefined,a.id,cue);
      else if (!cue.dropped && !cue.limping && waterFall && !calm && actor.arcade) {
        actor.arcade({...a.duel,fall:waterFall},calm);
      } else if (!cue.dropped && !cue.limping && fall && actor.arcade) {
        // Travel through the low part of the clip (.91 to .68) during
        // the pause before rising, even as the simulation resets stateTime.
        const t = a.stateTime;
        const remaining = a.state === 'stumble' ?
          1.3 - .39*Math.min(1,t/.42) - .115*smoothstep(t,.42,.52) :
          .68*(1 - Math.max(0,t-.08)/.74) + .115*(1-smoothstep(t,0,.08));
        actor.arcade({...a.duel,fall:remaining},calm);
      } else {
        let mistRange;
        if (!travelling && a.duel?.action?.variant==='mist') {
          const id=a.duel.brain?.target;
          const target=id===-1 ? march.player : id!=null ? live?.[id] : undefined;
          if (target) mistRange=Math.min(1.65,Math.hypot(pose.x-target.x,pose.z-target.z));
        }
        actor.arcade?.(a.duel,calm,travelling ? undefined : march.contact,a.id,cue,mistRange);
        if (fall) (entry.balance ??= balance(actor)).apply(fall);
      }
      // Falls and the reduced-motion rescue pose can bypass the arcade
      // overlay, which otherwise owns hiding the lost shield.
      if (a.shieldLost && 'shield' in actor && actor.shield) actor.shield.visible=false;
      if (atLens || between) fade.fade(group);
    }
    // Resolve paired hands after all poses, independent of the order in
    // which distance sorting lent out the two (or three) skeletons.
    for (const entry of roster) {
      if (entry.owner<0) continue;
      const cue=poses[entry.owner].street;
      const custody=cue.custodyPose;
      if (custody?.role==='escort') {
        const peer=custody.peerId===-1 ? playerSockets : poses[custody.peerId]?.slot?.actor.rescue.sockets;
        if (peer) entry.actor.rescue.grasp(peer,custody.grip);
        continue;
      }
      if (cue.link<0) continue;
      const peer=poses[cue.link].slot?.actor;
      if (peer) entry.actor.rescue.link(peer.rescue.sockets,cue);
    }
    // Emit from the squeezed bottle to the actual eye socket after both
    // the helper's wrist and the patient's head have finished moving.
    if (field) for (const id of field.helpers) {
      const h=s.crowd.agents[id];
      const actor=poses[id].slot?.actor;
      if (!actor || !h.aiding || !('seed' in actor)) continue;
      const player=h.patient===-1;
      const p=player ? field.player : live?.[h.patient];
      if (!p?.help || p.assigned!==id) continue;
      const peer=player ? playerSockets : poses[h.patient]?.slot?.actor.rescue.sockets;
      if (p.rescue) {
        if (peer) actor.outfit?.volunteer?.support(peer.arms[0].upper,h.aiding);
        continue;
      }
      if (!p.eyeSting) continue;
      const wrist=actor.outfit?.volunteer?.wrist ?? actor.rescue.sockets.arms[1].hand;
      if (player && first) wetTarget.copy(camera.position);
      else if (!player && peer) {
        const head=peer.group.getObjectByName('Head')!;
        scene.worldToLocal(head.localToWorld(wetTarget.set(0,.111,.117)));
      }
      else if (player && playerEyes) scene.worldToLocal(playerEyes.localToWorld(wetTarget.set(0,0,playerEyes.visible ? .155 : .112)));
      else wetTarget.set(p.x,floor+1.64,p.z);
      rinse ??= createSalineSpray(scene);
      rinse.draw(wrist,wetTarget,p.help,calm);
    }
    // Other gatherings stay in their own local coordinates. Transform at
    // submission only, after frustum testing and without moving their rigs.
    let remaining = capacity;
    if (walkers.length && march.tour) {
      const origin=districts[march.tour.district];
      const c=Math.cos(origin.yaw), sn=Math.sin(origin.yaw);
      for (const w of walkers) {
        const x=c*(w.x-origin.x)-sn*(w.z-origin.z), z=sn*(w.x-origin.x)+c*(w.z-origin.z);
        const y=w.y-origin.y;
        bounds.center.set(x,y+1.13,z);
        if (!remaining || bounds.center.distanceToSquared(camera.position)>145**2 ||
            target && !frustum.intersectsSphere(bounds)) continue;
        const a=w.pose;
        if (a.hidden || a.visible===false) continue;
        batches.add(a,colour(a.id),y,0,0,calm?0:Math.min(1,w.speed/2),0,
          (a.phase+w.age*5)%phases,w.yaw-origin.yaw,calm,distantCue,x,z,w.arrived && a.shield===1);
        remaining--;
      }
    }
    for (const street of neighbours) {
      if (street === near) continue;
      const c = Math.cos(street.yaw), sn = Math.sin(street.yaw);
      for (const a of street.crowd.agents as Agent[]) {
        if (!remaining) break;
        if (a.hidden || a.visible===false || replacements?.has(a)) continue;
        const x = street.x + c*a.x + sn*a.z, z = street.z - sn*a.x + c*a.z;
        bounds.center.set(x,street.y+1.13,z);
        if (target && !frustum.intersectsSphere(bounds)) continue;
        // Thin the farthest rows progressively, keeping both factions.
        const d = bounds.center.distanceTo(camera.position);
        if (d > 235 || (d>80 && (a.id*37%100) > Math.max(14,100-(d-80)*.78))) continue;
        const gait = a.motion ?? a.gait;
        const stride = gait ? visibleStride(gait,calm) : Math.min(1,Math.hypot(a.vx,a.vz)/1.75);
        const phase = gait ? gait.cycle*phases : (a.phase+march.elapsed*4)%phases;
        batches.add(a,colour(a.id),street.y+a.boardRise,-.18*a.duck,0,stride,marcherBeat(a,march.elapsed,calm),
          phase,a.yaw+street.yaw,calm,distantCue,x,z);
        remaining--;
      }
    }
    rings.visible = s.mode !== 'free' && rings.count > 0;
    if (rings.visible) rings.instanceMatrix.needsUpdate = true;
    batches.flush();
    marker.visible = !travelling && !first && (s.crowd.metrics.nearby >= 3 || s.camera.kind === 'overview' ||
      s.camera.kind === 'spectator' || s.crowd.agents.length >= 100);
    if (marker.visible) {
      marker.position.set(march.player.x,floor+2.22,march.player.z);
      marker.quaternion.setFromRotationMatrix(view.lookAt(camera.position,marker.position,camera.up));
      marker.scale.setScalar(Math.max(.17, camera.position.distanceTo(marker.position)*.03));
    }
  }
  function dispose() {
    reset();
    fade.dispose();
    fireKit?.dispose();
    rinse?.dispose();
    rings.removeFromParent();
    rings.dispose();
    rings.geometry.dispose();
    rings.material.dispose();
    marker.removeFromParent();
    marker.geometry.dispose();
    marker.material.dispose();
    batches?.dispose();
    dark.map?.dispose();
    dark.dispose();
    batches = undefined;
  }
  return { reset, draw, shadows, wet, dispose };
}
