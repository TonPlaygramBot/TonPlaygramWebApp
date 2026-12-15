import {reviewedRetailSites} from './reviewedRetailSites.mjs';
import {BAR_WEST_ID} from './boulevardBusinesses.mjs';

// Art direction by mapped use. No tenant identity, coordinates or guessed
// opening times in the texture. Unrelated and bespoke fronts keep their art.
const kinds = new Map([
  [['cafe','coffee','bar','pub'], [0,1]],
  [['restaurant','food_court'], [2,3]],
  [['fast_food'], [3]],
  [['bakery'], [4]],
  [['pastry','confectionery','ice_cream','chocolate'], [5]],
  [['greengrocer','marketplace'], [6]],
  [['supermarket','convenience','grocery','beverages'], [7]],
  [['pharmacy'], [8]],
  // OSM chemist sells personal care products. Keep prescription crosses
  // out of both the back room and the close-up counter for this trade.
  [['chemist'], [7]],
  [['clothes','fashion','boutique','shoes','baby_goods','fashion_accessories'], [9]],
  [['hairdresser','barber','beauty'], [10]],
  [['florist'], [11]],
  [['retail','office','bank','bureau_de_change','clinic','dentist','doctors','optician','travel_agency',
    'office_insurance','office_lawyer','office_estate_agent','office_notary','office_travel_agent',
    'post_office','money_transfer','car_rental','driving_school','office_company','office_telecommunication',
    'office_it','office_accountant','office_courier','office_graphic_design','office_water_utility',
    'office_energy_supplier','coworking_space','language_school'], [11]]
].flatMap(([uses,tiles]) => uses.map(use => [use,tiles])));

// Reuse the lit back room, then add the correct merchandise in a second
// depth plane. Keep all fittings behind the glazing and clear of the door.
const displays=new Map([
  [['craft_electronics_repair','mobile_phone','computer','electronics','telecommunication','camera','video_games'],11,1],
  [['library','books','stationery','gift','variety_store','copyshop'],7,2],
  [['jewelry','watches','perfumery','cosmetics'],9,3],
  // Reuse the western streets' fitted cases behind ordinary shop glass.
  [['dry_cleaning','tailor'],11,4],
  [['car_parts','tyres','car'],11,5],
  [['furniture','bed','interior_decoration'],11,6],
  [['photo','art'],11,7],
  [['shoe_repair','craft_shoemaker'],11,9],
  [['butcher','deli'],7,10],
  [['seafood'],7,11],
  [['dairy','cheese'],7,12]
].flatMap(([uses,tile,fitting])=>uses.map(use=>[use,{tile,fitting}])));

// Applied only to the fixed panes of an ordinary mapped service window.
// Keep doors, special shop kits and custom openings clear.
const finishes = new Map([
  [['clinic','doctors','dentist','optician'],1],
  [['bank','bureau_de_change','money_transfer','post_office'],2],
  [['office','travel_agency','car_rental','driving_school','language_school','coworking_space'],3]
].flatMap(([uses,finish])=>uses.map(use=>[use,finish])));

// Cell order matches shopDisplaySVG. Use the recorded trade, never a
// substring from the shop's name or a guess from a neighbour.
const showcases=new Map([
  ['cafe','coffee'], ['restaurant','food_court','fast_food'],
  ['bakery','pastry','confectionery','chocolate'], ['greengrocer','marketplace'],
  ['supermarket','convenience','grocery','beverages'], ['pharmacy','chemist'],
  ['hairdresser','barber'], ['bar','pub'],
  // The second page is independent so food-only blocks never decode it.
  ['clothes','fashion','boutique'], ['shoes'],
  ['mobile_phone','telecommunication'], ['computer','electronics','video_games'],
  ['florist'], ['beauty','perfumery','cosmetics'],
  ['books','library','stationery','copyshop'], ['jewelry','watches']
].flatMap((uses,i)=>uses.map(use=>[use,i])));

// Separate page so a workshop never inherits a food or fashion trade sign.
// Its positions match shopDisplayParts(2), including the second depth plane.
const workshops=new Map([
  ['bicycle'], ['hardware','doityourself'], ['appliance'], ['laundry'],
  ['paint'], ['lighting','electrical'], ['houseware'], ['sports','fitness_centre','sports_centre']
].flatMap((uses,i)=>uses.map(use=>[use,i])));

