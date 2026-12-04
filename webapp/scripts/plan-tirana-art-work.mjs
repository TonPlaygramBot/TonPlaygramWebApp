import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';

// Art ownership in the existing metre frame, not administrative boundaries.
export const ZONES=['NW','NC','NE','SW','SC','SE'];
export function areaOwner(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))throw new TypeError('Invalid city coordinate');
 return (z<400?'N':'S') + (x<-1400?'W':x<700?'C':'E');
}
const primary=new Set(['trunk','primary','secondary','tertiary','primary_link','secondary_link','tertiary_link']);
const compare=(a,b)=>a<b?-1:a>b?1:0;
const coord=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const pairKey=(a,b)=>compare(a.join(','),b.join(','))<=0?[a,b]:[b,a];
export function segmentIdentity(r){
 if(!coord(r.a)||!coord(r.b))throw new TypeError('Invalid source road geometry');
 // Preserve parallel grade-separated/lane records as distinct work. If older
 // data has no way identity, only coalesce rows with the same full key below.
 return JSON.stringify([r.wayId??r.way??r.sourceId??null,...pairKey(r.a,r.b),
  Number(r.layer)||0,!!r.bridge,!!r.tunnel,!!r.walk,!!r.cycle,r.w,r.name??'',r.highway??'']);
}
export function makeQueue(world){
 const byId=new Map();
 for(const r of world.roads){
  const id=segmentIdentity(r),found=byId.get(id);
  if(found){found.sourceRecords++;continue;}
  const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
  const b=pointInUrbanBounds([x,z]),name=r.name?.trim()??'',zone=areaOwner(x,z);
  const priority=!b?3:primary.has(r.highway)?0:name?1:2;
  byId.set(id,{id,zone,cell:[Math.floor(x/500),Math.floor(z/500)],name,priority,inPlayableEnvelope:b,sourceRecords:1});
 }
 return [...byId.values()].sort((a,b)=>compare(a.zone,b.zone)||a.priority-b.priority||compare(a.name,b.name)||compare(a.id,b.id));
}
export function report(s=streets,r=racing){
 const street=makeQueue(s),race=makeQueue(r),payload=JSON.stringify(street);
 if(JSON.stringify(race)!==payload)throw Error('Streets and Racing have different road ownership. Check map drift before editing.');
 const rows=ZONES.map(zone=>{const all=street.filter(w=>w.zone===zone);
  const playable=all.filter(w=>w.inPlayableEnvelope);
  return {zone,distinctSegments:all.length,playableSegments:playable.length,namedRoadLabels:new Set(playable.flatMap(w=>w.name?[w.name]:[])).size,
   playableCells:new Set(playable.map(w=>w.cell.join(':'))).size,majorRoadSegments:playable.filter(w=>w.priority===0).length,verified:0};
 });
 return {rawRoadRecordsPerGame:s.roads.length,distinctSegments:street.length,playableSegments:street.filter(w=>w.inPlayableEnvelope).length,
  queueSha256:createHash('sha256').update(payload).digest('hex'),zones:rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const zone=process.argv[2];
 if(zone&&!ZONES.includes(zone))throw Error('Choose NW, NC, NE, SW, SC or SE');
 console.log(JSON.stringify(zone?makeQueue(streets).filter(r=>r.zone===zone):report(),null,2));
}
