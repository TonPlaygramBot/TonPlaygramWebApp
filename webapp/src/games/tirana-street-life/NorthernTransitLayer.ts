import {shelterGlazing} from './shelterGlazing';
import { finish, transitFinish } from './TransitFinish';
import { transitRodFinish } from './TransitRodFinish';
import type {PublicSeat} from './SeatedResidents';
import * as T from 'three';
import { bicycleFinish, cityBicycleGeometry } from './CityBicycle';
import { ShelterClock } from './shelterClock';
import { ACCESSIBLE_PLATFORMS, DESTINATIONS, ONWARD, PLATFORMS, STOP_NAMES } from './transitBoards.mjs';
import { drawDiagram } from './transitDiagram';
import { TaxiRankLayer } from './TaxiRankLayer';
import { fixtureContact, topAt, type PavingSource } from '../tirana-neighbourhood/raisedPaving';
import { groundHeight } from '../tirana-east/terrainCore.mjs';
import { nearbyIndex } from './streetModels.mjs';
import { LINE_COLOURS, TRANSIT_SITES, type SiteRow } from './transitSites';

type Point = { x: number; z: number };
type Site = Point & { row: SiteRow };
type Blocked = (x: number, z: number, radius: number) => boolean;
const radius = { shelter: 1.96, post: .67, rack: 1.34 };
const signLimit = 16, rackLimit = 8;
const shoeWidth=.214, shoeDepth=.194;
const atlasWidth=704, atlasHeight=signLimit*128;
// A shelter's row holds a fascia, two-way destination print and schematic.
// A post keeps a taller, unbroken route card with more room for small text.
type Face = 'post-name'|'post-card'|'shelter-name'|'shelter-card'|'shelter-map';
export const TRANSIT_INK: Record<Face,[left:number,width:number,height:number]>={
  'post-name':[0,512,96], 'post-card':[512,192,128],
  'shelter-name':[0,320,96], 'shelter-card':[320,384,128], 'shelter-map':[512,192,128]
};
const POST_COLOURS=Object.fromEntries(Object.entries(LINE_COLOURS).map(([ref,hex])=>[ref,parseInt(hex.slice(1),16)]));
const byLineNumber=new Intl.Collator('en',{numeric:true});
const ink = 0x213742, stainless = 0xb1bdba, trim = 0x729795;

