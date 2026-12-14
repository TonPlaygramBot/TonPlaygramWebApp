import * as THREE from 'three';
import { BULL, OUTER, type ServeChallenge } from './serveChallenge';
import type { RallyPlayback } from './replay';
import { incomingBounce, placementGuide } from './courtRead';
import type { Input } from './engine';
import { SoftwareRenderer } from './software';
import { athleteUrl, loadAthlete } from './assetLoader';
import { dressAthlete, poseAthlete, disposeAthlete, holdOffset } from './athlete';
import { buildStadium, courtTexture } from './stadium';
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
import { BallProjection, playerCamera, fingerDirection, tapPlacement, type CameraView } from './camera';
import { drillTarget } from './career';

export const decode = (data: string) =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
type Actor = {
  root: THREE.Group;
  model: THREE.Group | null;
  rig: ReturnType<typeof dressAthlete> | null;
  stride: number;
  lastX: number;
  lastZ: number;
  across: number;
  ahead: number;
  marker: THREE.Mesh;
  racket: THREE.Group;
  hoop: THREE.MeshStandardMaterial;
  asset: string;
};
export class TennisRenderer {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(39, 1, 0.1, 160);
  cameraView: CameraView = 'close';
  private snapCamera = true;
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
    // Every strand follows the tape. A flat top row would poke through its
    // centre and a dense opaque grid hides the incoming ball on small screens.
    const netPts: number[] = [];
    const strand=(x:number,ratio:number)=>
      .055 + (.84 + .12 * (x/5.6)**2)*ratio;
    for (let col=0;col<=100;col++) {
      const x=col*.112-5.6;
      netPts.push(x,.055,0,x,strand(x,1),0);
    }
    for(let row=0;row<10;row++){
      for(let col=0;col<20;col++){
        const x=col*.56-5.6;
        netPts.push(x,strand(x,row/10),0,x+.56,strand(x+.56,row/10),0);
      }
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(netPts, 3));
    const net = new THREE.LineSegments(
      ng,
      new THREE.LineBasicMaterial({
        color: 0x04101e,
        transparent: true,
        depthWrite: false,
        opacity: .41
      })
    );
    this.root.add(net);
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
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xdcff36,
      roughness: 0.72,
      emissive: 0x7c8a0b,
      emissiveIntensity: 0.18
    });
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 16, 12),
      ballMat
    );
    this.ball.castShadow = true;
    const seam = Array.from({ length: 65 }, (_, i) => {
      const t = (i / 64) * Math.PI * 2,
        bend = Math.sin(t * 2) * 0.7;
      return new THREE.Vector3(
        Math.sin(t),
        Math.cos(t) * Math.cos(bend),
        Math.cos(t) * Math.sin(bend)
      ).multiplyScalar(BALL_RADIUS * 1.005);
    });
    this.ball.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(seam, true),
          64,
          0.006,
          3,
          true
        ),
        new THREE.MeshStandardMaterial({ color: 0xf3f5d7, roughness: 1 })
      )
    );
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
    this.quality = quality;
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
  shotDirection(dx: number, dy: number, s: MatchState) {
    const p = this.actors[this.seat]?.root.position ?? s.players[this.seat];
    const z = this.cameraView === 'eyes' ? p.z - 2 * side(this.seat) : p.z;
    return fingerDirection(this.camera, { x: p.x, y: 1.2, z }, dx, dy);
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

  setSurface(surface: Surface) {
    if (this.surface === surface) return;
    this.surface = surface;
    let maps = this.surfaceMaps.get(surface);
    if (!maps) {
      maps = [courtTexture(surface), courtTexture(surface, true)];
      this.surfaceMaps.set(surface, maps);
    }
    [this.court, this.surround].forEach((mesh, i) => {
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.color.setHex(0xffffff);
      material.map = maps![i];
      material.roughness = surface === 'hard' ? 0.91 : 1;
      material.needsUpdate = true;
    });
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
    const racket = new THREE.Group();
    const head = new THREE.Mesh(
      new THREE.TorusGeometry(0.181, 0.017, 8, 32),
      new THREE.MeshStandardMaterial({
        color: seat === this.seat ? 0xdcff47 : 0xff8168,
        metalness: 0.4,
        roughness: 0.3
      })
    );
    head.scale.y = 1.22;
    head.position.y = 0.5;
    racket.add(head);
    for (const edge of [-1,1]) {
      const throat = new THREE.Mesh(
        new THREE.CylinderGeometry(.013,.016,.235,7), head.material
      );
      throat.position.set(edge*.058,.234,0);
      throat.rotation.z=-edge*.51;
      racket.add(throat);
    }
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.029, 0.235, 8),
      new THREE.MeshStandardMaterial({ color: 0xeeeeeb })
    );
    grip.position.y = .04;
    racket.add(grip);
    const strings: number[] = [];
    for (let n = -0.16; n <= 0.17; n += 0.04) {
      const len = Math.sqrt(0.181 * 0.181 - n * n);
      strings.push(
        n,
        -len * 1.2,
        0,
        n,
        len * 1.2,
        0,
        -len,
        n * 1.2,
        0,
        len,
        n * 1.2,
        0
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(strings, 3));
    geo.translate(0, 0.5, 0);
    racket.add(
      new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({
          color: 0xe6eada,
          transparent: true,
          opacity: 0.42
        })
      )
    );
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
      racket,
      hoop: head.material,
      asset: ''
    };
    this.actors[seat] = actor;
    group.add(racket);
    await this.loadActorModel(actor, seat);
  }
  setLocalSeat(seat: Seat) {
    if (seat === this.seat) return;
    // The online assignment arrives after loading the court. Move Turi's
    // already decoded rig across the net instead of loading the GLB again.
    const previous = this.actors[this.seat], local = this.actors[seat];
    if (previous?.model && previous.rig && local &&
        previous.asset === athleteUrl(seat, seat)) {
      if (local.model) {
        local.root.remove(local.model);
        disposeAthlete(local.model);
      }
      local.root.add(previous.model);
      local.model = previous.model;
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
        actor.root.remove(actor.model);
        disposeAthlete(actor.model);
      }
      actor.rig = rig;
      actor.root.add(model);
      actor.model = model;
    } catch (e) {
      if (this.disposed || actor.asset !== asset) return;
      actor.asset = '';
      this.loadError = 'Player model could not load. Reload to retry.';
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
      // Keep the racket visible without clipping the local avatar into the view.
      if (a.model)
        a.model.visible = this.cameraView !== 'eyes' || i !== this.seat;
      a.marker.visible = this.cameraView !== 'eyes' || i !== this.seat;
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
      if (a.rig)
        poseAthlete(a.rig, a.root, a.racket, s, i as Seat, a.stride, a.across, a.ahead);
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
    if (smooth && s.phase === 'rally')
      this.ball.position.lerp(
        this.renderPosition.set(s.ball.x, s.ball.y, s.ball.z),
        1 - Math.exp(-dt * 22)
      );
    else this.ball.position.set(s.ball.x, s.ball.y, s.ball.z);
    // Keep the held ball visible beside the body, then converge on the
    // simulation's toss before the racket contacts it.
    this.ball.position.x -= side(s.score.server)*holdOffset(s);
    this.ball.rotation.z += s.ball.vx * dt;
    this.ball.rotation.x += s.ball.vz * dt;
    const shown = this.ball.position;
    this.ballShadow.position.set(shown.x, 0.045, shown.z);
    this.ballShadow.scale.setScalar((0.7 + s.ball.y * 0.17)*this.ball.scale.x);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity =
      0.48 / (1 + s.ball.y * 0.18);
    this.trackRallyBall(s, !replay && !practice);
    this.trail.forEach((t, i) => {
      const lag = (i + 1) * 0.012;
      t.position.set(
        shown.x - s.ball.vx * lag,
        shown.y - s.ball.vy * lag,
        shown.z - s.ball.vz * lag
      );
      t.visible = !this.reducedMotion && s.phase === 'rally' && t.position.y > BALL_RADIUS && lag <= s.time-s.phaseAt;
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
    const outside = point.outside(
      this.camera, this.ball.position, this.viewport.x, this.viewport.y
    );
    this.ball.scale.setScalar(point.scale);
    const show = outside && live && this.guides && s.ball.last !== this.seat;
    if (show) {
      marker.style.transform =
        `translate3d(${point.x}px,${point.y}px,0) rotate(${point.angle}rad)`;
    }
    if (marker.hidden === show) marker.hidden = !show;
  }
  dispose() {
    this.disposed = true;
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
