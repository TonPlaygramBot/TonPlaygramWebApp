export {reviewedSurface} from '../tirana-environment/reviewedSurface.mjs';
// These are authored visual treatments anchored to exact road names in WORLD,
// not surveyed material claims. See docs/tirana-corridor-appearance.md.
import {kodraRoadFinish,KODRA_COMPACTED} from './kodraPriftit.mjs';
import {isKalajaPromenade,KALAJA_PAVING_ID} from './kalajaPromenade.mjs';
import {nwCorridorGroundMaterialId} from './nwCorridorGroundMaterial.mjs';
import {southWestRoadFinish} from './southWestRoadFinish.mjs';
const keys=new Map([
 ['bulevardi deshmoret e kombit',1],
 ['bulevardi bajram curri',2],['bulevardi gjergj fishta',2],
 ['rruga e kavajes',3],
 ['rruga e durresit',4],
 ['rruga ali demi',5],['rruga petro nini luarasi',5],
 ['bulevardi zogu i pare',6],['bulevardi i ri',7],['rruga todi shkurti',8],
 ['rruga mine peza',9],['rruga bardhyl',10],['sheshi brryli',11],['ura te brryli',11],
 ['rruga myslym shyri',14],
]);
// Exact service ways in the retained ODbL archive; never infer material from
// the street name alone. Palette IDs reuse the existing shader branches.
const TODI_SERVICE_FINISHES=new Map([
 ['467735895',['compacted',KODRA_COMPACTED]],
 ['1306937792',['compacted',KODRA_COMPACTED]],
 ['713456858',['concrete',12]],
]);
const bllokuRoutes=new Set(['rruga brigada viii','rruga pjeter bogdani','rruga ismail qemali',
 'rruga abdyl frasheri','rruga andon zako cajupi','rruga sami frasheri','rruga ibrahim rugova']);
const cleanName=name=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export const BLLOKU_SURFACE_BOUNDS=Object.freeze([-540,550,24,1020]);
const memo=new Map();
export function corridorMaterialId(name){
 if(typeof name!=='string'||!name)return 0;
 if(memo.has(name))return memo.get(name);
 const id=keys.get(cleanName(name))||0;
 if(memo.size<1024)memo.set(name,id);
 return id;
}

/** Select source-confirmed surface subtypes without changing road geometry. */
export function baseCorridorRoadMaterialId(road,sidewalk=false){
 if(isKalajaPromenade(road))return KALAJA_PAVING_ID;
 const kodra=kodraRoadFinish(road);
 if(kodra)return kodra;
 const family=corridorMaterialId(road?.name);
 if(family===8&&!sidewalk&&!road.walk&&!road.bridge&&!road.tunnel&&
   (road.highway??road.tags?.highway)==='service'){
  const finish=TODI_SERVICE_FINISHES.get(String(road.way));
  if(finish&&road.tags?.surface===finish[0])return finish[1];
 }
 if(!family&&typeof road?.name==='string'&&bllokuRoutes.has(cleanName(road.name))&&road.a&&road.b){
  const x=(road.a[0]+road.b[0])*.5,z=(road.a[1]+road.b[1])*.5;
  const [xmin,zmin,xmax,zmax]=BLLOKU_SURFACE_BOUNDS;
  if(x>=xmin&&x<=xmax&&z>=zmin&&z<=zmax)return 15;
 }
 // The main Durrësit carriageway is asphalt. Only source-tagged drive
 // surfaces receive concrete; pedestrian paving uses its own existing pass.
 if(family===4&&!sidewalk&&!road.walk&&road.tags?.surface==='concrete')return 12;
 // The named Brryli approaches remain an asphalt treatment, not another deck.
 if(family===11&&road.bridge)return 13;
 return family;
}

/** Preserve the authored selectors as authority; source-tagged western art
 * fills empty ground-carriageway slots only, with no surface physics changes. */
