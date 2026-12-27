import { lowRiseFinish, lowRiseFront } from '../tirana-neighbourhood/lowRiseFacade';
import { windowRows } from '../tirana-neighbourhood/buildingAppearance';
import { coveredTo,firstExposedRow,type PartyWalls } from '../tirana-neighbourhood/partyWalls.mjs';
import { CIVIC_EXTERIORS } from '../tirana-city-source/CivicExteriorSites';
import { cityFacadeCharacter } from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import { allowsGenericOpenings,regionalWindowBayDimensions,regionalWindowHeight } from '../tirana-neighbourhood/wallWindows.mjs';
import { mappedEntrance,mappedFacadeStoreys } from '../tirana-city-completion/facadeCore.mjs';
import { eastOwnsWall } from '../tirana-tabakeve/eastAnchors.mjs';
import { mappedApartmentWindowRows } from '../tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import { facadeEdges } from '../tirana-city-source/sourceCore.mjs';
import { containsPoint } from '../tirana-landmarks/nativeLocations.mjs';
import { buildingGround } from '../tirana-east/terrainCore.mjs';
import { studentEntrance } from '../tirana-east/studentResidences';
import { housingProfile } from '../tirana-east/housingCore.mjs';
export type ShopOpening = ReturnType<typeof import('../tirana-street-life/shopWindows.mjs').storefrontOpenings>;
export type Detail = { model: string; x: number; y: number; z: number; yaw: number; sx: number; sy: number };
// Source-frame focus areas. Radii select visual detail, never move mapped geometry.
export const REGIONS = [
  { id: 'farke', x: 4900, z: 2100, radius: 1800 },
  { id: 'surrel', x: 7331.41, z: -528.61, radius: 1800 },
  { id: 'studenti', x: 1313.55, z: 895.19, radius: 650 },
  { id: 'njesia-2', x: 959.78, z: 181.98, radius: 260 },
  { id: 'depo-ujit', x: 2440, z: 590, radius: 850 },
  { id: 'grand-budi', x: 1300, z: 450, radius: 580 }
];
export function regionAt(x: number, z: number) {
  return REGIONS.map(r => ({ r, d: Math.hypot(x-r.x,z-r.z)/r.radius })).filter(v => v.d < 1).sort((a,b) => a.d-b.d)[0]?.r.id;
}
/** Finite facade operations. Roof items require a genuinely interior flat roof point. */
export function buildingDetails(b: any, overlapsShop?: ShopOpening, partyWalls?:PartyWalls): Detail[] {
  if (!allowsGenericOpenings(b)) return [];
  const result: Detail[] = [], base = buildingGround(b);
  const walls = facadeEdges(b.p);
  const profile = housingProfile(b);
  const dressed = !!profile, campus = profile?.kind==='campus';
  const door = mappedEntrance(b,walls);
  const splitEntry = door ?? (campus ? studentEntrance(b.id,walls) : undefined);
  // Match facadeModules on ties (last longest edge). Keep the porch,
  // its doorway and the neighbouring sills on the same face.
  const edges = walls.filter(e=>e.length>3).sort((a,b)=>b.length-a.length);
  // The fitted house and campus kits instead keep the first longest edge.
  if(!dressed&&edges.length){
    const front=walls.reduce((a,c)=>a.length>c.length?a:c);
    const i=edges.indexOf(front);
    if(i>0)[edges[0],edges[i]]=[front,edges[0]];
  }
  edges.length=Math.min(4,edges.length);
  const add = (model:string,x:number,y:number,z:number,yaw=0,sx=1,sy=1) => result.push({model,x,y:y+base,z,yaw,sx,sy});
  const apartments = !!mappedApartmentWindowRows(b);
  const grid = apartments || dressed || CIVIC_EXTERIORS.has(String(b.id)) ? null : mappedFacadeStoreys(b);
  const style = grid ? cityFacadeCharacter(b) : null;
  // A yard may keep its own entrance and pane spacing. Even there,
  // regional frames should follow the glass already painted on the shell.
  const lowRows = b.neighbourhood&&!b.eastern&&!dressed&&b.h<=4.45 ? windowRows(b) : [];
  const low = lowRows.length ? lowRiseFinish(b,lowRows) : 0;
  const front = lowRiseFront(b,low);
  const aligned = grid ?? (low ? lowRows : null);
  for (const [index,e] of edges.entries()) {
    // The dedicated upper-floor layer includes its own corner trims and
    // downpipes. Keep the roof and neighbouring faces on the original kit.
    if (eastOwnsWall(b,e)) continue;
    const covered=coveredTo(partyWalls?.get(e.a),base);
    if(covered>=b.h-.02)continue;
    const place = (model:string,u:number,y:number,offset=.06,sx=1,sy=1) => add(model,e.a[0]+e.ux*u+e.nx*offset,y,e.a[1]+e.uz*u+e.nz*offset,e.yaw,sx,sy);
    // Keep the existing porch and pipe kit off the entrance node, even if
    // its wall is shorter than the four longest edges selected above.
    const reserved=(u:number,w:number)=>{
      const x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u;
      return splitEntry && Math.hypot(x-splitEntry.x,z-splitEntry.z)<(door?1.375*door.scaleX:1.75)+w/2+.1 ||
        overlapsShop?.(b.id,x,z,e.nx,e.nz,w);
    };
    // Keep a higher roof's gutter, but never run a full-height pipe or
    // a ground-level fitting through the neighbouring building.
    const entry=!door&&!dressed&&index===0&&covered<0&&(b.h<14 || e.length>5&&(b.minHeight||0)<.2);
    if(covered<0){
      // A full-width, 50 cm high plinth otherwise runs through the glass.
      // Surveyed entrances sit on a vertex shared by two straight spans.
      const half = door ? 1.4*door.scaleX : campus ? 1.75 : dressed ? .95 : 1.4;
      const start=splitEntry&&splitEntry.x===e.a[0]&&splitEntry.z===e.a[1]?half:0;
      const end=splitEntry&&splitEntry.x===e.b[0]&&splitEntry.z===e.b[1]?e.length-half:e.length;
      // The house/campus kit owns its door. Only cut the plinth here.
      if(entry||(dressed&&!splitEntry&&index===0&&e.length>4)){
        const side=e.length/2-half;
        place('plinth',side/2,0,.1,side);
        place('plinth',e.length-side/2,0,.1,side);
      }else place('plinth',(start+end)/2,0,.1,end-start);
    }
    place('gutter',e.length/2,b.h-.08,.17,e.length);
    if(covered<0&&!reserved(.22,.13))place('downpipe',.22,0,.15,1,b.h);
    // The apartment layer already matches the storey tags. A second grid
    // capped at eight floors clips its windows, AC boxes and balcony rails.
    if (apartments) continue;
    // Keep the regional budget, but select actual bays rather than stretching
    // six columns or eight tiers over a larger, explicitly mapped facade.
    // On short civilian shells, share the actual glass plane on every
    // exposed side. Avoid a second, wider grid cutting through its mullions.
    const entrance=front?.start===e.a?front:undefined;
    const span=entrance??(aligned ? regionalWindowBayDimensions(e.length,style) : null);
    const floors = Math.max(1,Math.min(8,aligned?.length ?? Math.round(b.levels||b.h/3.2))), step=b.h/floors;
    const columns=span?.columns ?? Math.floor(e.length/3.6);
    const bays = Math.min(6,columns);
    const first=aligned?firstExposedRow(aligned,covered):0;
    for(let floor=first;floor<floors;floor++)for(let col=0;col<bays;col++){
      const slot=span?Math.floor((col+.5)*columns/bays):col;
      const u=entrance?(slot+.5-entrance.inset)*entrance.pitch:(slot+.5)*e.length/(span?columns:bays);
      const y=aligned?.[floor].y ?? step*floor+Math.min(1.65,step*.52);
      if(y+.95>b.h||y-.95<=covered+.02)continue;
      // Bespoke two-storey glazing also owns its upper sill, balcony
      // and AC space. Ordinary ground-floor tenants keep the upper grid.
      if(floor>0&&overlapsShop?.upper?.(b.id,e.a[0]+e.ux*u,e.a[1]+e.uz*u,e.nx,e.nz,2.1))continue;
      if(aligned&&span&&!floor){
        // The city kit already owns the upper panes. Keep the ground kit
        // and place its sill outside any existing door or storefront.
        const width=span.glassWidth/1.4;
        const height=regionalWindowHeight(aligned[floor].height,style)/1.5;
        const porch=entry&&Math.abs(u-e.length/2)<1.5+.9*width;
        // Seat the baked blue pane at +.04, behind the streamed room
        // glass (+.055) but in front of plaster. The mullion starts at +.07.
        if(!porch&&!reserved(u,1.8*width))place('window',u,y,low?-.08:.06,width,height);
      }else if(!aligned&&!dressed){
        // 1.4 m half-canopy, 0.9 m half-sill and 0.1 m clearance.
        // Omit the centre slot on odd runs. On even runs move just the
        // inner pair within their cells, keeping full-sized frames.
        let centre=u;
        if(entry&&!floor&&Math.abs(u-e.length/2)<2.4){
          if(bays%2)continue;
          centre=e.length/2+(col<bays/2?-2.4:2.4);
        }
        if(floor>0||!reserved(centre,1.8))place('window',centre,y);
      }
      if(floor>0&&col%3===1&&!dressed)place('balcony',u,y-.93,.1);
      if(floor>0&&col%3===0)place('ac',u+(span?e.length/columns*.36:.95),y-.45,.08);
    }
    // The two canopies both end at 2.66 m. Clear the door lintel's top
    // plane by 1 cm without raising the porch step off the pavement.
    if(entry&&b.h<14&&!reserved(e.length/2,2.75))place('porch',e.length/2,0,.06,1,2.67/2.66);
  }
  const x=b.p.reduce((s:number,p:number[])=>s+p[0]/b.p.length,0),z=b.p.reduce((s:number,p:number[])=>s+p[1]/b.p.length,0);
  if(b.roofShape==='flat' && !b.holes?.length && containsPoint(x,z,b.p))add('tank',x,b.h+.04,z);
  return result;
}