// The fourth page replaces generic office displays on confirmed service
// windows. Only the fixed glazing is dressed. The original finish, room,
// opening hours and shutter are independent of the display.
const services=new Map([
  ['optician'], ['travel_agency','office_travel_agent'], ['office_estate_agent'],
  ['post_office','office_courier'], ['car_rental'], ['ice_cream'], ['gift'],
  ['bureau_de_change']
].flatMap((uses,i)=>uses.map(use=>[use,i])));

// The drawing behind the glass may be shared by related businesses.
// Only print a trade name where the mapped use actually supports it.
const glassTrades = new Set([
  'cafe','coffee','restaurant','bakery','greengrocer','supermarket','pharmacy',
  'hairdresser','bar','pub','clothes','fashion','boutique','shoes','mobile_phone',
  'electronics','florist','beauty','books','jewelry'
]);

function shopSeed(id) {
  let seed = 2166136261;
  for (const ch of id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  return seed;
}

export function shopRoom(site) {
  if (!site.buildingId || site.visualStyle || site.facadeEntrance ||
      site.placementMatch === 'estimated-adjacent-footprint') return null;
  const use=site.shop||site.kind;
  const display=displays.get(use),options=kinds.get(use),workshop=workshops.get(use);
  if (!options&&!display&&workshop===undefined) return null;
  const seed=shopSeed(site.id),flip=(seed&32)!==0;
  if (workshop!==undefined) return {tile:11,flip,workshop};
  return display ? {...display,flip} : {tile:options[(seed >>> 8) % options.length],flip};
}

// The 4m Blender insert uses the same two panes in each trade kit. Values
// come from the glazing primitive's local bounds, before site width scaling.
const blenderGlass = [
  {p:[-.72,1.5,.09],s:[2.05,2.62,.06]},
  {p:[1.04,1.46,.09],s:[1.17,2.55,.06]}
];

export function windowPlan(site, parts, customRoom) {
  const room=customRoom===undefined?shopRoom(site):customRoom;
  if (!room) return;
  const windows = parts ? parts.filter(p => p.shape === 'glass' || p.shopGlass) : blenderGlass;
  if (!windows.length) return;
  // Use one continuous opening, including the gaps behind mullions. The
  // image must not restart at the door, even on a three-pane storefront.
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const {p:[x,y],s:[w,h]} of windows) {
    left = Math.min(left,x-w/2); right = Math.max(right,x+w/2);
    bottom = Math.min(bottom,y-h/2); top = Math.max(top,y+h/2);
  }
  const width = right-left, height = top-bottom;
  const panes = windows.map(({p:[x,y,z],s:[w,h,d]}) => ({
    x, y, z:z+d/2+.003, w, h,
    u:(x-left-w/2)/width, v:(y-bottom-h/2)/height, du:w/width, dv:h/height
  }));
  // Some kits draw two leaves with one glazing plane and a narrow
  // upright in front. Keep labels on one side of the actual mullion.
  if (parts) for (const pane of panes) {
    if (parts.some(({shape,p,s})=>shape==='box' && s[0]<.09 && s[1]>pane.h*.67 &&
        Math.abs(p[0]-pane.x)<.025 && Math.abs(p[1]-pane.y)<.25 && p[2]+s[2]/2>pane.z))
      pane.split=true;
  }
  const plan={...room, width:parts ? width : width*site.width/4, height, panes};
  // The standard kits all end with the door. West's two fixed panes and
  // the Laguna serving hatch are bespoke openings with their own dressing.
  if (panes.length>1 && !customRoom && site.id!==BAR_WEST_ID && !site.visualStyle) {
    const use=site.shop||site.kind;
    const finish=finishes.get(use)??(use?.startsWith('office_')?3:0);
    if (finish) plan.finish=finish;
    const service=services.get(use);
    if(service!==undefined) plan.service=service;
    if (room.workshop!==undefined||service!==undefined) plan.palette=shopSeed(site.id)>>>30;
    const showcase=showcases.get(use);
    if (showcase!==undefined) {
      plan.showcase=showcase;
      if (glassTrades.has(use)) plan.etching=showcase;
      // High bits are independent of the existing left/right flip.
      if (showcase>=8) plan.palette=shopSeed(site.id)>>>30;
    }
    // The orange bicycle outside Pilot.al belongs to DibraTrade. Leave
    // that silhouette clear and hang only the wheel rack behind it.
    if (use==='chemist' || (use==='bicycle' && site.id==='node/4464782049' &&
        site.buildingId==='1197088779')) plan.shelvesOnly=true;
  }
  return plan;
}

