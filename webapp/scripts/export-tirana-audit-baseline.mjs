// Export the dated OSM-derived regional presentation snapshot, without importing game code.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {NEIGHBOURHOOD as urban} from '../src/games/tirana-neighbourhood/sourceData.mjs';
import {EAST as east} from '../src/games/tirana-east/sourceData.mjs';
import {CITY_SOURCE as central} from '../src/games/tirana-city-source/sourceData.mjs';
import {REFERENCE_BUILDINGS} from '../src/games/tirana-city-source/profiles.mjs';
import {WESTERN_FACADE_PROFILES} from '../src/games/tirana-city-source/westernFacadeProfiles.mjs';
import {LANDMARK_REPLACED_IDS} from '../src/games/tirana-city-source/landmarkCatalog.mjs';

const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const bounds=points=>points.reduce((b,[x,z])=>[Math.min(x,b[0]),Math.min(z,b[1]),Math.max(x,b[2]),Math.max(z,b[3])],[Infinity,Infinity,-Infinity,-Infinity]);
const idPattern=/^(?:node|way|relation)\/[1-9]\d*$/;
function osmId(r){
 const match=r.source?.match(/^https:\/\/www\.openstreetmap\.org\/((?:node|way|relation)\/[1-9]\d*)$/);
 return match?.[1]??[r.sourceId,r.id].find(id=>idPattern.test(id));
}
const round=([x,z])=>[Math.round(x*100)/100,Math.round(z*100)/100];
function row(layer,id,geometry,points,tags){
 const raw=tags??{};
 const status=raw.building==='construction'||raw.highway==='construction'||raw.landuse==='construction'?'under-construction':'mapped';
 return {layer,id,bounds:bounds(points),geometryHash:hash(geometry),tags:raw,status};
}
function records(d){
 const rows=[];
 for(const building of d.buildings){
  const id=osmId(building);if(!id)continue;
  const rings=(building.polygons?.length?building.polygons:[{outer:building.p,holes:building.holes??[]}]).flatMap(p=>[p.outer,...(p.holes??[])]).map(p=>p.map(round));
  rows.push(row('buildings',id,rings,rings.flat(),building.tags));
 }
 for(const layer of ['places','polygonFeatures','water']){
  for(const feature of d[layer]??[]){
   const id=osmId(feature);if(!id)continue;
   const p=feature.point??feature.p;
   const geom=feature.polygons?.flatMap(q=>[q.outer,...(q.holes??[])])?.map(p=>p.map(round))??(typeof p?.[0]==='number'?[round(p)]:p?.map(round));
   if(!geom?.length)continue;
   rows.push(row(layer,id,geom,geom.flat(typeof geom[0][0]==='number'?0:1),feature.tags));
  }
 }
 const ways=new Map();
 for(const road of d.roads){
  if(!/^\d+$/.test(road.way))continue;
  if(!ways.has(road.way))ways.set(road.way,{segments:[],tags:road.tags});
  ways.get(road.way).segments.push([round(road.a),round(road.b)].sort());
 }
 for(const [way,{segments,tags}] of ways){
  segments.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
  rows.push(row('roads','way/'+way,segments,segments.flat(),tags));
 }
 return rows;
}

function exportSnapshot(urban,east,central){
 if(urban.origin?.join(',')!=='41.3275,19.8188'||east.origin?.join(',')!==urban.origin.join(',')||central.origin?.join(',')!==urban.origin.join(','))throw Error('Incompatible source origins');
 const layers=['buildings','roads','places','polygonFeatures'];
 const coverage=urban.source.receipts.filter(r=>Array.isArray(r.bbox)&&r.bbox.length===4).map(({bbox:[w,s,e,n]})=>{
  const [lat,lon]=urban.origin;
  const x=k=>(k-lon)*111320*Math.cos(lat*Math.PI/180);
  const z=k=>(lat-k)*111320;
  return {bounds:[x(w),z(n),x(e),z(s)],layers};
 });
 if(!coverage.length)throw Error('No audited urban source tile manifests');
 const rows=new Map(records(urban).map(r=>[r.layer+':'+r.id,r]));
 // East coverage is unknown from its one embedded receipt, so overlap is
 // deduplicated and eastern-only absences cannot become added by assumption.
 for(const r of records(east))if(!rows.has(r.layer+':'+r.id))rows.set(r.layer+':'+r.id,r);
 coverage.push({bounds:central.bounds,layers:['trees','entrances']});
 for(const layer of ['trees','entrances'])for(const f of central[layer])rows.set(layer+':'+f.id,row(layer,f.id,round(f.p),[round(f.p)],f.tags));
 return {schema:1,asOf:[urban.source.acquiredAt,east.source.acquiredAt,central.acquiredAt].sort((a,b)=>Date.parse(b)-Date.parse(a))[0],source:'Tirana urban/east/central OSM extracts · © OpenStreetMap contributors · ODbL 1.0',sources:[urban.source,east.source,{url:central.source,acquiredAt:central.acquiredAt,sha256:central.sourceSha256}],origin:urban.origin,coverage,rows:[...rows.values()]};
}
const input=file=>{
 const stat=fs.statSync(file);
 if(!stat.isFile()||stat.size>128*1024*1024)throw Error('Expected regular JSON file <= 128 MiB');
 return JSON.parse(fs.readFileSync(file,'utf8'));
};
const districtConfig=()=>{
 const protectedIds=[...new Set([...Object.keys(REFERENCE_BUILDINGS),...Object.keys(WESTERN_FACADE_PROFILES),...LANDMARK_REPLACED_IDS].map(id=>/^\d+$/.test(id)?'way/'+id:id).filter(id=>idPattern.test(id)))].sort();
 // Review windows, not surveyed district boundaries. Stable source ID survives label changes.
 const districts=urban.districts.filter(d=>osmId(d)&&d.point?.length===2).map(d=>({id:osmId(d),name:d.name,bounds:[d.point[0]-750,d.point[1]-750,d.point[0]+750,d.point[1]+750]}));
 return {districts,protectedIds,protectedZones:[]};
};
if(process.argv[2]==='--config'&&process.argv.length===3)process.stdout.write(JSON.stringify(districtConfig(),null,2)+'\n');
else if(process.argv.length===2)process.stdout.write(JSON.stringify(exportSnapshot(urban,east,central))+'\n');
else if(process.argv[2]==='--candidate'&&process.argv.length===6)process.stdout.write(JSON.stringify(exportSnapshot(...process.argv.slice(3).map(input)))+'\n');
else {console.error('Usage: node export-tirana-audit-baseline.mjs [--config | --candidate UPDATED_URBAN.json UPDATED_EAST.json UPDATED_CENTRAL.json]');process.exitCode=1;}
