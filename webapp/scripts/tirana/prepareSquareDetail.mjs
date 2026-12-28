// Run from the repository root. This validates references, never reimports roads
// into gameplay. A new survey that differs from WORLD must be reviewed first.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readSourceArchive } from './sourceArchive.mjs';
import { compareArea } from './areaIdentity.mjs';
import { importRegionSource } from './regionImport.mjs';
import { projectRegion } from '../../src/games/tirana-region/regionCore.mjs';
import { WORLD } from '../../src/games/tiranastreets-november/shared/world.mjs';
import { REFERENCE_BUILDINGS } from '../../src/games/tirana-city-source/profiles.mjs';
import { internationalHotelTower } from '../../src/games/tirana-city-source/internationalHotelVolumes.mjs';

const sourceDir = 'assets-source/tirana-urban';
const archive = readSourceArchive(sourceDir + '/source.osm.json.gz');
const sha256 = createHash('sha256').update(archive).digest('hex');
const {source} = JSON.parse(readFileSync('docs/tirana-canopy-coverage.json'));
if (source.archiveSha256 !== sha256 || String(source.origin) !== String(WORLD.origin))
  throw Error('Check the acquisition date and origin against the updated archive');
const {elements} = JSON.parse(gunzipSync(archive));
const controls = new Map([[236566880,2445897017],[175108137,4602951974],
  [1249637844,3734986145],[236566876,2445897009]]);
const nodes = new Map(elements.filter(e=>e.type==='node').map(n=>[n.id,n]));
const near = id => {
  const n=nodes.get(id);
  if (!n) return false;
  const {x,z}=projectRegion(WORLD.origin,n.lat,n.lon);
  return Math.hypot(x,z)<=350;
};
// Retain whole footprints, include local highways for context only.
const ways=elements.filter(e=>e.type==='way' &&
  (controls.has(e.id) || (e.tags?.highway && e.nodes?.every(id=>nodes.has(id)) && e.nodes.some(near))));
const refs=new Set(ways.flatMap(w=>w.nodes));
const region=importRegionSource({elements:[...ways,...Array.from(refs,id=>nodes.get(id))]},{
  origin:WORLD.origin,sourceURL:'https://api.openstreetmap.org/api/0.6/map',acquiredAt:source.acquiredAt,sha256});
const landmarks=[];
for(const [id,nodeId] of controls){
  const b=WORLD.buildings.find(w=>w.id===String(id));
  const w=region.buildings.find(w=>w.id===String(id));
  if(!b || !w || !ways.find(e=>e.id===id).nodes.includes(nodeId))throw Error('Missing identity '+id);
  const area=compareArea([b.p,...b.holes??[]],w);
  if(area==='changed')throw Error('Changed footprint '+id);
  const {lat,lon}=nodes.get(nodeId), {x,z}=projectRegion(WORLD.origin,lat,lon);
  const residual=Math.min(...b.p.map(([a,c])=>Math.hypot(x-a,z-c)));
  if(residual>.02 || Math.hypot(x,z)>350)throw Error('Anchor outside tolerance '+id);
  const profile=REFERENCE_BUILDINGS[id];
  landmarks.push({way:b.id,nodeId,area,residual,controlXZ:[x,z],reference:profile.source,
    date:profile.date,footprint:b.p});
}
const {south}=internationalHotelTower(landmarks.at(-1).footprint);
const tileOriginXZ=[south.x,south.z].map(v=>500*Math.floor(v/500));
const review={runtimeReady:false,origin:WORLD.origin,sourceMetadata:region.source,landmarks,
  radius:350,contextSegments:region.roads.length,tileOriginXZ,south};
writeFileSync(sourceDir+'/square-review.json',JSON.stringify(review,null,2)+'\n');
console.table(landmarks.map(({way,area,residual})=>({way,area,residual})));