export function corridorRoadMaterialId(road,sidewalk=false){
 const existing=baseCorridorRoadMaterialId(road,sidewalk);
 if(existing||sidewalk)return existing;
 const flagged=v=>v!=null&&![false,0,'0','no',''].includes(v);
 if(['bridge','tunnel','layer','covered','ford','walk','cycle'].some(k=>flagged(road?.[k])||flagged(road?.tags?.[k])))return 0;
 if([road?.access,road?.tags?.access,road?.motorVehicle,road?.tags?.motor_vehicle]
  .some(v=>v!=null&&!['yes','designated','permissive'].includes(v)))return 0;
 return nwCorridorGroundMaterialId(road)||southWestRoadFinish(road);
}

// Rendering-only fallback IDs. The named corridor and archive selectors above
// remain the authority. Do not infer a material from a width or a street name.
export const STREET_FINISH=Object.freeze({
 concrete:19, compacted:20, paving:21, steps:22, residential:23, driveway:24, parking:25
});
export function streetSurfaceStyle(road,sidewalk=false) {
 const authored=corridorRoadMaterialId(road,sidewalk);
 // The compact centre's name-based tint predates the mapped finishes.
 // A positive material at the exact edge wins on that surface alone.
 if(road?.reviewedSurface&&(!sidewalk||road.walk)&&authored!==KALAJA_PAVING_ID){
  if(road.walk&&road.tags.highway==='steps')return STREET_FINISH.steps;
  const material=road.tags.surface;
  if(!road.walk&&road.tags.bond==='herringbone')return 22;
  if(material==='paving_stones'||material==='sett'||material==='cobblestone')return STREET_FINISH.paving;
  if(material==='concrete'||material==='concrete:plates')return STREET_FINISH.concrete;
  if(['compacted','gravel','fine_gravel','unpaved','ground','dirt'].includes(material))return STREET_FINISH.compacted;
 }
 // A generated apron is not evidence of the adjacent carriageway's surface.
 if(authored||!road||road.bridge||road.tunnel||(sidewalk&&!road.walk))return authored;
 const tags=road.tags,highway=road.highway??tags?.highway;
 if(road.walk&&highway==='steps')return STREET_FINISH.steps;
 switch(tags?.surface??road.surface){
  case 'concrete':case 'concrete:plates':return STREET_FINISH.concrete;
  case 'compacted':case 'gravel':case 'fine_gravel':case 'unpaved':case 'ground':case 'dirt':
   return STREET_FINISH.compacted;
  case 'paving_stones':case 'sett':case 'cobblestone':return STREET_FINISH.paving;
  case undefined:case null:case 'asphalt':case 'paved':break;
  default:return 0;
 }
 if(road.walk)return 0;
 if(highway==='residential')return STREET_FINISH.residential;
 if(highway==='service'){
  const kind=tags?.service??road.service;
  if(kind==='driveway')return STREET_FINISH.driveway;
  if(kind==='parking_aisle')return STREET_FINISH.parking;
 }
 return 0;
}

/** The second byte interpolates from -1 to +1 across a carriageway. On
 * pedestrian steps it instead counts visual treads along the segment.
 * Nothing changes the heightfield, collisions or the source way. */
export function streetProjection(r,style) {
 const steps=!!r.walk&&style===STREET_FINISH.steps;
 // Keep the photographed bands along Murat Toptani. The footpath
 // through the gate uses the same stones without a striped edge.
 const promenade=r.walk&&style===KALAJA_PAVING_ID&&r.name==='Shëtitorja Murat Toptani';
 if(r.bridge||r.walk&&!steps&&!promenade)return;
 const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
 if(!(length>=.01&&r.w>0))return;
 const scale=steps?Math.min(254,Math.max(1,Math.round(length/.32)))/(127*length*length):2/(r.w*length);
 const x=(steps?dx:-dz)*scale,z=(steps?dz:dx)*scale;
 return {x,z,bias:-x*r.a[0]-z*r.a[1]-(steps?1:0)};
}
