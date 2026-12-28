import * as THREE from 'three';
import { finishCitizenSurfaces } from '../shared/tableHumanSurfaces.mjs';
import { racketArms } from './racketArms';
import { createTennisRacket } from '../shared/racketEquipment';
import { BULL, OUTER, type ServeChallenge } from './serveChallenge';
import type { RallyPlayback } from './replay';
import { incomingBounce, placementGuide, shotContactAnchor, shotReleaseContactAnchor } from './courtRead';
import type { Input } from './engine';
import { SoftwareRenderer } from './software';
import { athleteUrl, loadAthlete } from './assetLoader';
import { dressAthlete, bindTuriAthlete, poseAthlete, disposeAthlete, holdOffset } from './athlete';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createDetailedTennisLoader, discardDetailedTennisModel, detailedTennisProfile, DETAILED_TENNIS_ID, CASUAL_WOMAN_TENNIS_ID, dataSaverEnabled } from './detailedLocalActor.mjs';
import { correctCasualWomanDepth } from '../shared/casualWomanMaterialDepth.mjs';
import {loadTennisMappedRig} from './mappedRig.mjs';
import { buildStadium, courtTexture } from './stadium';
import { createHardSurroundDetailJob } from './hardSurroundDetail';
import { installCourtBaselineFinish } from './courtBaselineFinish';
import {
  BALL_RADIUS,
  HALF_WIDTH,
  HALF_LENGTH,
  MatchState,
  Seat,
  Surface,
  side,
  reviewActive,
  CONTACT_RADIUS
} from './engine';
import { reviewBall, CENTRE_LINE_HALF } from '../../../../shared/tennis/court';
import { BallProjection, playerCamera, fingerDirection, swipeProjectionAnchor, tapPlacement, type CameraView } from './camera';
import { drillTarget } from './career';
import { BallVisualMotion, visibleBallFloor } from './ballVisualMotion';
import { placeHeldServeBall } from './heldServeBall';
import { createTennisBall } from './ballFelt';
import { createTennisNetWeave } from './netWeave';