function drawPanel(ctx: CanvasRenderingContext2D, row: SiteRow, i: number) {
  const post = row[4] === 'post', name = row[5], lines = String(row[6]).split(' ').filter(Boolean).sort(byLineNumber.compare);
  const width = post ? 240 : 512, icon = post ? 43 : 65;
  ctx.save();
  ctx.translate(0, 128 * i);
  ctx.scale(TRANSIT_INK[post?'post-name':'shelter-name'][1] / width, 1);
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
  const left = icon + 12, available = width - left - (post ? 9 : 130);
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + (post ? 24 : 39) + 'px Arial, sans-serif';
  ctx.fillStyle = '#fff9e8';
  const accessible=ACCESSIBLE_PLATFORMS.has(row[0]);
  const nameY=lines.length ? 30 : 46;
  ctx.fillText(name, left, nameY, available - (accessible ? 40 : 0));
  if (accessible) {
    // Draw this in the available name strip, away from the clock and chips.
    ctx.save(); ctx.translate(left + available - 34, nameY - 17);
    ctx.fillStyle='#1863aa'; ctx.fillRect(0,0,34,34);
    ctx.fillStyle=ctx.strokeStyle='#ffffff';
    ctx.beginPath(); ctx.arc(13,6,3.5,0,Math.PI*2); ctx.fill();
    ctx.lineCap='round'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(13,21.5,8.5,.18,Math.PI*1.36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13,11); ctx.lineTo(14,19); ctx.lineTo(23,19);
    ctx.lineTo(27,27); ctx.lineTo(30,26); ctx.moveTo(14,13); ctx.lineTo(21,13); ctx.stroke();
    ctx.restore();
  }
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
  // The destination card shares the fascia atlas and material. Each row is
  // printed from this exact platform's own directed route relation.
  const routes=PLATFORMS[row[0]]?.[0];
  if(!post){
    ctx.save();
    ctx.translate(TRANSIT_INK['shelter-map'][0],128*i);
    drawDiagram(ctx,row);
    ctx.restore();
  }
  if (!routes?.length) return;
  ctx.save();
  ctx.translate(TRANSIT_INK[post?'post-card':'shelter-card'][0],128*i);
  ctx.fillStyle='#f8f5e9';
  ctx.fillRect(0,0,192,128);
  ctx.fillStyle='#18364c';
  ctx.fillRect(0,0,192,20);
  ctx.textBaseline='middle';
  ctx.font='bold 11px Arial, sans-serif';
  ctx.fillStyle='#ffffff';
  ctx.fillText('LINJAT',6,10);
  ctx.fillText('DREJTIMI',56,10);
  // Without a reliable onward sequence give the destination the full
  // card, instead of leaving an empty three-stop strip underneath it.
  const direct = routes.length===1 && !ONWARD[row[0]]?.length;
  const step=direct ? 81 : Math.min(26,104/routes.length);
  routes.forEach((rid,j)=>{
    const [ref,to]=DESTINATIONS[rid], y=21+j*step;
    ctx.fillStyle=j%2?'#deebe8':'#f8f5e9';
    ctx.fillRect(0,y,192,step);
    ctx.fillStyle=LINE_COLOURS[ref]??'#619aaa';
    ctx.fillRect(3,y,5,step-1);
    ctx.fillStyle='#153441';
    ctx.font='bold '+(direct ? 24 : Math.min(14,step-2))+'px Arial, sans-serif';
    ctx.fillText(ref,12,y+step*.52,36);
    ctx.fillText(to,56,y+step*.52,131);
  });
  const onward=ONWARD[row[0]];
  if(onward?.length){
    const [ref]=DESTINATIONS[routes[0]];
    const colour=LINE_COLOURS[ref]??'#619aaa';
    ctx.fillStyle=colour;
    ctx.fillRect(17,45,3,9+17*(onward.length-1));
    onward.forEach((id,j)=>{
      const y=54+j*17;
      ctx.beginPath();ctx.arc(18.5,y,4,0,Math.PI*2);
      ctx.fillStyle=colour;ctx.fill();
      ctx.fillStyle='#193341';ctx.font='bold 12px Arial, sans-serif';
      ctx.fillText(STOP_NAMES[id],31,y+1,154);
    });
  }
  if(routes.length<=3){
    ctx.fillStyle='#147976';ctx.fillRect(0,104,192,24);
    ctx.fillStyle='#ffffff';ctx.font='bold 12px Arial, sans-serif';
    ctx.fillText(name,7,116,178);
  }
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
  private print = new T.MeshStandardMaterial({ roughness: .65, emissive: 0xffffff, emissiveIntensity: .08 });
  private boxes = this.batch('Frames, seats and posts', new T.BoxGeometry(), this.matte, signLimit*96);
  private surfaces = transitFinish(this.boxes,this.matte,{shelterLamps:true});
  private panes = this.batch('Shelter glazing', new T.BoxGeometry(), this.glazing, signLimit * 4);
  private rods = this.batch('Cycle stands and frames', new T.CylinderGeometry(1, 1, 1, 6), this.matte, 512);
  private rodSurface = transitRodFinish(this.rods,this.matte);
  private enamel = bicycleFinish();
  private bikes = this.batch('Parked city bicycles', cityBicycleGeometry(), this.enamel, rackLimit * 2);
  private panels = this.batch('Mapped stops and line references', new T.PlaneGeometry(), this.print, signLimit*4);
  private batches = [this.boxes, this.panes, this.rods, this.bikes, this.panels];
  private texture?: T.CanvasTexture;
  private labels: number[] = [];
  readonly seats:PublicSeat[]=[];
  private last = -Infinity;
  private lastX = 0;
  private lastZ = 0;
  private lastBattery = false;
  private dead = false;
  private frame = new T.Matrix4();
  private dummy = new T.Object3D();
  private color = new T.Color();
  private axis = new T.Vector3(0, 1, 0);
  private dir = new T.Vector3();

  constructor(blocked?: Blocked, private readonly paving?:PavingSource) {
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
    this.print.userData.environmentLight = 'street';
    this.print.userData.nightIntensity = .55;
    // All slots are fixed. Reordering or replacing a stop only redraws the
    // affected slot in the nearby atlas, with no city-sized text texture.
    const rect = new T.InstancedBufferAttribute(new Float32Array(signLimit*4*4),4);
    rect.setUsage(T.DynamicDrawUsage);
    this.panels.geometry.setAttribute('panelRect',rect);
    this.clock.bind(this.print,(TRANSIT_INK['shelter-name'][1]-4)/atlasWidth);
    shelterGlazing(this.glazing);
  }

  private clock=new ShelterClock();
  setTime(hour:number){this.clock.setTime(hour);}

  setNightRetail() {
    this.print.emissiveIntensity = this.print.userData.nightIntensity;
    const lamps=this.surfaces.material;
    lamps.emissiveIntensity=lamps.userData.nightIntensity;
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
    // Preserve each visible stop's UVs as its distance rank changes. Reserve
    // all cache hits before assigning a slot to any newly visible platform.
    const slots = stops.map(s => this.labels.indexOf(s.row[0]));
    if (!slots.includes(-1)) return slots;
    let free = 0;
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] !== -1) continue;
      while (slots.includes(free)) free++;
      slots[i] = free++;
    }
    if (!this.texture) {
      const canvas = document.createElement('canvas');
      canvas.width = atlasWidth; canvas.height = atlasHeight;
      this.texture = new T.CanvasTexture(canvas);
      this.texture.colorSpace = T.SRGBColorSpace;
      this.texture.anisotropy = 4;
      this.print.map = this.texture;
      this.print.emissiveMap = this.texture;
      this.print.needsUpdate = true;
    }
    const ctx = (this.texture.image as HTMLCanvasElement).getContext('2d');
    if (!ctx) return slots;
    stops.forEach(({row}, rank) => {
      const i = slots[rank];
      if (this.labels[i] === row[0]) return;
      drawPanel(ctx, row, i); this.labels[i] = row[0];
    });
    this.texture.needsUpdate = true;
    return slots;
  }
  private put(mesh: T.InstancedMesh, color?: number) {
    this.dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.dummy.matrix.premultiply(this.frame));
    if (color !== undefined) mesh.setColorAt(mesh.count, this.color.setHex(color));
    mesh.count++;
  }
  private box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, mesh = this.boxes, surface:number=finish.plain) {
    if(mesh===this.boxes)this.surfaces.tags.setX(mesh.count,surface);
    this.dummy.position.set(x,y,z); this.dummy.quaternion.identity(); this.dummy.scale.set(w,h,d);
    this.put(mesh, mesh === this.boxes ? color : undefined);
  }
  private label(slot:number,face:Face,x:number,y:number,z:number,w:number,h:number,back=false) {
    const panel=this.panels;
    // Inset every UV rectangle to keep the neighbour's ink out of the edge.
    const [left,width,high]=TRANSIT_INK[face];
    panel.geometry.getAttribute('panelRect').setXYZW(panel.count,
      (left+2)/atlasWidth,1-(128*slot+high-2)/atlasHeight,
      (width-4)/atlasWidth,(high-4)/atlasHeight);
    this.dummy.position.set(x,y,z);this.dummy.rotation.set(0,back?Math.PI:0,0);
    this.dummy.scale.set(w,h,1);this.put(panel);
  }

  // A curb can run under only one corner of a post. Fit the mounting shoe
  // to the highest attached walk, while the print stays at its mapped level
  // when the pavement cell arrives or retires. The shaft below reaches the
  // terrain even on a clipped verge or a low-detail draw.
  private postFoot(row: SiteRow, detail: boolean) {
    const bottom=-row[10]-.01;
    this.box(ink,0,(.575+bottom)/2,0,.15,.575-bottom,.15);
    if(!detail)return;
    const m=this.frame.elements;
    let highest=-Infinity;
    if(this.paving)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const dx=i*shoeWidth/2,dz=j*shoeDepth/2;
      const x=m[12]+m[0]*dx+m[8]*dz,z=m[14]+m[2]*dx+m[10]*dz;
      const y=fixtureContact(this.paving,x,z,m[13]);
      if(y!==undefined)highest=Math.max(highest,y);
    }
    const top=.15+(highest===-Infinity?0:highest-m[13]);
    this.box(0x60716e,0,(top+bottom)/2,0,shoeWidth,top-bottom,shoeDepth,this.boxes,finish.foot);
  }

  private stop(row: SiteRow,slot:number,detail:boolean) {
    const data=PLATFORMS[row[0]], card=!!data?.[0].length;
    if (row[4] === 'post') {
      this.box(stainless,0,1.25,0,.085,2.5,.085);
      this.postFoot(row,detail);
      this.box(ink,0,2.46,0,1.24,.56,.1);
      this.label(slot,'post-name',0,2.46,.053,1.2,.51);
      this.label(slot,'post-name',0,2.46,-.053,1.2,.51,true);
      this.box(trim,0,.58,0,.156,.036,.156); // Stand 3 mm proud of the boot to avoid coplanar faces.
      this.box(ink,0,2.13,0,.112,.1,.112);
      // Rain cap and folded edges sit behind both printed faces. The route
      // colour starts at the foot of the post for easier street-level spotting.
      this.box(stainless,0,2.753,0,1.259,.026,.126);
      const refs=String(row[6]).split(' ').filter(Boolean);
      if(refs.length){
        const h=.36/refs.length;
        for(const [i,ref] of refs.entries()){
          this.box(POST_COLOURS[ref]??0x68bcb8,0,.713+(i+.5)*h,0,.106,h*.84,.106);
        }
      }
      if(detail){
        // Crimped stainless sleeves and dark isolation rings retain the
        // colour bands below even the lowest double-sided route case.
        for(const y of [.692,1.094]){
          this.rod(ink,.065,0,y-.018,0,0,y+.018,0);
          this.rod(stainless,.068,0,y-.008,0,0,y+.008,0);
        }
        this.box(0x384f59,0,2.189,0,1.253,.022,.141);
        // Return the fascia accent around each end. The aluminium rail
        // needs to clear the 620 mm half-width of the backing on approach.
        for(const side of [-1,1]){
          this.box(stainless,side*.622,2.46,0,.016,.527,.134);
          this.box(0x227c81,side*.63,2.46,0,.008,.359,.092);
        }
        for(const y of [2.238,2.68])this.rod(ink,.011,-.635,y,0,.635,y,0);
      }
      if (card) {
        this.box(ink,0,1.48,0,.974,.682,.125);
        this.box(stainless,0,1.48,0,.938,.64,.132);
        if(detail){
          // Folded rain hood and drip edges project past both printed
          // faces. Through bolts sit in the side rails, outside the ink.
          this.box(stainless,0,1.833,0,1.016,.019,.212);
          for(const side of [-1,1]){
            this.box(0x546877,0,1.48+side*.337,0,.982,.027,.155);
            this.box(trim,side*.478,1.48,0,.026,.65,.152);
            this.box(ink,0,1.816,side*.099,1.016,.021,.014);
            for(const y of [1.209,1.751])
              this.rod(stainless,.009,side*.478,y,-.082,side*.478,y,.082);
          }
        }
        this.label(slot,'post-card',0,1.48,.069,.908,.612);
        this.label(slot,'post-card',0,1.48,-.069,.908,.612,true);
      }
      return;
    }
    // A narrow verge can end between the shelter and the separate footway.
    // Keep the seat and feet on one plinth, inside the existing roof envelope.
    const floor=row[10]-.045, top=floor+.012;
    this.box(0x77736b,0,(top-.055)/2,0,3.536,top+.055,1.50,this.boxes,finish.deck);
    if(detail)for(const seam of [-1,0,1])
      this.box(0x4e5050,.884*seam,top+.001,0,.009,.002,1.49);
    for (const side of [-1,1]) {
      for (const z of [-.66,.53]) {
        this.box(ink,side*1.64,1.29,z,.077,2.58,.077);
        this.box(stainless,side*1.64,.24,z,.116,.45,.116);
        if(detail)this.box(0x445155,side*1.64,.125,z,.155,.25,.155);
      }
      this.box(0,side*1.64,1.35,-.06,.019,2.1,1.11,this.panes);
      this.box(trim,side*1.64,1.18,-.06,.027,.053,1.12);
      this.box(0,side*.82,1.35,-.66,1.57,2.1,.018,this.panes);
      this.box(trim,side*.82,1.18,-.66,1.57,.061,.027);
      this.box(stainless,side*.82,1.26,-.66,1.57,.015,.027);
      this.box(ink,side*1.64,2.39,-.05,.083,.105,1.41);
      this.box(ink,side*1.64,.315,-.06,.052,.065,1.13);
      if(detail) {
        this.box(stainless,side*1.64,1.26,-.06,.027,.015,1.12);
        this.box(ink,side*.82,.315,-.66,1.57,.065,.065);
        this.rod(stainless,.037,side*1.64,1.96,.53,side*1.64,2.39,.07);
        for(const z of [-.52,.39])for(const y of [.465,2.11])
          this.box(stainless,side*1.64,y,z,.049,.063,.066);
      }
    }
    this.box(ink,0,1.24,-.66,.052,2.48,.06);
    this.box(ink,0,2.51,0,3.51,.11,1.47);
    this.box(0x8e9f9e,0,2.58,0,3.55,.045,1.5);
    if(detail) for(let x=-1.4;x<1.5;x+=.35) {
      this.box(stainless,x,2.607,0,.018,.017,1.45);
      this.box(0x7b8682,x,2.448,-.04,.03,.02,1.35);
    }
    if(data?.[1])for(const x of [-.78,.78]) {
      this.box(0x526566,x,2.42,-.13,1.46,.053,.159);
      this.box(0xfff0d7,x,2.387,-.13,1.396,.028,.116,this.boxes,finish.lamp);
    }
    // Keep the full fascia ahead of the .75 m roof lip.
    this.box(ink,0,2.4,.722,3.53,.58,.084);
    this.box(stainless,0,2.688,.719,3.548,.022,.09);
    this.box(0x394956,0,2.112,.719,3.548,.023,.09);
    this.label(slot,'shelter-name',0,2.4,.767,3.46,.535);
    // One double-sided print covers the diagram and optional destination
    // list together. On a stop without a reliable direction, retain only
    // the centred network map. Keep the backing behind both printed faces.
    const w=card?2.72:1.36, face=card?'shelter-card':'shelter-map';
    this.box(ink,0,1.68,-.59,w+.095,1.018,.067);
    this.box(stainless,0,1.68,-.549,w+.046,.966,.022);
    this.label(slot,face,0,1.68,-.53,w,.918);
    // The back print sits outside the centre mullion and pane. Otherwise
    // the mullion and tinted safety strip would cut through the diagram.
    this.box(ink,0,1.68,-.702,w+.095,1.018,.018);
    this.label(slot,face,0,1.68,-.715,w,.918,true);
    if(detail) for(const side of [-1,1]){
      this.box(trim,side*(w*.5+.04),1.68,-.563,.024,1.013,.099);
      this.box(0x273f49,side*1.761,2.536,0,.024,.159,1.455);
      this.box(stainless,side*1.76,2.60,0,.03,.025,1.46);
    }
    if (row[7]) {
      const y = floor + .46;
      for (const x of [-.94,.94]) {
        this.box(ink,x,y/2,-.34,.071,y,.35);
        this.box(ink,x,y+.14,-.613,.041,.46,.048);
        this.box(ink,x,y-.05,-.388,.064,.054,.483);
        if(detail){
          this.rod(ink,.019,x,y,-.19,x,y+.228,-.19);
          this.rod(ink,.019,x,y+.228,-.19,x,y+.228,-.55);
        }
      }
      for (let i=0;i<4;i++) this.box(i%2?0x996240:0xb47b50,0,y,-.52+i*.113,2.24,.052,.098,this.boxes,finish.slat);
      for (const offset of [.19,.322]) this.box(0xa9744c,0,y+offset,-.57,2.24,.11,.045,this.boxes,finish.slat);
    }
    if(data?.[2]){
      // Keep the receptacle inside the surveyed shelter envelope.
      this.box(ink,1.401,floor+.385,-.036,.356,.768,.401,this.boxes,finish.bin);
      this.box(trim,1.401,floor+.731,-.036,.378,.07,.424);
      this.box(0x131c22,1.401,floor+.772,-.036,.286,.018,.304);
      if(detail)for(let i=-2;i<=2;i++)this.box(0x5f7479,1.401+i*.061,floor+.38,.169,.028,.54,.012);
    }
  }
  private rod(color: number, width: number, x: number,y: number,z: number, a: number,b: number,c: number) {
    this.dir.set(a-x,b-y,c-z);
    this.dummy.scale.set(width,this.dir.length(),width);
    this.dummy.position.set((a+x)*.5,(b+y)*.5,(c+z)*.5);
    this.dummy.quaternion.setFromUnitVectors(this.axis, this.dir.normalize());
    this.rodSurface.tags.setX(this.rods.count,color===stainless?1:0);
    this.put(this.rods,color);
  }
  private rack(row: SiteRow, distance: number, battery: boolean) {
    const count = Math.min(3,Math.ceil(Number(row[6])/2));
    const detailed = distance < (battery ? 34 : 62);
    if (count<1) return;
    // The two wheel contacts can straddle a clipped walk, even if the OSM
    // centre is on the lower path. Sample the attached paving shared with
    // the walking camera, including the neighbouring cell at tile edges.
    const frame=this.frame.elements, fallback=frame[13];
    let floor=fallback;
    if (this.paving) for (let i=0;i<count;i++) {
      const offset=(i-Math.floor(count/2))*.61+.18;
      for (const dx of [-.53,.53]) {
        const u=frame[12]+frame[0]*dx+frame[8]*offset;
        const v=frame[14]+frame[2]*dx+frame[10]*offset;
        const g=this.paving.raisedPavingAt(u,v);
        if(g) floor=Math.max(floor,Math.min(fallback+.16,topAt(g,u,v)));
      }
    }
    frame[13]=floor+.008;
    // One level fixing bed. Recess its bottom below the lower path so
    // neither the tyres nor the steel anchors float across the level change.
    this.box(0x89877f,0,-.14,count===2?-.305:0,1.88,.28,count*.61-.026,this.boxes,finish.bed);

    for (let i=0;i<count;i++) {
      const z = (i - Math.floor(count/2)) * .61;
      if (!detailed) {
        for (const x of [-.366,.366]) this.rod(stainless,.025,x,-.22,z,x,.78,z);
        this.rod(stainless,.025,-.381,.775,z,.381,.775,z);
        continue;
      }
      for (const k of [-1,1]) {
        const x=k*.366;
        this.rod(stainless,.025,x,-.22,z,x,.707,z);
        this.rod(stainless,.025,x,.692,z,.341*k,.759,z);
        this.rod(stainless,.025,.351*k,.748,z,.283*k,.775,z);
        this.rod(0x373f46,.068,x,-.01,z,x,.021,z);
        this.rod(0xf4eddb,.026,x,.54,z,x,.603,z);
      }
      this.rod(stainless,.025,-.296,.775,z,.296,.775,z);
    }
    if (!detailed) return;
    // These are scenery, not live occupancy. Leave space for the handlebars
    // and pedal travel on either side of the post, inside the surveyed slot.
    const palette=[0x177589,0xd24e32,0x276752,0xd49724,0x4566ae,0x96364b];
    const occupied = count===3 && !battery && distance<36 ? 2 : 1;
    for(let i=0;i<occupied;i++) {
      this.dummy.position.set(0,0,.18-i*.61);
      this.dummy.rotation.set(0, (row[0]+i)%2 ? Math.PI : 0,0);
      this.dummy.scale.setScalar(1);
      this.put(this.bikes,palette[(row[0]+i*5)%palette.length]);
    }
  }

  update(seconds: number, viewer?: Point | null, battery = false) {
    if (this.dead || !viewer) return;
    if (battery===this.lastBattery && seconds>=this.last && seconds-this.last<.2 &&
        Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<8) return;
    this.lastX=viewer.x; this.lastZ=viewer.z; this.lastBattery=battery;
    this.last = seconds;
    this.taxis.update(viewer, battery);
    for (const mesh of this.batches) mesh.count = 0;
    const bus = this.stops(viewer,battery?95:185,battery?8:signLimit);
    const racks = this.stands(viewer,battery?53:95,battery?4:rackLimit);
    const slots = this.refresh(bus);
    let slot=0;
    this.seats.length=0;
    for (const {x,z,row} of [...bus,...racks]) {
      const rack = row[4] === 'rack';
      this.frame.makeRotationY(row[3]);
      const base=groundHeight(x,z)+(row[4]==='shelter'?.045:row[10]);
      this.frame.setPosition(x,base,z);
      if(row[4]==='shelter'&&row[7]){
        const yaw=row[3];
        this.seats.push({id:row[0],x:x-.35*Math.sin(yaw),y:this.frame.elements[13]+row[10]-.045+.486,
          z:z-.35*Math.cos(yaw),yaw,shelter:true});
      }
      if (rack) this.rack(row,Math.hypot(viewer.x-x,viewer.z-z),battery);
      else this.stop(row,slots[slot++],Math.hypot(viewer.x-x,viewer.z-z)<(battery?34:62));
    }
    this.panels.geometry.getAttribute('panelRect').needsUpdate=true;
    this.surfaces.tags.clearUpdateRanges();
    if(this.boxes.count){
      this.surfaces.tags.addUpdateRange(0,this.boxes.count);
      this.surfaces.tags.needsUpdate=true;
    }
    this.rodSurface.update(battery,viewer);
    this.boxes.castShadow=!battery;
    for (const mesh of this.batches) {
      mesh.visible = !!mesh.count;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  retire() { this.taxis.retire(); this.dead = true; this.group.visible = false; }
  dispose() {
    if(!this.group.children.length)return;
    this.retire(); this.taxis.dispose(); this.group.removeFromParent();
    for (const mesh of this.batches) { mesh.geometry.dispose(); mesh.dispose(); }
    this.rodSurface.dispose(); this.surfaces.material.dispose(); this.enamel.dispose(); this.glazing.dispose(); this.print.dispose(); this.matte.dispose(); this.texture?.dispose();
    this.group.clear();
  }
}
