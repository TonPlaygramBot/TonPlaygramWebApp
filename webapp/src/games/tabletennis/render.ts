import { disposeOwnedDetailedActor } from '../shared/disposeOwnedDetailedActor.mjs';
import { TURI_CHARACTER_ID } from '../../config/playerCharacter.js';
import * as THREE from 'three';
import { createTableTennisPaddle } from '../shared/racketEquipment';
import { SoftwareRenderer } from './software';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadCharacter } from './assetLoader';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DETAILED_TT_ID, CASUAL_WOMAN_TT_ID, BROADBUILD_TT_ID, CASUAL_CITIZEN_TT_ID, isDetailedTTId, correctCasualWomanDepth, detailedTTProfile, createDetailedLocalLoader, dataSaverEnabled } from './detailedLocalActor.mjs';
import { buildArena, FRONT_ROW_RADIUS } from './arena';
import { buildCompetitionTable } from './competitionTable';
import { createTableBallPresentation, updateTableBallShadow } from './ballPresentation.mjs';
import { instanceCompetitionEquipment } from './equipmentInstances';
import { installTonPlayGramArena } from '../shared/tonPlayGramArena.js';
import { CHARACTERS } from './options';
import { MatchState, Seat, side, clamp, HALF_LENGTH, HALF_WIDTH, queuedReturn } from './engine';
import { RADIUS, type ReturnLab } from './returnLab';
import { drillTarget } from './career';
import {
  SCENE_SCALE,
  tableCamera,
  tableTapPoint,
  tableFingerDirection,
  tableFingerOffset
} from './camera';
import {
  bindHuman,
  firstPersonArmIndices,
  humanPose,
  applyHumanPose,
  type HumanSkeleton
} from './animation';