export const decode = (data: string) =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
type Actor = {
  root: THREE.Group;
  model: THREE.Group | null;
  rig: ReturnType<typeof dressAthlete> | null;
  arms?: ReturnType<typeof racketArms>;
  stride: number;
  lastX: number;
  lastZ: number;
  across: number;
  ahead: number;
  marker: THREE.Mesh;
  asset: string;
} & ReturnType<typeof createTennisRacket>;
export class TennisRenderer {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(39, 1, 0.1, 160);
  cameraView: CameraView = 'close';
  private snapCamera = true;
  private detailedLoader?:ReturnType<typeof createDetailedTennisLoader>;
  private detailedEpoch=0;
  private detailedInstalling=false;
  private detailedOriginal?:{actor:Actor;arms: Actor['arms'];model:THREE.Group;rig:NonNullable<Actor['rig']>;asset:string};
  onDetailedAppearanceReadinessChange?:()=>void;
  renderer: THREE.WebGLRenderer | SoftwareRenderer;
  root = new THREE.Group();
  clock = 0;
  actors: Actor[] = [];
  ball: THREE.Mesh;
  ballShadow: THREE.Mesh;
  trail: THREE.Mesh[] = [];
  court: THREE.Mesh;
  surround: THREE.Mesh;
  stadium: ReturnType<typeof buildStadium>;
  surface: Surface | null = null;
  private courtFinish?: ReturnType<typeof installCourtBaselineFinish>;
  private hardSurroundDetail: THREE.Texture | null = null;
  private hardSurroundCancel?: () => void;
  private hardSurroundEpoch = 0;
  surfaceMaps = new Map<
    Surface,
    [THREE.Texture | null, THREE.Texture | null]
  >();
  resize: ResizeObserver;
  ready: Promise<void>;
  guides = true;
  intent: Input | null = null;
  private readonly reducedMotion = typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly landing = this.guide('Incoming bounce',0x73faff);
  private readonly aim = this.guide('Your placement',0xe8ff56);
  private readonly renderPosition = new THREE.Vector3();
  private readonly ballMotion = new BallVisualMotion();
  private readonly viewport = new THREE.Vector2(1, 1);
  private readonly ballProjection = new BallProjection();
  private readonly ballEdge = document.createElement('span');
  private practiceBull?: THREE.Mesh;
  private placeServeTarget(run:ServeChallenge) {
    if (!this.practiceBull) {
      const bull = new THREE.Mesh(
        new THREE.CircleGeometry(BULL / OUTER, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd25b, depthWrite:false })
      );
      bull.position.z = .009;
      bull.renderOrder = 1;
      this.target.add(bull);
      this.practiceBull = bull;
    }
    this.practiceBull.visible = true;
    this.target.visible = true;
    this.target.position.set(run.target.x,.052,run.target.z);
    this.target.scale.set(OUTER,OUTER,1);
    const marker = run.feedback ? run.feedback.mark : run.aim;
    this.aim.visible = !!marker;
    if (marker) {
      this.aim.position.set(marker.x,.086,marker.z);
      this.aim.material.color.setHex(!run.feedback ? 0xffffff :
        run.feedback.points >= 50 ? 0xe3ff37 : run.feedback.points ? 0x7cffff : 0xff7360);
    }
  }

  private replayTrack?: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  /** One reusable buffer for the current shot. No trajectory is drawn ahead
   * of the recorded ball and a new stroke never joins the previous one. */
  private traceReplay(replay?: RallyPlayback) {
    if (!replay || replay.state.phase === 'toss') {
      if (this.replayTrack) this.replayTrack.visible = false;
      return;
    }
    if (!this.replayTrack) {
      const geometry = new THREE.BufferGeometry();
      const positions = new THREE.BufferAttribute(new Float32Array(3 * 64), 3);
      geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
      const material = new THREE.LineBasicMaterial({transparent:true, opacity:.86, depthWrite:false});
      this.replayTrack = new THREE.Line(geometry,material);
      this.replayTrack.frustumCulled = false;
      this.replayTrack.name = 'Recorded stroke';
      this.root.add(this.replayTrack);
    }
    const line = this.replayTrack;
    const b = replay.state.ball;
    line.material.color.setHex(b.last === this.seat ? 0xe2ff62 : 0x76ffff);
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0,b.x,b.y,b.z);
    let n = 1;
    for (let i = replay.index; i >= 0 && n < pos.count; i--) {
      const sample = replay.clip.frames[i];
      if (sample.rally !== replay.state.rally) break;
      pos.setXYZ(n++,sample.ball.x,sample.ball.y,sample.ball.z);
    }
    line.geometry.setDrawRange(0,n);
    pos.needsUpdate = true;
    line.visible = n > 1;
  }

  private guide(name:string,color:number) {
    const mat = new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95,depthWrite:false});
    const ring = new THREE.Mesh(new THREE.RingGeometry(.39,.46,36),mat);
    ring.name=name;
    ring.rotation.x=-Math.PI/2;
    ring.renderOrder=2;
    const centre=new THREE.Mesh(new THREE.CircleGeometry(.077,12),mat);
    centre.renderOrder=2;
    ring.add(centre);
    ring.visible=false;
    return ring;
  }

  private updateGuides(s:MatchState) {
    const bounce=this.guides && incomingBounce(s,this.seat);
    this.landing.visible=!!bounce;
    if(bounce){
      this.landing.position.set(bounce.x,.065,bounce.z);
      const radius=this.reducedMotion ? 1 : .7+Math.min(1,bounce.seconds)*.92;
      this.landing.scale.setScalar(radius);
    }
    const aim=this.guides && placementGuide(s,this.seat,this.intent);
    this.aim.visible=!!aim;
    if(aim){
      this.aim.position.set(aim.x,.075,aim.z);
      this.aim.material.color.setHex(aim.inside?0xe8ff56:0xff754a);
    }
  }
  serviceBox = new THREE.Mesh(
    new THREE.PlaneGeometry(4.06, 6.32),
    new THREE.MeshBasicMaterial({
      color: 0xdfff4f,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    })
  );
  target = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb52e, transparent: true, opacity: 0.52, depthWrite: false })
  );
  disposed = false;
  loadError = '';
  reviewing = false;
  reviewMark = new THREE.Mesh(
    new THREE.CircleGeometry(CONTACT_RADIUS, 40),
    new THREE.MeshBasicMaterial({
      color: 0xdfff4f,
      depthTest: false,
      transparent: true,
      opacity: 0.8
    })
  );
  reviewPath = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xf9f4d9,
      transparent: true,
      opacity: 0.42
    })
  );
  constructor(
    public mount: HTMLElement,
    public seat: Seat = 0,
    public quality = 'high'
  ) {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
    } catch {
      this.renderer = new SoftwareRenderer();
    }
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio || 1, quality === 'low' ? 1 : 1.65)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Tennis court. Tap the far court to place a shot, or swipe for power.'
    );
    this.renderer.domElement.style.cssText =
      'display:block;width:100%;height:100%;touch-action:none';
    mount.appendChild(this.renderer.domElement);
    this.ballEdge.className = 'tr-ball-edge';
    this.ballEdge.setAttribute('aria-hidden', 'true');
    this.ballEdge.hidden = true;
    mount.appendChild(this.ballEdge);
    this.scene.background = new THREE.Color(0x43578c);
    this.scene.fog = new THREE.Fog(0x43578c, 58, 120);
    this.scene.add(this.root);
    this.serviceBox.rotation.x = -Math.PI / 2;
    this.serviceBox.visible = false;
    this.root.add(this.serviceBox,this.landing,this.aim);
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(this.serviceBox.geometry),
      new THREE.LineBasicMaterial({color:0xddff4a,transparent:true,opacity:.92})
    );
    outline.renderOrder=1;
    this.serviceBox.add(outline);
    this.target.rotation.x = -Math.PI / 2;
    this.target.visible = false;
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.91, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffedba })
    );
    rim.position.z = 0.005;
    this.target.add(rim);
    this.root.add(this.target);
    this.reviewMark.rotation.x = -Math.PI / 2;
    this.reviewMark.renderOrder = 10;
    this.reviewMark.visible = false;
    this.reviewPath.visible = false;
    this.root.add(this.reviewMark, this.reviewPath);
    this.scene.add(new THREE.HemisphereLight(0xd8eaff, 0x8196bd, 1.48));
    const sun = new THREE.DirectionalLight(0xfff5e2, 2.24);
    sun.position.set(-13, 20, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    const cool = new THREE.DirectionalLight(0x95cfff, 1.25);
    cool.position.set(10, 8, -15);
    this.scene.add(cool);
    const box = (
      w: number,
      h: number,
      d: number,
      color: number,
      x: number,
      y: number,
      z: number
    ) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.85 })
      );
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    this.surround = box(23, 0.22, 38, 0xffffff, 0, -0.099, 0);
    this.court = box(10.97, 0.03, 23.77, 0xffffff, 0, 0, 0);
    if(this.renderer instanceof THREE.WebGLRenderer)
      this.courtFinish=installCourtBaselineFinish(this.court.material as THREE.MeshStandardMaterial);
    this.setSurface('hard');
    this.surround.renderOrder = -100;
    this.court.renderOrder = -99;
    const line = (x: number, z: number, w: number, d: number) => {
      const m = box(w, 0.012, d, 0xf4f4df, x, 0.024, z);
      m.renderOrder = -98;
      return m;
    };
    for (const x of [-5.461, -4.091, 4.091, 5.461]) line(x, 0, 0.048, 23.82);
    for (const z of [-11.8575, 11.8575]) line(0, z, 10.97, 0.055);
    for (const z of [-6.3775, 6.3775]) line(0, z, 8.23, 0.045);
    line(0, 0, CENTRE_LINE_HALF * 2, 12.8);
    line(0, 11.835, 0.05, 0.1);
    line(0, -11.835, 0.05, 0.1);
    for (const x of [-5.65, 5.65]) {
      const p = box(0.12, 1.14, 0.12, 0x152129, x, 0.57, 0);
      p.castShadow = true;
    }
    this.root.add(createTennisNetWeave(this.renderer instanceof THREE.WebGLRenderer));
    const tape = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.65, 1.05, 0),
      new THREE.Vector3(0, 0.93, 0),
      new THREE.Vector3(5.65, 1.05, 0)
    ]);
    this.root.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(tape, 20, 0.035, 5, false),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      )
    );
    this.stadium = buildStadium(
      this.root,
      quality === 'low' || this.renderer instanceof SoftwareRenderer
    );
    const centreStrap = box(0.045, 0.91, 0.05, 0xf3f1df, 0, 0.46, 0.008);
    centreStrap.castShadow = true;
    this.ball = createTennisBall();
    this.root.add(this.ball);
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({
        color: 0x061e2a,
        transparent: true,
        opacity: 0.5,
        depthWrite: false
      })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.035;
    this.root.add(this.ballShadow);
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 6),
        new THREE.MeshBasicMaterial({
          color: 0xdbff45,
          transparent: true,
          opacity: (1 - i / 6) * 0.35,
          depthWrite: false
        })
      );
      this.root.add(t);
      this.trail.push(t);
    }
    this.ready = Promise.all(
      ([0, 1] as Seat[]).map((seat) => this.createActor(seat))
    ).then(() => {});
    this.resize = new ResizeObserver(() => this.resizeToFit());
    this.resize.observe(mount);
    this.resizeToFit();
  }
  setQuality(quality: 'low' | 'high') {
    const previousQuality=this.quality;
    if(quality==='low')this.clearDetailedLocalAppearance();
    this.quality = quality;
    this.syncHardSurroundDetail();
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio || 1, quality === 'low' ? 1 : 1.65)
    );
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach((material) => {
          material.needsUpdate = true;
        });
      }
    });
    this.renderer.setSize(
      this.mount.clientWidth,
      this.mount.clientHeight,
      false
    );
    if(previousQuality!==quality)this.onDetailedAppearanceReadinessChange?.();
  }
  resizeToFit() {
    const w = this.mount.clientWidth,
      h = this.mount.clientHeight;
    if (!w || !h) return;
    this.viewport.set(w, h);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // ResizeObserver runs after the frame. setSize clears the canvas, so
    // present the last pose again without stepping simulation or audio.
    if (this.clock > 0 && !this.disposed) this.renderer.render(this.scene,this.camera);
  }
  setCameraView(view: CameraView) {
    this.cameraView = view;
    this.snapCamera = true;
  }
  shotDirection(dx: number, dy: number, s: MatchState, release=false) {
    if(Math.hypot(dx,dy)<.001)return null;
    const p=this.actors[this.seat]?.root.position??s.players[this.seat];
    const contact=release?shotReleaseContactAnchor(s,this.seat):shotContactAnchor(s,this.seat);
    const anchor=swipeProjectionAnchor(this.camera,this.cameraView,this.seat,p,contact);
    return fingerDirection(this.camera,anchor,dx,dy);
  }

  placementAt(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return tapPlacement(
      this.camera,
      this.seat,
      (clientX - rect.left) / rect.width,
      (clientY - rect.top) / rect.height,
      this.target.visible ? this.target.position.y : 0
    );
  }

  private canUseHardSurroundDetail() {
    const memory = typeof navigator !== 'undefined'
      ? Number((navigator as Navigator & {deviceMemory?: number}).deviceMemory) : 0;
    return !this.disposed && this.surface === 'hard' && this.quality === 'high' &&
      this.renderer instanceof THREE.WebGLRenderer &&
      this.renderer.capabilities.maxTextureSize >= 1024 &&
      Number.isFinite(memory) && memory >= 4 && !dataSaverEnabled();
  }

  private syncHardSurroundDetail() {
    const material = this.surround.material as THREE.MeshStandardMaterial;
    if (!this.canUseHardSurroundDetail()) {
      this.hardSurroundEpoch++;
      this.hardSurroundCancel?.();
      this.hardSurroundCancel = undefined;
      if (this.hardSurroundDetail) {
        if (material.map === this.hardSurroundDetail) {
          material.map = this.surfaceMaps.get('hard')?.[1] ?? null;
          material.needsUpdate = true;
        }
        this.hardSurroundDetail.dispose();
        this.hardSurroundDetail = null;
      }
      return;
    }
    if (this.hardSurroundDetail || this.hardSurroundCancel) return;
    const epoch = ++this.hardSurroundEpoch;
    // Keep the original complete 512px surface throughout generation.
    // Native 1K drawing yields between bounded idle slices; dispose any
    // stale result rather than attaching a map after a mode/quality change.
    this.hardSurroundCancel = createHardSurroundDetailJob(detail => {
      if (epoch !== this.hardSurroundEpoch) { detail?.dispose(); return; }
      this.hardSurroundCancel = undefined;
      if (!detail) return;
      if (!this.canUseHardSurroundDetail()) { detail.dispose(); return; }
      this.hardSurroundDetail = detail;
      material.map = detail;
      material.needsUpdate = true;
    });
  }

  setSurface(surface: Surface) {
    if (this.surface === surface) return;
    this.surface = surface;
    this.courtFinish?.select(surface);
    let maps = this.surfaceMaps.get(surface);
    if (!maps) {
      maps = [courtTexture(surface, false, !this.courtFinish), courtTexture(surface, true)];
      this.surfaceMaps.set(surface, maps);
    }
    [this.court, this.surround].forEach((mesh, i) => {
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.color.setHex(0xffffff);
      material.map = maps![i];
      material.roughness = surface === 'hard' ? 0.91 : 1;
      material.needsUpdate = true;
    });
    this.syncHardSurroundDetail();
  }
  async createActor(seat: Seat) {
    const group = new THREE.Group();
    group.rotation.y = seat === 0 ? Math.PI : 0;
    this.root.add(group);
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.49, 0.515, 48, 1, Math.PI*.12, Math.PI*.76),
      new THREE.MeshBasicMaterial({
        color: seat === this.seat ? 0xddff47 : 0xff8772,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.05;
    group.add(marker);
    const actor: Actor = {
      root: group,
      model: null,
      rig: null,
      stride: 0,
      lastX: 0,
      lastZ: 0,
      across: 0,
      ahead: 0,
      marker,
      ...createTennisRacket(seat === this.seat ? 0xdcff47 : 0xff8168),
      asset: ''
    };
    this.actors[seat] = actor;
    group.add(actor.racket);
    await this.loadActorModel(actor, seat);
  }
  setLocalSeat(seat: Seat) {
    if (seat === this.seat) return;
    this.clearDetailedLocalAppearance();
    // The online assignment arrives after loading the court. Move Turi's
    // already decoded rig across the net instead of loading the GLB again.
    const previous = this.actors[this.seat], local = this.actors[seat];
    if (previous?.model && previous.rig && local &&
        previous.asset === athleteUrl(seat, seat)) {
      if (local.model) {
        local.arms?.dispose();
        local.root.remove(local.model);
        disposeAthlete(local.model);
      }
      local.root.add(previous.model);
      local.model = previous.model;
      local.arms = previous.arms;
      previous.arms = undefined;
      local.rig = previous.rig;
      local.rig.contact = undefined;
      local.asset = previous.asset;
      previous.asset = '';
      previous.model = previous.rig = null;
    }
    this.seat = seat;
    this.snapCamera = true;
    this.actors.forEach((actor, n) => {
      actor.hoop.color.setHex(n === seat ? 0xdcff47 : 0xff8168);
      (actor.marker.material as THREE.MeshBasicMaterial).color.setHex(
        n === seat ? 0xddff47 : 0xff8772
      );
      void this.loadActorModel(actor, n as Seat);
    });
    this.onDetailedAppearanceReadinessChange?.();
  }
  // A private one-source reservation, available only after an explicit
  // local exhibition choice for either seat. Keep the original actor detached
  // for immediate restoration; never mount two people in the same seat.
  async selectDetailedLocalAppearance(manualOptIn:boolean, solo:boolean, saver:boolean, stillAllowed:()=>boolean, id:string=DETAILED_TENNIS_ID, target:'player'|'opponent'='player') {
    if(target!=='player'&&target!=='opponent')return false;
    const actorSeat:Seat=target==='opponent'?1:this.seat;
    const allowed=()=>!this.disposed&&this.seat===0&&this.quality!=='low'&&
      !(this.renderer instanceof SoftwareRenderer)&&!dataSaverEnabled()&&manualOptIn&&solo&&!saver&&stillAllowed();
    const profile=detailedTennisProfile(id);
    if(!profile||this.detailedInstalling||this.detailedLocalAppearanceAvailability(saver,target)!=='ready'||!allowed())return false;
    const actor=this.actors[actorSeat];
    const original=actor?.model, originalRig=actor?.rig, originalAsset=actor?.asset;
    if(!original||!originalRig||originalAsset!==athleteUrl(actorSeat,this.seat))return false;
    this.detailedInstalling=true;
    try{
    const epoch=this.detailedEpoch;
    const loader=createDetailedTennisLoader({
      parse:async bytes=>(await new GLTFLoader().parseAsync(bytes,'')).scene,
      discard:discardDetailedTennisModel
    });
    this.detailedLoader=loader;
    const model=await loader.load({manualOptIn,solo,saver,id:profile.id});
    if(!model)return false;
    if(epoch!==this.detailedEpoch||!allowed()||actor.model!==original||actor.rig!==originalRig||actor.asset!==originalAsset||
       !(model instanceof THREE.Group)){
      discardDetailedTennisModel(model);loader.cancel();return false;
    }
    // Resolve the opt-in exact profile before scaling/posing. The existing
    // detailed actor remains on its proven legacy binding if this optional
    // receipt cannot be verified. Recheck scene ownership after the lazy load.
    const mapped=await loadTennisMappedRig(model,profile);
    if(epoch!==this.detailedEpoch||!allowed()||actor.model!==original||actor.rig!==originalRig||actor.asset!==originalAsset){
      discardDetailedTennisModel(model);loader.cancel();return false;
    }
    let rig:ReturnType<typeof bindTuriAthlete>;
    try{
      if(id===CASUAL_WOMAN_TENNIS_ID&&!correctCasualWomanDepth(model))throw Error('Detailed player material receipt mismatch');
      finishCitizenSurfaces(model);
      rig=bindTuriAthlete(model,profile.fit,mapped);
      if(!rig.grip||!rig.boots||!rig.soles?.l.length||!rig.soles?.r.length)throw Error('Detailed tennis pose unavailable');
    }catch{
      discardDetailedTennisModel(model);loader.cancel();return false;
    }
    // No await between validating ownership, detaching the fallback, and
    // installing the candidate, so the render loop cannot see both.
    this.detailedOriginal={actor,arms:actor.arms,model:original,rig:originalRig,asset:originalAsset};
    actor.arms = target === 'player' ? racketArms(model) : undefined;
    actor.root.remove(original);
    actor.root.add(model);
    actor.model=model;actor.rig=rig;actor.asset=profile.id;
    return true;
    }finally{this.detailedInstalling=false;}
  }
  clearDetailedLocalAppearance(){
    this.detailedEpoch++;
    this.detailedLoader?.cancel();
    const previous=this.detailedOriginal;
    this.detailedOriginal=undefined;
    if(previous){
      const {actor,model,rig,asset}=previous;
      actor.arms?.dispose();
      actor.arms = previous.arms;
      if(actor.model&&actor.model!==model)discardDetailedTennisModel(actor.model);
      actor.root.add(model);actor.model=model;actor.rig=rig;actor.asset=asset;
      rig.contact=undefined;
    }
    return !!this.detailedLoader;
  }

  // Only a previously automatic detail source may be retired by the host.
  // No second source begins until the original seat is restored and all
  // pending/installation work on the old owner has completed.
  rearmRetiredAutomaticOpponent(){
    if(this.disposed||this.seat!==0||this.detailedInstalling||this.detailedLoader?.pending())return false;
    if(this.detailedOriginal&&this.detailedOriginal.actor!==this.actors[1])return false;
    this.clearDetailedLocalAppearance();
    const actor=this.actors[1];
    if(this.detailedOriginal||this.detailedInstalling||this.detailedLoader?.pending()||
       !actor?.model||!actor.rig||actor.asset!==athleteUrl(1,this.seat))return false;
    this.detailedLoader=undefined;
    return true;
  }

  detailedLocalAppearanceAvailability(saver=false,target:'player'|'opponent'='player'){
    if(this.disposed||this.seat!==0||(target!=='player'&&target!=='opponent'))return 'unavailable';
    if(this.renderer instanceof SoftwareRenderer)return 'graphics';
    if(this.quality==='low'||saver||dataSaverEnabled())return 'saver';
    if(this.detailedLoader)return 'used';
    const actorSeat:Seat=target==='opponent'?1:this.seat;
    const actor=this.actors[actorSeat];
    if(actor?.model&&actor.rig&&actor.asset===athleteUrl(actorSeat,this.seat))return 'ready';
    return this.loadError?'unavailable':'loading';
  }

  private async loadActorModel(actor: Actor, seat: Seat) {
    const localSeat = this.seat;
    const asset = athleteUrl(seat, localSeat);
    if (actor.asset === asset) return;
    actor.asset = asset;
    try {
      const { model, authored } = await loadAthlete(asset);
      if (this.disposed || actor.asset !== asset) {
        disposeAthlete(model);
        return;
      }
      const rig = dressAthlete(model, seat, authored);
      if (actor.model) {
        actor.arms?.dispose();
        actor.root.remove(actor.model);
        disposeAthlete(actor.model);
      }
      actor.arms = authored && this.renderer instanceof THREE.WebGLRenderer ? racketArms(model) : undefined;
      actor.rig = rig;
      actor.root.add(model);
      actor.model = model;
      this.onDetailedAppearanceReadinessChange?.();
    } catch (e) {
      if (this.disposed || actor.asset !== asset) return;
      actor.asset = '';
      this.loadError = 'Player model could not load. Reload to retry.';
      this.onDetailedAppearanceReadinessChange?.();
      console.error(e);
    }
  }
  draw(s: MatchState, dt: number, smooth = false, replay?: RallyPlayback,
      practice?: ServeChallenge) {
    this.traceReplay(replay);
    this.clock += dt;
    const review = reviewActive(s) ? s.review : null;
    this.updateGuides(s);
    this.serviceBox.visible =
      !!practice || this.guides && !review && (s.phase === 'serve' || s.phase === 'toss');
    if (this.serviceBox.visible) {
      this.serviceBox.position.set(
        -Math.sign(s.players[s.score.server].x) * 2.0575,
        0.043,
        -side(s.score.server) * 3.2
      );
    }
    const drill = s.drill;
    this.target.visible = drill?.task.kind === 'target' && s.phase !== 'over' && !review;
    if (this.target.visible && drill) {
      const zone = drillTarget(drill.task, drill.score);
      this.target.position.set(zone.x * HALF_WIDTH, 0.052, -zone.depth * HALF_LENGTH);
      this.target.scale.set(zone.radiusX * HALF_WIDTH, zone.radiusDepth * HALF_LENGTH, 1);
    }
    if (practice) this.placeServeTarget(practice);
    else if (this.practiceBull) this.practiceBull.visible = false;
    this.stadium.group.visible = !review;
    if (review) {
      this.ballMotion.reset();
      this.ballEdge.hidden = true;
      const elapsed = s.time - review.startedAt;
      const points: number[] = [];
      if (!this.reviewing) {
        for (let i = 0; i < 36; i++) {
          for (const t of [-0.45 + i * 0.015, -0.45 + (i + 1) * 0.015]) {
            const p = reviewBall(review, t);
            points.push(p.x, p.y - BALL_RADIUS + CONTACT_RADIUS, p.z);
          }
        }
        this.reviewPath.geometry.dispose();
        this.reviewPath.geometry = new THREE.BufferGeometry();
        this.reviewPath.geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(points, 3)
        );
      }
      const call = review.call,
        verdict = elapsed >= 2.6;
      const ball = reviewBall(
        review,
        verdict ? 0 : Math.min(0.1, -0.5 + elapsed * 0.25)
      );
      this.ball.position.set(
        ball.x,
        ball.y - BALL_RADIUS + CONTACT_RADIUS,
        ball.z
      );
      this.ball.scale.setScalar(CONTACT_RADIUS / BALL_RADIUS);
      this.ball.visible = !verdict;
      this.ballShadow.visible = false;
      this.trail.forEach((t) => {
        t.visible = false;
      });
      this.actors.forEach((a) => {
        a.root.visible = false;
      });
      this.reviewMark.visible = verdict;
      this.reviewMark.position.set(call.x, 0.04, call.z);
      (this.reviewMark.material as THREE.MeshBasicMaterial).color.setHex(
        call.in ? 0xb9f33b : 0xff624c
      );
      this.reviewPath.visible = !verdict;
      this.camera.fov = verdict ? 40 : 50;
      if (verdict) {
        this.camera.up.set(0, 0, -side(this.seat));
        this.camera.position.set(call.x, 1.15, call.z);
        this.camera.lookAt(call.x, 0, call.z);
      } else {
        this.camera.up.set(0, 1, 0);
        const speed = Math.hypot(review.impact.vx, review.impact.vz) || 1;
        this.camera.position.set(
          call.x - (review.impact.vx / speed) * 3.2 + 1.4,
          1.9,
          call.z - (review.impact.vz / speed) * 3.2
        );
        this.camera.lookAt(call.x, 0.3, call.z);
      }
      this.camera.updateProjectionMatrix();
      this.reviewing = true;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.reviewMark.visible = this.reviewPath.visible = false;
    this.ball.scale.setScalar(s.phase==='serve' ? .52 : s.phase==='toss' ? .52+.48*THREE.MathUtils.smoothstep(s.time-s.phaseAt,0,.4) : 1);
    this.ball.visible = this.ballShadow.visible = true;
    this.setSurface(s.config.surface);
    // Keep the stand closest to the camera from hiding the playable court.
    const fans=this.stadium.fans;
    if(fans){
      fans.group.visible=this.quality!=='low';
      fans.group.rotation.y=this.seat*Math.PI;
      const reaction=s.phase==='point' || s.phase==='over'
        ? Math.max(0,1-Math.max(0,s.time-s.phaseAt)*.6):0;
      if(fans.group.visible)fans.update(s.time,reaction,this.reducedMotion);
    }
    this.stadium.board?.draw(s);
    this.stadium.ends[0].visible = this.seat === 0;
    this.stadium.ends[1].visible = this.seat === 1;
    this.stadium.enclosures[0].visible = this.seat === 0;
    this.stadium.enclosures[1].visible = this.seat === 1;
    for (let i = 0; i < 2; i++) {
      const a = this.actors[i],
        p = s.players[i];
      if (!a) continue;
      a.root.visible = true;
      const first = this.cameraView === 'eyes' && i === this.seat;
      if (a.model) a.model.visible = !first || !!a.arms;
      a.arms?.show(first);
      a.marker.visible = !first;
      if (smooth && s.phase === 'rally')
        a.root.position.lerp(
          this.renderPosition.set(p.x, 0, p.z),
          1 - Math.exp(-dt * 22)
        );
      else a.root.position.set(p.x, 0, p.z);
      // Base gait on visible travel, including interpolated online positions.
      const dx=a.root.position.x-a.lastX, dz=a.root.position.z-a.lastZ;
      const travel=Math.hypot(dx,dz);
      // Discontinuous repositions (serve reset, replay seek) are not steps.
      const walking=s.phase==='rally' && travel<.9;
      const distance=walking && dt>0 ? travel : 0;
      const blend=walking ? 1-Math.exp(-dt*23) : 1;
      const velocity=walking ? -side(i as Seat)/Math.max(.001,dt,travel/9) : 0;
      a.across+=(dx*velocity-a.across)*blend;
      a.ahead+=(dz*velocity-a.ahead)*blend;
      a.lastX = a.root.position.x;
      a.lastZ = a.root.position.z;
      a.stride += distance * 4.55;
      a.racket.visible = !!a.rig;
      if (a.rig)
        poseAthlete(a.rig, a.root, a.racket, s, i as Seat, a.stride, a.across, a.ahead);
      a.updateStrings(s.time - p.swingAt, this.reducedMotion);
      if (a.marker.material instanceof THREE.MeshBasicMaterial) {
        a.marker.material.opacity =
          s.phase === 'serve' && s.score.server === i ? 0.9 : 0.55;
        a.marker.material.color.setHex(i === this.seat ? 0xddff47 : 0xff8772);
      }
    }
    playerCamera(
      this.camera,
      this.seat,
      this.actors[this.seat]?.root.position ?? s.players[this.seat],
      this.reviewing || this.snapCamera ? 10 : dt,
      this.cameraView
    );
    this.snapCamera = this.reviewing = false;
    this.ballMotion.place(s, dt, smooth, this.ball.position);
    // Keep the held ball visible beside the body, then converge on the
    // simulation's toss before the racket contacts it.
    this.ball.position.x -= side(s.score.server)*holdOffset(s);
    const server = this.actors[s.score.server];
    placeHeldServeBall(this.ball.position,this.renderPosition,server?.rig?.servePalm,
      server?.asset,this.ball.scale.x,s);
    this.ballMotion.turn(this.ball, s);
    const shown = this.ball.position;
    this.ballShadow.position.set(shown.x, 0.045, shown.z);
    this.ballShadow.scale.setScalar((0.7 + s.ball.y * 0.17)*this.ball.scale.x);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity =
      0.48 / (1 + s.ball.y * 0.18);
    this.trackRallyBall(s, !replay && !practice);
    this.ballMotion.observe(shown);
    this.trail.forEach((t, i) => {
      t.visible = !this.reducedMotion && !replay && s.phase === 'rally' &&
        this.ballMotion.past((i + 1) * .012, t.position) &&
        t.position.y > BALL_RADIUS;
    });
    this.renderer.render(this.scene, this.camera);
  }
  private trackRallyBall(s: MatchState, live: boolean) {
    const marker = this.ballEdge;
    if (s.phase !== 'rally') {
      if (!marker.hidden) marker.hidden = true;
      return;
    }
    const point = this.ballProjection;
    point.outside(this.camera, this.ball.position, this.viewport.x, this.viewport.y);
    this.ball.scale.setScalar(point.scale);
    visibleBallFloor(this.ball.position, this.ball.scale.x);
    const outside = point.outside(
      this.camera, this.ball.position, this.viewport.x, this.viewport.y
    );
    const show = outside && live && this.guides && s.ball.last !== this.seat;
    if (show) {
      marker.style.transform =
        `translate3d(${point.x}px,${point.y}px,0) rotate(${point.angle}rad)`;
    }
    if (marker.hidden === show) marker.hidden = !show;
  }
  dispose() {
    this.disposed = true;
    this.syncHardSurroundDetail();
    this.clearDetailedLocalAppearance();
    for (const actor of this.actors) actor?.arms?.dispose();
    this.ballEdge.remove();
    this.resize.disconnect();
    this.stadium.fans?.dispose();
    this.surfaceMaps.forEach((maps) => maps.forEach((map) => map?.dispose()));
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        if(o instanceof THREE.InstancedMesh)o.dispose();
        o.geometry?.dispose();
        if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m) => {
          Object.values(m).forEach((v) => {
            if (v instanceof THREE.Texture) v.dispose();
          });
          m.dispose();
        });
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}