// Narrow shop frames in timber, painted aluminium or bronze. Only detail
// existing entrances and canvas, never add a new projecting cover.
export function shopTrim(site, plan, parts) {
  const trim = [];
  const edge = (color,x,y,z,w,h,d,pitch=0) =>
    trim.push({shape:'box',color,p:[x,y,z],s:[w,h,d],pitch});
  const w=site.width;
  const scale=site.shallowMount ? .62 : 1;
  const door=plan.panes.at(-1);
  const food=plan.tile<=5, bronze=food?0xc6a674:0x9a9e99;
  const frame=food?(plan.flip?0x393634:0x47443a):0x424b4c;
  const reveal=scale*.31;
  // Roll-formed outer stiles and a recessed brass kick plate.
  for (const sign of [-1,1]) {
    edge(frame,sign*(w/2-.059),1.455,reveal,.079,2.83,.061*scale);
    edge(bronze,sign*(w/2-.096),1.455,reveal+.026*scale,.014,2.78,.014*scale);
    edge(frame,door.x+sign*(door.w/2-.02),1.402,reveal,.043,2.62,.053*scale);
  }
  edge(frame,door.x,.17,reveal,door.w-.06,.134,.032*scale);
  edge(bronze,door.x,.23,reveal+.019*scale,door.w-.06,.016,.012*scale);
  // Dress the existing pull instead of drawing a second, offset handle
  // when approaching a shop. The washers sit on the displayed glass.
  for (const grip of parts) {
    if (!grip.doorPull) continue;
    const [x,y,z]=grip.p;
    edge(bronze,x,y,z,.03,.25,.03*scale);
    for (const side of [-1,1]) edge(frame,x,y+side*(grip.s[1]/2-.044),door.z,.048,.048,.012*scale);
  }
  // Woven valance piping and seams lie on the original sloping canvas.
  const shade=parts.find(p=>p.pitch===.12 && p.s[2]>.7);
  if (shade && !site.shallowMount) {
    const span=shade.s[0], depth=shade.s[2];
    const valance=parts[parts.indexOf(shade)+1];
    const outer=valance.p[2]+valance.s[2]/2+.002;
    const braid=0xdec9a2;
    for (const side of [-1,1]) {
      edge(braid,side*(span/2-.07),2.818,shade.p[2]+.005,.027,.006,depth-.025,.12);
      edge(braid,side*(span/2-.07),valance.p[1],outer,.027,.147,.006);
    }
    edge(braid,0,valance.p[1]-.052,outer,span-.04,.018,.006);
    for (const side of [-1,1]) edge(0x373c3d,side*span*.4,2.642,.18+depth*.38,.026,.026,depth*.8,-.18);
  }
  return trim;
}

// Racing's procedural apartment walls have deep sills and projecting rails.
// Reserve only the actual tenant span on its host wall, including the fascia.
// This runs once when baking the city's static batches, never per frame.
export function storefrontOpenings(sites, blocked) {
  const byHost = new Map();
  for (const site of reviewedRetailSites(sites)) {
    if (!site.buildingId || site.wallPlaque || blocked?.(site.x,site.z,Math.max(4,site.width))) continue;
    const id=String(site.buildingId);
    if (!byHost.has(id)) byHost.set(id,[]);
    byHost.get(id).push({x:site.x,z:site.z,nx:Math.sin(site.yaw),nz:Math.cos(site.yaw),half:site.width/2});
  }
  return (id,x,z,nx,nz,width) => {
    const openings=byHost.get(String(id));
    if (!openings) return false;
    for (const o of openings) {
      if (nx*o.nx+nz*o.nz<.97) continue;
      const dx=x-o.x, dz=z-o.z;
      if (Math.abs(dx*nx+dz*nz)<.6 && Math.abs(dx*nz-dz*nx)<o.half+width/2+.06) return true;
    }
    return false;
  };
}