type Actor = {
  root: THREE.Group;
  model: THREE.Object3D | null;
  paddle: THREE.Group;
  id: string;
  rig: HumanSkeleton | null;
  yaw: number;
  lastSide: number;
  lastTime: number;
  lastX: number;
  lastZ: number;
  groundY: number;
  parts: {
    mesh: THREE.Mesh;
    full: THREE.BufferGeometry;
    arms: THREE.BufferGeometry | null;
  }[];
};
export class TableTennisRenderer {
  renderer: THREE.WebGLRenderer | SoftwareRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 70);
  stage = new THREE.Group();
  actors: Actor[] = [];
  ball: THREE.Mesh;
  shadow: THREE.Mesh;
  target: THREE.Mesh;
  landing: THREE.Mesh;
  resize: ResizeObserver;
  dead = false;
  seat: Seat = 0;
  arena: ReturnType<typeof buildArena>;
  private venue?: ReturnType<typeof installTonPlayGramArena>;
  private currentMatch?: MatchState;
  private currentLab?: ReturnLab | null;
  private detailedWanted = false;
  private detailedLoader?: ReturnType<typeof createDetailedLocalLoader>;
  private detailedInstalling=false;

  constructor(
    private host: HTMLElement,
    private report: (m: string) => void
  ) {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
    } catch {
      this.renderer = new SoftwareRenderer();
      this.report('Compatibility graphics active');
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute(
      'aria-label',
      '3D table tennis table, human players and ball'
    );
    host.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color('#16272d');
    this.scene.add(
      this.stage,
      new THREE.HemisphereLight(0xdbefff, 0x444d34, 0.9)
    );
    const light = new THREE.DirectionalLight(0xfff1df, 1.4);
    light.position.set(2, 6, 3);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, {
      left: -4,
      right: 4,
      top: 4,
      bottom: -4
    });
    light.shadow.bias = -0.001;
    this.scene.add(light);
    const fill = new THREE.DirectionalLight(0x82d5ff, 0.45);
    fill.position.set(-3, 3, -3);
    this.scene.add(fill);
    // The compatibility renderer projects triangles on the CPU, so keep
    // its small concrete room. Both renderers use the same court barriers.
    this.arena = buildArena(this.renderer instanceof SoftwareRenderer);
    this.stage.add(this.arena.root);
    if (this.renderer instanceof THREE.WebGLRenderer) {
      this.venue = installTonPlayGramArena(this.scene, this.renderer, {
        game: 'Table Tennis Royal', radius: FRONT_ROW_RADIUS, unitsPerMetre: 1, floorY: -0.01,
        readout: show => {
          const frame = this.currentMatch, lab = this.currentLab;
          if (!frame) return;
          if (lab) return show('BALLS', lab.attempts.length, 'PTS', lab.total);
          if (frame.practice) return show('DRILL', frame.practice.score, 'GOAL', frame.practice.drill.goal);
          const { games, points, server } = frame.score;
          const winner = frame.winner;
          const local = this.seat, other = 1 - local;
          if (winner !== null) {
            show(winner === local ? 'WIN' : 'YOU', games[local],
              winner === other ? 'WIN' : 'RIVAL', games[other], winner === local ? 0 : 1);
          } else {
            show('YOU', points[local], 'RIVAL', points[other], server === local ? 0 : 1);
          }
        }
      });
    }
    this.table();
    const presentation = createTableBallPresentation(this.renderer instanceof THREE.WebGLRenderer);
    this.ball = presentation.ball;
    this.shadow = presentation.shadow;
    this.stage.add(this.ball, this.shadow);
    this.target = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 48),
      new THREE.MeshBasicMaterial({
        color: '#c9ff74',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.target.rotation.x = -Math.PI / 2;
    this.landing = new THREE.Mesh(
      new THREE.CircleGeometry(.046, 24),
      new THREE.MeshBasicMaterial({ color: '#fffcec', side: THREE.DoubleSide })
    );
    this.landing.rotation.x = -Math.PI / 2;
    this.landing.visible = false;
    this.stage.add(this.target, this.landing);
    for (let i = 0; i < 2; i++) {
      const root = new THREE.Group(),
        paddle = createTableTennisPaddle();
      this.stage.add(root, paddle);
      this.actors.push({
        root,
        paddle,
        model: null,
        id: '',
        rig: null,
        yaw: 0,
        lastSide: 0,
        lastTime: 0,
        lastX: 0,
        lastZ: 0,
        groundY: 0,
        parts: []
      });
    }
    this.resize = new ResizeObserver(() => this.size());
    this.resize.observe(host);
    this.size();
  }
  private size() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    tableCamera(this.camera, w, h);
  }
  private table() {
    const equipment = buildCompetitionTable(this.renderer instanceof THREE.WebGLRenderer);
    this.stage.add(this.renderer instanceof THREE.WebGLRenderer
      ? instanceCompetitionEquipment(equipment) : equipment);
  }
  cheer() {
    this.venue?.cheer();
  }
  canOfferDetailedLocalAppearance() {
    return !this.dead && this.renderer instanceof THREE.WebGLRenderer && !dataSaverEnabled();
  }
  hasMountedDetailedOpponent(id:string){return this.hasMountedDetailedSeat(1,id);}
  hasMountedDetailedSeat(seat:Seat,id:string){
    const actor=this.actors[seat];return !this.dead&&this.detailedWanted&&isDetailedTTId(id)&&actor.id===id&&!!actor.model&&actor.rig?.detailedAthlete===true;
  }
  automaticOpponentReady(localId:string,opponentId:string){
    const local=this.actors[0],opponent=this.actors[1];
    return this.canOfferDetailedLocalAppearance()&&!this.detailedInstalling&&!this.detailedLoader&&
      local.id===localId&&!!local.model&&!!local.rig&&!local.rig.detailedAthlete&&
      opponent.id===opponentId&&!!opponent.model&&!!opponent.rig&&!opponent.rig.detailedAthlete;
  }
  // The previous automatic source must be fully retired and the ordinary AI
  // restored before the same court can acquire a new exclusive detail owner.
  async rearmRetiredAutomaticOpponent(arena:string,localId:string,opponentId:string,stillAllowed:()=>boolean){
    if(this.dead||!stillAllowed()||this.detailedInstalling||this.detailedLoader?.pending()||this.actors[0].rig?.detailedAthlete)return false;
    this.detailedWanted=false;this.detailedLoader?.cancel();
    await this.appearance(arena,[localId,opponentId],false,undefined,stillAllowed);
    const local=this.actors[0],opponent=this.actors[1];
    if(this.dead||!stillAllowed()||this.detailedInstalling||this.detailedLoader?.pending()||
       local.id!==localId||!local.model||!local.rig||local.rig.detailedAthlete||
       opponent.id!==opponentId||!opponent.model||!opponent.rig||opponent.rig.detailedAthlete)return false;
    this.detailedLoader=undefined;return true;
  }
  async appearance(arena: string, characters: string[], detailedLocal = false, onDetailedUnavailable?: () => void, stillAllowed:()=>boolean=()=>true) {
    this.arena.setTheme(arena);
    const detailedSeat = isDetailedTTId(characters[0]) ? 0 : isDetailedTTId(characters[1]) ? 1 : -1;
    const wanted = detailedLocal && detailedSeat >= 0 && this.canOfferDetailedLocalAppearance() && stillAllowed();
    if (!wanted && this.detailedWanted) this.detailedLoader?.cancel();
    this.detailedWanted = wanted;
    if (detailedSeat >= 0 && detailedLocal && !wanted) onDetailedUnavailable?.();
    await Promise.all([
      ...characters.map(async (requested, n) => {
        const a = this.actors[n];
        if (isDetailedTTId(requested) && n === detailedSeat && wanted) {
          if (a.id !== requested) await this.mountDetailedLocal(a, requested, onDetailedUnavailable, stillAllowed);
          return;
        }
        // Unknown or remote requests cannot use the newly admitted local model.
        const id = isDetailedTTId(requested) ? (n === 0 ? TURI_CHARACTER_ID : 'athlete-female') : requested;
        if (a.id === id) return;
        a.id = id;
        try {
          const template = await loadCharacter(id);
          if (this.dead || a.id !== id || !stillAllowed()) {
            if(!this.dead&&a.id===id&&!stillAllowed())a.id='';
            this.disposeObject(template);
            return;
          }
          for (const part of a.parts) {
            part.mesh.geometry = part.full;
            part.arms?.dispose();
          }
          a.parts = [];
          if (a.model) {
            a.root.remove(a.model);
            if (a.rig?.detailedAthlete) this.disposeDetailedObject(a.model);
            else this.disposeObject(a.model);
          }
          const model = clone(template);
          a.model = model;
          const box = new THREE.Box3().setFromObject(model),
            height = box.max.y - box.min.y;
          model.scale.multiplyScalar(SCENE_SCALE.playerHeight / height);
          model.position.y = (-box.min.y * SCENE_SCALE.playerHeight) / height;
          model.updateMatrixWorld(true);
          const option = CHARACTERS.find((c) => c.id === id) || CHARACTERS[1];
          model.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
              m.renderOrder = n === 1 ? -3 : 1;
              const mats = Array.isArray(m.material)
                ? m.material
                : [m.material];
              m.material = mats.map((original) => {
                const mat = (original as THREE.MeshStandardMaterial).clone();
                if (id !== TURI_CHARACTER_ID) mat.roughness = 0.82;
                return mat;
              });
              if (
                !Array.isArray((o as THREE.Mesh).material) ||
                m.material.length === 1
              )
                m.material = m.material[0];
              // Vertex regions turn the CC0 base mesh into an opaque sports kit.
              if (
                id !== TURI_CHARACTER_ID &&
                id !== 'chess-human' &&
                mats.some((mat) => mat.name.includes('Superhero')) &&
                m.geometry.attributes.position
              ) {
                m.geometry = m.geometry.clone();
                if ((m as THREE.SkinnedMesh).isSkinnedMesh)
                  (m as THREE.SkinnedMesh).skeleton.update();
                const pos = m.geometry.attributes.position,
                  col = new Float32Array(pos.count * 3),
                  skin = new THREE.Color(
                    id.includes('gold')
                      ? '#b98059'
                      : id.includes('violet')
                        ? '#a56846'
                        : '#d7a17c'
                  ),
                  kit = new THREE.Color(option.color),
                  shorts = new THREE.Color('#182b3a'),
                  shoes = new THREE.Color('#ececd9');
                for (let i = 0; i < pos.count; i++) {
                  const point = new THREE.Vector3().fromBufferAttribute(pos, i);
                  if ((m as THREE.SkinnedMesh).isSkinnedMesh)
                    (m as THREE.SkinnedMesh).applyBoneTransform(i, point);
                  point.applyMatrix4(m.matrixWorld);
                  const x = point.x,
                    y = point.y;
                  const c =
                    y < 0.1
                      ? shoes
                      : y > 0.69 && y < 1.0
                        ? shorts
                        : y >= 1 && y < 1.48 && Math.abs(x) < 0.41
                          ? kit
                          : skin;
                  c.toArray(col, i * 3);
                }
                m.geometry.setAttribute(
                  'color',
                  new THREE.BufferAttribute(col, 3)
                );
                const material = new THREE.MeshStandardMaterial({
                  vertexColors: true,
                  roughness: 0.78
                });
                m.material = material;
              }
            }
          });
          a.root.add(model);
          a.root.updateWorldMatrix(true, true);
          a.rig = bindHuman(model);
          a.groundY = model.position.y;
          // Reuse the real skinned hands in first person. Crop torso/head triangles,
          // preserving each character's skin, fingers and existing arm deformation.
          model.traverse((o) => {
            const mesh = o as THREE.SkinnedMesh;
            if (!mesh.isMesh) return;
            const full = mesh.geometry;
            const indices = mesh.isSkinnedMesh ? firstPersonArmIndices(mesh) : [];
            const arms = indices.length ? full.clone() : null;
            if (arms) {
              arms.setIndex(indices);
              arms.clearGroups();
            }
            a.parts.push({ mesh, full, arms });
          });
        } catch {
          if (!this.dead)
            this.report('Character could not load. Choose another player.');
        }
      })
    ]);
  }
  // Optional actor is prepared completely off the current model. It is not a
  // gameplay entity, and its geometry/materials/active morphs are not repainted.
  private async mountDetailedLocal(a: Actor, id:string, onUnavailable?: () => void, stillAllowed:()=>boolean=()=>true) {
    if(this.detailedInstalling||!stillAllowed())return;
    this.detailedInstalling=true;
    try{
    const profile=detailedTTProfile(id);if(!profile){onUnavailable?.();return;}
    a.id = id; // invalidate a stale regular asset load
    const loader = this.detailedLoader ??= createDetailedLocalLoader({
      parse: async bytes => (await new GLTFLoader().parseAsync(bytes, '')).scene,
      discard: model => this.disposeDetailedObject(model)
    });
    const model = await loader.load({manualOptIn:true, solo:true, saver:dataSaverEnabled(),id});
    if (this.dead || !this.detailedWanted || a.id !== id || !stillAllowed()) {
      if (model) this.disposeDetailedObject(model);
      return;
    }
    let parts: Actor['parts'] = [];
    try {
      if (!model) throw Error('Detailed player unavailable');
      if(id===CASUAL_WOMAN_TT_ID&&!correctCasualWomanDepth(model))throw Error('Detailed player material receipt mismatch');
      const box = new THREE.Box3().setFromObject(model);
      const height = box.max.y - box.min.y;
      if (!Number.isFinite(height) || height <= 0) throw Error('Detailed player scale');
      model.scale.multiplyScalar(SCENE_SCALE.playerHeight / height);
      model.position.y = -box.min.y * SCENE_SCALE.playerHeight / height;
      model.visible = false;
      a.root.add(model); // synchronous preparation; current actor still visible
      a.root.updateWorldMatrix(true, true);
      // The held-ball IK is computed in body space, so the same measured
      // palm offset applies on either side of the table.
      const opponentServeFit=id===DETAILED_TT_ID||id===BROADBUILD_TT_ID||id===CASUAL_CITIZEN_TT_ID;
      const rig = bindHuman(model, true, profile.fit, id === CASUAL_WOMAN_TT_ID, opponentServeFit);
      if (!rig.right || !rig.left || !rig.grip || !rig.stance || !rig.detailedSoles || ((id === CASUAL_WOMAN_TT_ID || opponentServeFit) && !rig.femaleFreeArm)) throw Error('Detailed player pose not available');
      model.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.frustumCulled = false; mesh.renderOrder = 1;
        const full = mesh.geometry;
        const indices = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? firstPersonArmIndices(mesh as THREE.SkinnedMesh) : [];
        const arms = indices.length ? full.clone() : null;
        if (arms) {arms.setIndex(indices); arms.clearGroups();}
        parts.push({mesh, full, arms});
      });
      if (!parts.some(part => part.arms)) throw Error('Detailed player first person arms unavailable');
      for(const part of a.parts) {part.mesh.geometry = part.full; part.arms?.dispose();}
      if (a.model) {
        a.root.remove(a.model);
        if(a.rig?.detailedAthlete) this.disposeDetailedObject(a.model);
        else this.disposeObject(a.model);
      }
      a.model = model; a.rig = rig; a.groundY = model.position.y;
      a.parts = parts; parts = [];
      model.visible = true;
    } catch {
      for(const part of parts) part.arms?.dispose();
      if(model){model.removeFromParent(); this.disposeDetailedObject(model);}
      a.id = ''; // let existing Turi fallback flow run on the next appearance
      loader.cancel();
      this.detailedWanted = false;
      onUnavailable?.();
      this.report('High detail player unavailable. Returning to Turi.');
    }
    }finally{this.detailedInstalling=false;}
  }
  draw(s: MatchState, seat: Seat, playing: boolean, lab?: ReturnLab | null, paused = false) {
    if (this.dead || (paused && this.detailedInstalling)) return;
    this.seat = seat;
    this.currentMatch = s;
    this.currentLab = lab;
    this.stage.rotation.y = side(seat, s) < 0 ? Math.PI : 0;
    this.stage.updateWorldMatrix(true, false);
    const localPlayer = this.stage.localToWorld(
      new THREE.Vector3(s.players[seat].x, 0, s.players[seat].z)
    );
    tableCamera(
      this.camera,
      this.host.clientWidth || 390,
      this.host.clientHeight || 750,
      { x: localPlayer.x, z: localPlayer.z }
    );
    this.ball.position.set(s.ball.x, s.ball.y, s.ball.z);
    updateTableBallShadow(this.shadow, s.ball);
    const practice = s.practice;
    this.target.visible = Boolean(
      playing && practice?.drill.kind === 'target' && s.phase !== 'over'
    );
    // Use the existing court-space dot for a placed return; it follows
    // the local end change and disappears at contact. Preserve lab grading.
    const landing = lab ? lab.landing : playing && queuedReturn(s, seat)?.target;
    this.landing.visible = Boolean(landing);
    if (landing) this.landing.position.set(landing.x, .768, landing.z);
    if (playing && lab && !lab.menu) {
      const { ring } = lab.feed;
      this.target.visible = true;
      this.target.position.set(ring.x, .765, ring.z);
      this.target.scale.set(RADIUS, RADIUS, 1);
    } else if (this.target.visible && practice) {
      const zone = drillTarget(practice.drill, practice.score);
      const end = side(seat, s);
      this.target.position.set(
        zone.x * HALF_WIDTH * end,
        0.765,
        -zone.depth * HALF_LENGTH * end
      );
      this.target.scale.set(
        zone.radiusX * HALF_WIDTH,
        zone.radiusDepth * HALF_LENGTH,
        1
      );
    }
    this.actors.forEach((a, n) => {
      a.root.visible = true;
      for (const part of a.parts) {
        part.mesh.visible = n !== seat || Boolean(part.arms);
        part.mesh.geometry = n === seat && part.arms ? part.arms : part.full;
      }
      const p = s.players[n],
        sign = side(n as Seat, s),
        dt = clamp(s.time - a.lastTime, 0, 0.1);
      const speed = dt > 0 ? Math.hypot(p.x - a.lastX, p.z - a.lastZ) / dt : 0;
      const baseYaw = sign > 0 ? Math.PI : 0;
      if (a.lastSide !== sign || s.time < a.lastTime) {
        a.yaw = baseYaw;
        a.lastSide = sign;
      }
      let target = Math.atan2(s.ball.x - p.x, s.ball.z - p.z);
      let turn =
        THREE.MathUtils.euclideanModulo(
          target - baseYaw + Math.PI,
          Math.PI * 2
        ) - Math.PI;
      target = baseYaw + clamp(turn, -0.65, 0.65);
      turn =
        THREE.MathUtils.euclideanModulo(target - a.yaw + Math.PI, Math.PI * 2) -
        Math.PI;
      a.yaw += turn * (1 - Math.exp(-10 * dt));
      a.root.position.set(p.x, 0, p.z);
      a.root.rotation.y = a.yaw;
      if (a.model && a.rig?.detailedAthlete) {
        a.model.position.y = a.groundY;
        a.model.rotation.x = 0; // detailed leg fit owns planted shoe contacts
      } else if (a.model) {
        a.model.position.y =
          a.groundY +
          Math.max(0, Math.sin(s.time * 15)) * 0.014 * clamp(speed / 2, 0, 1);
        a.model.rotation.x = 0.025 * clamp(speed / 2, 0, 1);
      }
      a.paddle.visible = !!a.rig;
      if (a.rig)
        applyHumanPose(
          a.rig,
          humanPose(s, n as Seat, a.yaw),
          this.stage,
          a.root,
          a.paddle
        );
      a.lastTime = s.time;
      a.lastX = p.x;
      a.lastZ = p.z;
    });
    this.renderer.render(this.scene, this.camera);
  }
  shotDirection(dx: number, dy: number, s: MatchState) {
    return tableFingerDirection(this.camera, this.stage, s.ball, dx, dy);
  }
  tapPoint(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return tableTapPoint(
      this.camera,
      this.stage,
      new THREE.Vector2(
        (2 * (clientX - rect.left)) / rect.width - 1,
        1 - (2 * (clientY - rect.top)) / rect.height
      )
    );
  }
  moveOffset(s: MatchState, seat: Seat, dx: number, dy: number) {
    return tableFingerOffset(
      this.camera,
      this.stage,
      { ...s.players[seat], y: 0 },
      dx,
      dy,
      this.host.clientWidth,
      this.host.clientHeight
    );
  }
  private disposeDetailedObject(root: THREE.Object3D) {
    disposeOwnedDetailedActor(root);
  }
  private disposeObject(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m instanceof THREE.InstancedMesh) m.dispose();
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mat))
          if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
  }
  dispose() {
    this.dead = true;
    this.detailedWanted = false;
    this.detailedLoader?.cancel();
    this.resize.disconnect();
    for (const actor of this.actors)
      for (const part of actor.parts) {
        part.mesh.geometry = part.full;
        part.arms?.dispose();
      }
    // Dispose detailed bone textures exactly once before ordinary scene cleanup.
    for(const actor of this.actors) if(actor.rig?.detailedAthlete && actor.model) {
      actor.model.removeFromParent(); this.disposeDetailedObject(actor.model);
    }
    this.venue?.dispose();
    this.currentMatch = undefined;
    this.currentLab = undefined;
    this.disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
