import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { humanoidBones, solveHumanoidLimb } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';
import { releaseModel, cushionHeight, texasActionPhase, applyTexasHandAction, texasStandingShoeProfile, plantTexasSeatedShoes } from './texasSeatAssets.js';
import { TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING } from './texasSurface.js';

// Only three local files across up to seven opponents. Keep the bundled
// Chess rig and the CC0 Quaternius meshes under their existing game terms.
export const texasModels = {
  chess: '/assets/table-tennis/chess-human.glb',
  man: '/assets/table-tennis/athlete-male.glb',
  woman: '/assets/table-tennis/athlete-female.glb'
};

export function runTexasCharacterPoseAction(seat, action) {
  seat.pokerAction = action;
  seat.pokerActionAt = performance.now();
}

// A shirt, contrasting collar, sleeve cuffs, trousers and shoes on the
// Quaternius mesh. Use bind-space positions before IK folds the joints.
function outfit(mesh, theme) {
  const geometry = mesh.geometry = mesh.geometry.clone();
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count*3);
  const point = new THREE.Vector3();
  const skin = new THREE.Color(theme.skin);
  const cloth = new THREE.Color(theme.shirt);
  const trim = cloth.clone().lerp(new THREE.Color(theme.trim),.18);
  const seam = cloth.clone().multiplyScalar(.68);
  const shoes = new THREE.Color(0x29242b);
  const denim = new THREE.Color(0x273449);
  const woman = theme.model === 'woman';
  const collar = woman ? 1.48 : 1.53;
  const cuff = woman ? .595 : .652;
  for (let i=0; i<count; i++) {
    mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
    const y = point.y, x = Math.abs(point.x);
    let color = skin;
    if (y < .122) color = shoes;
    else if (y < .986) color = denim;
    else if (x < cuff && y < collar - Math.max(0,.088-x)*.51) {
      color = x<.17 && y>collar-.068 ? trim : x>cuff-.031 || (x<.012 && point.z>.05) ? seam : cloth;
    }
    color.toArray(colors,i*3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  mesh.material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84});
}

