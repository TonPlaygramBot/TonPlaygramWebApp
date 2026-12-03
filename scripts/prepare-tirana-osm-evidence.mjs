import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {project} from '../webapp/src/games/tirana-expansion/geography.mjs';

export const WORLD_ORIGIN=Object.freeze([41.3275,19.8188]);
const WORLD_BOUNDS=Object.freeze([-5000,-3500,3600,3100]);
const simpleMetres=/^([0-9]+(?:\.[0-9]+)?)\s*m?$/i;
const simpleStoreys=/^[1-9][0-9]*$/;
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];

export function fromOgrBuilding(feature) {
  if(feature?.type!=='Feature') throw Error('Expected GDAL GeoJSON Feature');
  const tags=feature.properties??{};
  const building=typeof tags.building==='string'?tags.building.trim().toLowerCase():'';
  if(!building||building==='no')return {excluded:'not-building'};
  if(tags.osm_id!=null && tags.osm_id!=='')return {excluded:'relation'};
  const gameId=String(tags.osm_way_id??'');
  if(!/^[1-9][0-9]*$/.test(gameId))return {excluded:'unlinked-id'};
  const geometry=feature.geometry;
  const polygons=geometry?.type==='MultiPolygon'?geometry.coordinates
    : geometry?.type==='Polygon'?[geometry.coordinates]:[];
  if(polygons?.length!==1 || polygons[0]?.length!==1)return {excluded:'complex-or-empty-geometry'};
  const ring=polygons[0][0];
  if(ring?.length<4||!Array.isArray(ring)||ring.some(p=>p?.length!==2||!p.every(Number.isFinite))||!equal(ring[0],ring.at(-1)))return {excluded:'bad-ring'};
  const p=ring.slice(0,-1).map(([lon,lat])=>{
    const {x,z}=project(WORLD_ORIGIN,lat,lon);
    return [x,z];
  });
  if(new Set(p.map(v=>JSON.stringify(v))).size<3)return {excluded:'bad-ring'};
  const [w,n,e,s]=WORLD_BOUNDS;
  const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]);
  if(Math.max(...xs)<w||Math.min(...xs)>e||Math.max(...zs)<n||Math.min(...zs)>s)return {excluded:'outside-world-envelope'};
  const other=typeof tags.other_tags==='string'?JSON.parse(tags.other_tags):tags.other_tags??{};
  const metres=Number(String(other.height??tags.height??'').trim().match(simpleMetres)?.[1]);
  const rawLevels=String(other['building:levels']??tags['building:levels']??'').trim();
  const levels=simpleStoreys.test(rawLevels)?Number(rawLevels):null;
  return {feature:{id:gameId,gameId,p,...(metres>0&&metres<=1500?{heightMetres:metres}:{}),
    ...(levels!==null&&levels<=300?{buildingLevels:levels}:{})}};
}
export async function prepare(input,{captureDate,sourceUrl,archiveSha256}) {
  const url=new URL(sourceUrl);
  if(url.protocol!=='https:'||url.hostname!=='download.geofabrik.de'||url.username||url.password||!/\/albania-\d{6}\.osm\.pbf$/.test(url.pathname))throw Error('Use a dated official Geofabrik Albania archive URL');
  const parsedDate=Date.parse(captureDate);
  if(typeof captureDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(captureDate)||!Number.isFinite(parsedDate)||new Date(parsedDate).toISOString().slice(0,10)!==captureDate)throw Error('Declare the PBF snapshot date YYYY-MM-DD');
  if(!/^[a-f0-9]{64}$/.test(archiveSha256??''))throw Error('Declare the verified SHA-256 of the PBF archive');
  const hash=createHash('sha256'),features=[],excluded={},ids=new Set();
  input.on('data',buf=>hash.update(buf));
  let records=0;
  for await(const raw of createInterface({input,crlfDelay:Infinity})){
    const line=raw.replace(/^\u001e/,'').trim();
    if(!line)continue;
    records++;
    const result=fromOgrBuilding(JSON.parse(line));
    if(result.excluded){excluded[result.excluded]=(excluded[result.excluded]??0)+1;continue;}
    if(ids.has(result.feature.id))throw Error('Duplicate source way ID '+result.feature.id);
    ids.add(result.feature.id);
    features.push(result.feature);
  }
  if(!features.length)throw Error('No in-world building ways survived; check the export layer and bounds');
  return {name:'OpenStreetMap building ways via Geofabrik',license:'ODbL 1.0 © OpenStreetMap contributors',captureDate,sourceUrl,archiveSha256,
    geojsonSequenceSha256:hash.digest('hex'),worldOrigin:WORLD_ORIGIN,preparation:{records,accepted:features.length,excluded},features};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [captureDate,sourceUrl,archiveSha256]=process.argv.slice(2);
  const result=await prepare(process.stdin,{captureDate,sourceUrl,archiveSha256});
  console.log(JSON.stringify(result));
}
