import * as T from 'three';
import { TaxiRankLayer } from './TaxiRankLayer';
import { groundHeight } from '../tirana-east/terrainCore.mjs';
import { nearbyIndex } from './streetModels.mjs';
import { LINE_COLOURS, TRANSIT_SITES, type SiteRow } from './transitSites';

type Point = { x: number; z: number };
type Site = Point & { row: SiteRow };
type Blocked = (x: number, z: number, radius: number) => boolean;
const radius = { shelter: 1.96, post: .67, rack: 1.34 };
const signLimit = 16, rackLimit = 8;
const ink = 0x213742, stainless = 0xb1bdba, trim = 0x729795;

function drawPanel(ctx: CanvasRenderingContext2D, row: SiteRow, i: number) {
  const post = row[4] === 'post', name = row[5], lines = String(row[6]).split(' ').filter(Boolean);
  const width = post ? 240 : 512, icon = post ? 43 : 65;
  ctx.save();
  ctx.translate(0, 96 * i);
  ctx.scale(512 / width, 1);
  ctx.fillStyle = '#143650';
  ctx.fillRect(0, 0, width, 96);
  ctx.fillStyle = '#80d6cc';
  ctx.fillRect(0, 91, width, 5);
  // Original front-view pictogram. All line chips use membership in the
  // source relation at this stop. Never infer routes from a nearby road.
  ctx.save();
  ctx.translate(8, post ? 16 : 9);
  ctx.scale(icon / 64, icon / 64);
  ctx.fillStyle = '#fff9e8';
  ctx.fillRect(7, 5, 50, 53);
  ctx.fillRect(11, 58, 9, 6); ctx.fillRect(44, 58, 9, 6);
  ctx.fillStyle = '#143650';
  ctx.fillRect(13, 17, 38, 23); ctx.fillRect(22, 9, 20, 4);
  for (const x of [16, 48]) { ctx.beginPath(); ctx.arc(x, 49, 3.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  const left = icon + 12, available = width - left - 9;
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + (post ? 24 : 39) + 'px Arial, sans-serif';
  ctx.fillStyle = '#fff9e8';
  ctx.fillText(name, left, lines.length ? 30 : 46, available);
  const space = Math.min(post ? 44 : 60, available / Math.max(1,lines.length));
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px Arial, sans-serif';
  lines.forEach((ref, n) => {
    const x = left + space * n;
    ctx.fillStyle = '#f4f6ec'; ctx.fillRect(x, 56, space - 3, 26);
    ctx.fillStyle = LINE_COLOURS[ref] ?? '#619aaa'; ctx.fillRect(x, 54, space - 3, 6);
    ctx.fillStyle = '#0a2538'; ctx.fillText(ref, x + (space - 3) / 2, 72, space - 7);
  });
  ctx.restore();
}

/** Bounded shared extension to the central Street Life stops. Only existing
 * node identities appear here. Locations are compiled outside the game. */
export class NorthernTransitLayer {
  readonly group = new T.Group();
  readonly taxis: TaxiRankLayer;
  private stops: ReturnType<typeof nearbyIndex<Site>>;
  private stands: ReturnType<typeof nearbyIndex<Site>>;
  private matte = new T.MeshStandardMaterial({ roughness: .65, metalness: .18 });
  private glazing = new T.MeshStandardMaterial({ color: 0x72adc0, transparent: true, opacity: .31,
    depthWrite: false, roughness: .25, metalness: .17 });
  private print = new T.MeshStandardMaterial({ roughness: .65 });
  private boxes = this.batch('Frames, seats and posts', new T.BoxGeometry(), this.matte, 640);
  private panes = this.batch('Shelter glazing', new T.BoxGeometry(), this.glazing, signLimit * 4);
  private rods = this.batch('Cycle stands and frames', new T.CylinderGeometry(1, 1, 1, 6), this.matte, 384);
  private tyres = this.batch('Bicycle wheels', new T.TorusGeometry(.328, .025, 6, 24), this.matte, rackLimit * 2);
  private panels = this.batch('Mapped stops and line references', new T.PlaneGeometry(), this.print, signLimit);
  private batches = [this.boxes, this.panes, this.rods, this.tyres, this.panels];
  private texture?: T.CanvasTexture;
  private labels: number[] = [];
  private last = -Infinity;
  private dead = false;
  private frame = new T.Matrix4();
  private dummy = new T.Object3D();
  private color = new T.Color();
  private axis = new T.Vector3(0, 1, 0);
  private dir = new T.Vector3();

  constructor(blocked?: Blocked) {
    this.taxis = new TaxiRankLayer(blocked);
    this.group.add(this.taxis.group);
    const bus: Site[] = [], racks: Site[] = [];
    for (const row of TRANSIT_SITES) {
      const [,x,z,,kind] = row;
      if (blocked?.(x, z, radius[kind])) continue;
      (kind === 'rack' ? racks : bus).push({ x, z, row });
    }
    this.stops = nearbyIndex(bus);
    this.stands = nearbyIndex(racks);
    this.group.name = 'Tirana · city bus stops and bicycle stands';
    this.group.userData = { busStops: bus.length, rackSites: racks.length, source: '© OpenStreetMap contributors, ODbL-1.0' };
    this.print.userData.environmentLight = 'business';
    // All slots are fixed. Reordering or replacing a stop only redraws the
    // affected slot in the nearby atlas, with no city-sized text texture.
    const slot = new T.InstancedBufferAttribute(new Float32Array(signLimit), 1);
    for (let i = 0; i < signLimit; i++) slot.setX(i, signLimit - 1 - i);
    this.panels.geometry.setAttribute('panelRow', slot);
    this.print.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float panelRow;\n' + shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.y = (panelRow + .02 + .96 * vMapUv.y) / 16.;\n#endif');
    };
    this.print.customProgramCacheKey = () => 'tirana-transit-panel-v1';
  }

  private batch(name: string, geo: T.BufferGeometry, material: T.Material, count: number) {
    const m = new T.InstancedMesh(geo, material, count);
    m.name = name;
    m.frustumCulled = false; m.visible = false; m.receiveShadow = true;
    m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(m);
    return m;
  }
  private refresh(stops: Site[]) {
    if (!stops.length || stops.every((s, i) => s.row[0] === this.labels[i])) return;
    if (!this.texture) {
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = signLimit * 96;
      this.texture = new T.CanvasTexture(canvas);
      this.texture.colorSpace = T.SRGBColorSpace;
      this.texture.anisotropy = 4;
      this.print.map = this.texture; this.print.needsUpdate = true;
    }
    const ctx = (this.texture.image as HTMLCanvasElement).getContext('2d');
    if (!ctx) return;
    stops.forEach(({row}, i) => {
      if (this.labels[i] === row[0]) return;
      drawPanel(ctx, row, i); this.labels[i] = row[0];
    });
    this.texture.needsUpdate = true;
  }
  private put(mesh: T.InstancedMesh, color?: number) {
    this.dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.dummy.matrix.premultiply(this.frame));
    if (color !== undefined) mesh.setColorAt(mesh.count, this.color.setHex(color));
    mesh.count++;
  }
  private box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, mesh = this.boxes) {
    this.dummy.position.set(x,y,z); this.dummy.quaternion.identity(); this.dummy.scale.set(w,h,d);
    this.put(mesh, mesh === this.boxes ? color : undefined);
  }
  private stop(row: SiteRow) {
    if (row[4] === 'post') {
      this.box(stainless,0,1.25,0,.085,2.5,.085);
      this.box(ink,0,.29,0,.15,.57,.15);
      this.box(ink,0,2.46,0,1.24,.56,.1);
      this.box(0,0,2.46,.052,1.2,.51,1,this.panels);
      this.box(0x5092ab,0,1.54,.045,.1,.15,.016);
      return;
    }
    for (const side of [-1,1]) {
      for (const z of [-.66,.53]) {
        this.box(ink,side*1.64,1.29,z,.077,2.58,.077);
        this.box(stainless,side*1.64,.24,z,.116,.45,.116);
      }
      this.box(0,side*1.64,1.35,-.06,.019,2.1,1.11,this.panes);
      this.box(trim,side*1.64,1.18,-.06,.027,.053,1.12);
      this.box(0,side*.82,1.35,-.66,1.57,2.1,.018,this.panes);
      this.box(trim,side*.82,1.18,-.66,1.57,.061,.027);
      this.box(stainless,side*.82,1.26,-.66,1.57,.015,.027);
      this.box(ink,side*1.64,2.39,-.05,.083,.105,1.41);
    }
    this.box(ink,0,1.24,-.66,.052,2.48,.06);
    this.box(ink,0,2.51,0,3.51,.11,1.47);
    this.box(0x8e9f9e,0,2.58,0,3.55,.045,1.5);
    this.box(0xffefc8,0,2.445,-.17,2.93,.025,.07);
    // Keep the full fascia ahead of the .75 m roof lip.
    this.box(ink,0,2.4,.722,3.53,.58,.084);
    this.box(0,0,2.4,.767,3.46,.535,1,this.panels);
    if (row[7]) {
      const y = row[10] + .42;
      for (const x of [-.94,.94]) {
        this.box(ink,x,y/2,-.34,.071,y,.35);
        this.box(ink,x,y+.14,-.613,.041,.46,.048);
        this.box(ink,x,y-.05,-.388,.064,.054,.483);
      }
      for (let i=0;i<4;i++) this.box(i%2?0x996240:0xb47b50,0,y,-.52+i*.113,2.24,.052,.098);
      for (const offset of [.19,.322]) this.box(0xa9744c,0,y+offset,-.57,2.24,.11,.045);
    }
  }
  private rod(color: number, width: number, x: number,y: number,z: number, a: number,b: number,c: number) {
    this.dir.set(a-x,b-y,c-z);
    this.dummy.scale.set(width,this.dir.length(),width);
    this.dummy.position.set((a+x)*.5,(b+y)*.5,(c+z)*.5);
    this.dummy.quaternion.setFromUnitVectors(this.axis, this.dir.normalize());
    this.put(this.rods,color);
  }
  private rack(row: SiteRow, detailed: boolean) {
    const count = Math.min(3,Math.ceil(Number(row[6])/2));
    for (let i=0;i<count;i++) {
      const z = (i - Math.floor(count/2)) * .61;
      for (const x of [-.366,.366]) this.rod(stainless,.025,x,-.22,z,x,.78,z);
      this.rod(stainless,.025,-.381,.775,z,.381,.775,z);
    }
    if (!detailed) return;
    const z=.14, frame=[0x236982,0xbb5733,0x387263,0xc19234][row[0]%4];
    for (const x of [-.53,.53]) {
      this.dummy.position.set(x,.353,z); this.dummy.quaternion.identity(); this.dummy.scale.setScalar(1);
      this.put(this.tyres,0x202426);
      for (let i=0;i<6;i++) {
        const a=i*Math.PI/6,dx=.314*Math.cos(a),dy=.314*Math.sin(a);
        this.rod(stainless,.005,x-dx,.353-dy,z,x+dx,.353+dy,z);
      }
    }
    this.rod(frame,.021,-.53,.353,z,-.18,.793,z);
    this.rod(frame,.018,-.53,.353,z,-.054,.326,z);
    this.rod(frame,.021,-.18,.793,z,-.054,.326,z);
    this.rod(frame,.022,-.18,.793,z,.381,.779,z);
    this.rod(frame,.025,-.054,.326,z,.381,.779,z);
    this.rod(frame,.019,.53,.353,z,.38,.814,z);
    this.rod(stainless,.018,.38,.814,z,.331,.997,z);
    this.rod(ink,.019,.331,.997,z-.236,.331,.997,z+.236);
    this.rod(stainless,.018,-.18,.793,z,-.222,.934,z);
    this.rod(ink,.065,-.054,.326,z-.05,-.054,.326,z+.05);
    for (const k of [-1,1]) {
      this.rod(stainless,.012,-.054,.326,z+.054*k,-.054+.14*k,.326-.057*k,z+.054*k);
      this.box(ink,-.054+.14*k,.326-.057*k,z+.097*k,.067,.021,.096);
    }
    this.rod(ink,.009,-.53,.39,z+.037,-.054,.381,z+.037);
    this.rod(ink,.009,-.53,.323,z+.037,-.054,.269,z+.037);
    this.box(0x402e24,-.222,.934,z,.228,.051,.138);
    this.box(0xb03329,-.57,.69,z,.044,.064,.053);
  }

  update(seconds: number, viewer?: Point | null, battery = false) {
    if (this.dead || !viewer || (seconds >= this.last && seconds - this.last < .2)) return;
    this.last = seconds;
    this.taxis.update(viewer, battery);
    for (const mesh of this.batches) mesh.count = 0;
    const bus = this.stops(viewer,battery?95:185,battery?8:signLimit);
    const racks = this.stands(viewer,battery?53:95,battery?4:rackLimit);
    this.refresh(bus);
    for (const {x,z,row} of [...bus,...racks]) {
      const rack = row[4] === 'rack';
      this.frame.makeRotationY(row[3]);
      this.frame.setPosition(x,groundHeight(x,z)+(rack ? row[10] : .045),z);
      if (rack) this.rack(row,Math.hypot(viewer.x-x,viewer.z-z)<(battery?34:62));
      else this.stop(row);
    }
    for (const mesh of this.batches) {
      mesh.visible = !!mesh.count;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  retire() { this.taxis.retire(); this.dead = true; this.group.visible = false; }
  dispose() {
    this.retire(); this.taxis.dispose(); this.group.removeFromParent();
    for (const mesh of this.batches) { mesh.geometry.dispose(); mesh.dispose(); }
    this.glazing.dispose(); this.print.dispose(); this.matte.dispose(); this.texture?.dispose();
    this.group.clear();
  }
}