export function createOpponent(source,theme,layout) {
  const root = cloneSkeleton(source);
  root.name = 'Texas · ' + theme.id;
  root.updateMatrixWorld(true);
  const bones = humanoidBones(root);
  const hips = bones.get('hips'), head = bones.get('head'), spine = bones.get('spine');
  if (!hips || !head || !spine) throw new Error('Missing opponent skeleton');
  root.traverse(obj => {
    if (!obj.isMesh) return;
    obj.raycast = () => {};
    obj.frustumCulled = false;
    if (theme.preserveMaterials) return;
    // Quaternius hair has its own Head_1 joint. Bind that slot to the
    // animated skull in the clone, leaving the template inverses intact.
    const slot = obj.skeleton?.bones.findIndex(b=>b.name==='Head_1');
    if (slot>=0) {
      const inverse = head.matrixWorld.clone().invert()
        .multiply(obj.skeleton.bones[slot].matrixWorld)
        .multiply(obj.skeleton.boneInverses[slot]);
      obj.skeleton.bones[slot] = head;
      obj.skeleton.boneInverses = obj.skeleton.boneInverses.slice();
      obj.skeleton.boneInverses[slot] = inverse;
    }
    if (/superhero/i.test(obj.name)) outfit(obj,theme);
    else if (/Outfit_Top|Headwear|Hair|Eyebrow/i.test(obj.name)) {
      obj.material = obj.material.clone();
      if (/Outfit_Top|Headwear/i.test(obj.name)) {
        obj.material.color.setHex(obj.name.includes('Headwear') ? theme.trim : theme.shirt);
      } else obj.material.color.setHex(theme.hair);
    }
  });
  // Texas can opt into the board games' measured standing-height calibration.
  // Keep the original multiplier path for the shared Domino/Murlan constructor.
  const bounds = layout.targetHeight ? new THREE.Box3().setFromObject(root) : null;
  const measuredHeight = bounds?.max.y - bounds?.min.y;
  const scale = (Number.isFinite(measuredHeight) && measuredHeight > .01
    ? layout.targetHeight / measuredHeight : layout.scale) * theme.build;
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const pelvis = hips.getWorldPosition(new THREE.Vector3());
  // The legacy Murlan offsets use a standing origin. Constrain their exit
  // height to the actual cushion and a seated pelvis for each body shape.
  const lift = layout.pelvisLift ?? THREE.MathUtils.clamp(pelvis.y + layout.lower - layout.seatTop,.135,.216);
  root.position.set(-pelvis.x, lift-pelvis.y, layout.inward-pelvis.z);
  root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  for (const side of ['left','right']) {
    const sign = side==='left' ? 1 : -1;
    const hip = bones.get(side+'upleg').getWorldPosition(point);
    const reach = hip.distanceTo(bones.get(side+'leg').getWorldPosition(new THREE.Vector3()));
    const leg = bones.get(side+'leg').getWorldPosition(point);
    const drop = leg.distanceTo(bones.get(side+'foot').getWorldPosition(new THREE.Vector3()));
    point.set(sign*.24,lift-drop*.98,layout.inward+reach*.97);
    solveHumanoidLimb(root,bones,side,point,true);
    const offset = new THREE.Vector3(sign*.19,lift+.357,layout.inward+.57);
    solveHumanoidLimb(root,bones,side,offset);
    const hand = bones.get(side+'hand');
    const knuckle = bones.get(side+'handmiddle1');
    if (knuckle) {
      const direction = knuckle.getWorldPosition(point).sub(hand.getWorldPosition(new THREE.Vector3())).normalize();
      const rest = new THREE.Vector3(-sign*.31,-.24,.89).normalize();
      const world = hand.getWorldQuaternion(new THREE.Quaternion());
      world.premultiply(new THREE.Quaternion().setFromUnitVectors(direction,rest));
      hand.quaternion.copy(hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    }
    for (const finger of ['index','middle','ring','pinky']) {
      for (let j=1;j<=3;j++) {
        const joint = bones.get(side+'hand'+finger+j);
        if (joint) joint.rotation.x -= j===1 ? .12 : .24;
      }
    }
  }
  const headRest=head.rotation.clone(), spineRest=spine.rotation.clone();
  const baseY=root.position.y;
  const referenceFold = theme.model === 'chess' && theme.preserveMaterials;
  const hands = applyTexasHandAction(root,bones,{referenceFold});
  function pose(seat,now,reduced) {
    const phase = texasActionPhase(seat,now,reduced);
    const effort = Math.sin(phase*Math.PI)**2;
    const peek = seat.pokerAction==='CARDS' ? effort : 0;
    const clock = reduced ? 0 : now*.001;
    const breathe = reduced ? 0 : Math.sin(clock*1.64+seat.index)*.013;
    head.rotation.x = headRest.x+.11+.23*peek+breathe;
    head.rotation.y = headRest.y+(reduced ? 0 : .12*Math.sin(clock*.67+seat.index*2));
    let reach = (peek ? .09 : .26)*effort;
    if (referenceFold && phase && seat.pokerAction === 'FOLD') {
      const {contact,follow,duration} = TEXAS_FOLD_TIMING;
      const age = phase * duration;
      const chairRadius = Math.hypot(seat.group.position.x,seat.group.position.z);
      const foldLean = THREE.MathUtils.clamp(.52 + 1.2*(chairRadius-3.31),.19,.52);
      reach = foldLean * THREE.MathUtils.smoothstep(age,0,contact) *
        (1-THREE.MathUtils.smoothstep(age,follow,duration));
    }
    if (referenceFold && phase && seat.pokerAction === 'CHIP') {
      const { pickup, release, rest } = TEXAS_CHIP_TIMING;
      const age = phase * rest;
      const extension = THREE.MathUtils.smoothstep(age, pickup, release);
      reach = (.52 + .24 * extension) * THREE.MathUtils.smoothstep(age, 0, pickup) *
        (1 - THREE.MathUtils.smoothstep(age, release, rest));
    }
    spine.rotation.x = spineRest.x+.058+breathe+reach;
    hands(seat.pokerAction,phase,seat.group,root.position.y-baseY,seat);
  }
  return {root,bones,pose};
}

export function createTexasOpponents({themes, layout, load}) {
  const registrations = [];
  const seats = [];
  const templates = new Map();
  const loaded = [];
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let disposed = false, lastFrame = -1, slowIdle = false;
  function request(model) {
    if (!templates.has(model)) {
      const pending = (load ? load(texasModels[model]) : new GLTFLoader().loadAsync(texasModels[model]).then(g=>g.scene))
        .then(source=>{
          if (disposed) { releaseModel(source); return null; }
          loaded.push(source);
          return source;
        });
      templates.set(model,pending);
    }
    return templates.get(model);
  }
  function fit(entry) {
    const {seat,actor} = entry;
    if (!actor || !seat) return;
    if (actor.root.parent!==seat.group) seat.group.add(actor.root);
    actor.root.position.y = entry.y + cushionHeight(seat,layout.seatTop);
    plantTexasSeatedShoes(actor.root, actor.bones, seat.group, entry.shoes, layout.floor);
  }
  async function mount(entry) {
    if (disposed || entry.actor) return;
    try {
      const {theme}=entry;
      const source = await request(theme.model);
      if (!source || disposed) return;
      const actor = createOpponent(source,theme,layout);
      entry.actor = actor;
      entry.y = actor.root.position.y;
      if (layout.floor) entry.shoes = texasStandingShoeProfile(source);
      fit(entry);
    } catch (error) {
      if (!disposed) console.warn('Texas opponent unavailable',entry.theme.id,error);
    }
  }
  function attachTexasDominoCharacterToSeat(seat,index,renderer) {
    seats[index] = seat;
    slowIdle = renderer?.capabilities?.maxTextureSize <= 4096;
    // Reserve a profile per possible opponent. Seat 0 can also belong
    // to an opponent before an online snapshot has been reordered.
    if (index < themes.length) {
      registrations[index] = {theme:themes[index],seat:null,actor:null,pending:null};
    }
  }
  function setPlayers(players) {
    if (disposed) return;
    let next=0;
    for (const seat of seats) {
      const player=players[seat.index];
      if (!player || player.isHuman || next>=registrations.length) continue;
      const entry=registrations[next++];
      if (entry.seat===seat) continue;
      entry.seat=seat;
      if (entry.actor) fit(entry);
      else entry.pending ??= mount(entry);
    }
    for (;next<registrations.length;next++) {
      const entry=registrations[next];
      entry.actor?.root.removeFromParent();
      entry.seat=null;
    }
  }
  function update(now,overhead) {
    if (disposed || overhead) return;
    const frame=Math.floor(now*.024);
    if (frame===lastFrame) return;
    lastFrame=frame;
    for (const {seat,actor} of registrations) {
      if (!actor || !seat) continue;
      if (slowIdle && (frame+seat.index)%2 && !(now-seat.pokerActionAt<1000)) continue;
      actor.pose(seat,now,reduced?.matches);
    }
  }
  function dispose() {
    if (disposed) return;
    disposed=true;
    releaseModel(...loaded,...registrations.map(entry=>entry.actor?.root));
    loaded.length=registrations.length=seats.length=0;
    templates.clear();
  }
  return {attachTexasDominoCharacterToSeat,setPlayers,update,refit:()=>registrations.forEach(fit),dispose};
}
