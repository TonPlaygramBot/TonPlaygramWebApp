// Offline yard candidates only. OSM building tags describe a shell, not the
// existence, owner, alignment or material of a real property boundary.
import {CITY_SOURCE} from '../../src/games/tirana-city-source/sourceData.mjs';
import {reviewFootprint} from '../../src/games/tirana-city-source/reviewedFootprints.mjs';
import {BUSINESS_SITES} from '../../src/games/tirana-city-source/businessSites.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';

const houses = new Set(['house','detached','semidetached_house','villa','bungalow','terrace']);
const otherUses = [
  'name','amenity','shop','office','craft','tourism','leisure','industrial','building:part',
  'healthcare','historic','religion','military','government','construction','ruins',
  'power','operator','brand','diplomatic','man_made','sport','wikidata','wikipedia',
  'building:min_level','min_height','wikimedia_commons'
];
export const businessSites = new Set([
  ...BUSINESS_SITES.sites.map(s=>s.buildingId),
  ...LOCAL_SHOPS.map(s=>s.buildingId),
  ...ARTERIAL_FRONTAGE_HOSTS,
  ...CITY_SOURCE.places.filter(s=>s.id.startsWith('way/')).map(s=>s.id.slice(4))
].filter(Boolean).map(String));

const same = ([x,z],[u,v])=>x===u && z===v;
const archive = new Map();
for (const {id:key,tags,p} of CITY_SOURCE.buildings) {
  if (!key.startsWith('way/') || p.length<4 || !same(p[0],p.at(-1))) continue;
  const id=key.slice(4);
  archive.set(id,reviewFootprint({id,tags,p:p.slice(0,-1)}));
}

function restored(b,id) {
  const original=archive.get(id);
  return original && b.footprintVersion===original.footprintVersion &&
    b.p.length===original.p.length && b.p.every((v,i)=>same(v,original.p[i])) ? original.tags : undefined;
}

const excluded = tags=>otherUses.some(k=>tags?.[k]);
function candidates(world,generic) {
  const result=new Map();
  for (const b of world.buildings) {
    const id=String(b.id);
    if (b.name || b.special || b.part || b.minHeight || b.holes?.length || b.polygons?.length>1 ||
        !b.p || b.p.length<3 || businessSites.has(id)) continue;
    // Tagged generic shells already have their own planner. Never relabel
    // a tagged site using an older archive, even when its shape still fits.
    const missing=!b.tags?.building;
    if (generic && !missing) continue;
    const tags=missing?restored(b,id):b.tags;
    const kind=tags?.building;
    const house=houses.has(kind);
    if (generic ? kind!=='yes' : !house && kind!=='residential') continue;
    if (excluded(tags) || (missing && excluded(b.tags))) continue;
    result.set(id,{kind,source:missing?'central':'world',house});
  }
  return result;
}

// Only distinct house types carry house=true. OSM's broader residential
// category can include flats, so callers still apply low-rise and size tests.
export const houseSurvey = world=>candidates(world,false);
export const genericSurvey = world=>candidates(world,true);
