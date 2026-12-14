// Offline check against extract_street_segments.py output. Report even unmatched
// segments and ambiguous stacked ways. Keep the runtime data strictly visual.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {streetLabel} from '../../src/games/tirana-street-detail/streetLabels.mjs';

import {streetSurfaceStyle} from '../../src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {pavementFinish,pavementFrame} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {asphaltFinish,streetWearBands} from '../../src/games/tirana-environment/asphaltWear.mjs';

// Renderer inputs before the surface is clipped. An extra source field does
// not necessarily alter the assigned material, shoulder or sidewalk.
export function finishSignature(road) {
 const base=streetSurfaceStyle(road),apron=streetSurfaceStyle(road,true);
 const frame=pavementFrame(road);
 return [road.walk?pavementFinish(road,base):asphaltFinish(road,base),
  road.walk?0:streetWearBands(road,base),
  pavementFinish(road,apron,false),pavementFinish(road,apron,true),
  frame?.left??false,frame?.right??false];
}

export const asKey=(a,b)=>a[0]<b[0]||a[0]===b[0]&&a[1]<b[1]
 ? [a[0],a[1],b[0],b[1]].join(',') : [b[0],b[1],a[0],a[1]].join(',');
const active=v=>v!=null&&!['no','0',false,0,''].includes(v);
export const restricted=t=>['no','private'].includes(t?.access)||
 ['layer','bridge','tunnel','covered','ford','indoor','level','construction','area'].some(k=>active(t?.[k]));
const drives=new Set(['primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','living_street','service','unclassified','road','trunk','trunk_link']);
const walks=new Set(['footway','pedestrian','steps','path']);
const use=['surface','smoothness','lanes','footway','service','tactile_paving','incline','sidewalk','sidewalk:left','sidewalk:right','sidewalk:both',
 'sidewalk:left:surface','sidewalk:right:surface','sidewalk:both:surface','sidewalk:surface'];

// The orientation in the game is immutable. Swap evidence, never coordinates.
export function orientedSurface(tags,reversed){
 const result={};
 for(const key of use){
  let name=key,value=tags[key];
  if(!value)continue;
  if(reversed){
   name=key.replace(/:(right|left)/,(_,s)=>s==='right'?':left':':right');
   if(key==='sidewalk'&&['left','right'].includes(value))value=value==='right'?'left':'right';
   if(key==='incline'&&['up','down'].includes(value))value=value==='up'?'down':'up';
  }
  result[name]=value;
 }
 return result;
}
const layer=t=>Number(t.layer??t.tags?.layer??0);
export function compareSegment(road,candidates){
 if(!candidates?.length)return 'geometry';
 if(candidates.length!==1)return 'ambiguous';
 const {way,a,b,tags}=candidates[0];
 const forward=road.a[0]===a[0]&&road.a[1]===a[1];
 const start=forward?a:b,end=forward?b:a;
 if(road.a[0]!==start[0]||road.a[1]!==start[1]||road.b[0]!==end[0]||road.b[1]!==end[1])return 'geometry';
 if(road.way&&(road.way!==way||road.nodeA!==start[2]||road.nodeB!==end[2]))return 'identity';
 if(road.highway&&road.highway!==tags.highway)return 'class';
 if(layer(road)!==layer(tags)||active(road.bridge)!==active(tags.bridge)||active(road.tunnel)!==active(tags.tunnel))return 'grade';
 if(!road.way&&((road.walk&&drives.has(tags.highway))||(!road.walk&&walks.has(tags.highway))))return 'use';
 return 'matched';
}
function surfaceDelta(road,{way,a,tags}){
 if(restricted(tags)||restricted(road)||restricted(road.tags)||road.cycle||
  !(road.walk?walks:drives).has(tags.highway)||tags.footway==='crossing'||road.tags?.footway==='crossing')return;
 const fields=orientedSurface(tags,road.a[0]!==a[0]||road.a[1]!==a[1]);
 // No new finish without a positive tag. Do not infer asphalt or remove
 // a sidewalk just because a record has no information.
 if(!fields.surface&&!Object.keys(fields).some(k=>k.startsWith('sidewalk')||k==='smoothness'||k==='tactile_paving'))return;
 if(!road.way)fields.highway=tags.highway;
 const before={},after={};
 for(const [key,value] of Object.entries(fields)){
  const old=road.tags?.[key]??road[key]??null;
  if(old===value)continue;
  before[key]=old; after[key]=value;
 }
 // These approaches bracket the photographed section in the February
 // sequence. No guess for the rest of the boulevard or any labelled path.
 if(['458516557','676477787','674375203','733048023'].includes(way)&&
    tags.name==='Bulevardi Dëshmorët e Kombit'&&tags.surface==='paving_stones'&&!road.walk)
  after.bond='herringbone';
 if(Object.keys(after).length)return [before,after];
}

export function readStreetIndex(path){
 const [header,...lines]=gunzipSync(readFileSync(path)).toString().trim().split('\n');
 const {sha256,date}=JSON.parse(header);
 const index=new Map();
 for(const line of lines){
  const [way,version,tags,points]=JSON.parse(line);
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   if(!a||!b||(a[0]===b[0]&&a[1]===b[1]))continue;
   const key=asKey(a,b);
   if(!index.has(key))index.set(key,[]);
   index.get(key).push({way,version,tags,a,b});
  }
 }
 if(index.size<90000)throw Error('Incomplete source extract for Tirana');
 return {index,sha256,date};
}

export function checkStreetSegments(path,reportPath){
 const {index,sha256,date}=readStreetIndex(path);
 const mapped=new Set();
 const [l,t,r,b]=WORLD.bounds;
 const inBounds=([x,z])=>l<=x&&x<=r&&t<=z&&z<=b;
 const changedNames=new Set(),cells=new Set();
 let changed=0;
 const profiles=[],lookup=new Map(),rows=[],counts={},report=[];
 const inc=k=>counts[k]=(counts[k]??0)+1;
 for(const road of WORLD.roads){
  const key=asKey(road.a,road.b),options=index.get(key);
  mapped.add(key);
  const state=compareSegment(road,options);
  const src=options?.length===1?options[0]:undefined;
  inc(state);
  const patch=state==='matched'&&surfaceDelta(road,src);
  const name=streetLabel(road)??'';
  let effect=false;
  if(patch){
   const before=finishSignature(road);
   const after=finishSignature({...road,reviewedSurface:true,tags:{...road.tags,...patch[1]}});
   effect=after.some((value,i)=>value!==before[i]);
   if(effect){
    changed++;
    if(name)changedNames.add(name);
    cells.add(Math.floor((road.a[0]+road.b[0])/1000)+','+Math.floor((road.a[1]+road.b[1])/1000));
   }
  }
  if(reportPath)report.push([road.a,road.b,name,road.highway??src?.tags.highway??'',road.way??null,
    state,src?.way??null,src?.version??null,src?.tags.name??'',src?.tags.surface??'',patch?rows.length:-1,road.walk?1:0,effect]);
  if(!patch)continue;
  const profile=JSON.stringify(patch);
  if(!lookup.has(profile)){lookup.set(profile,profiles.length);profiles.push(patch);}
  rows.push([...road.a,...road.b,road.walk?1:0,road.way?+road.way:0,lookup.get(profile)]);
 }
 const sourceOnly=[];
 for(const [key,items] of index){
  if(mapped.has(key))continue;
  for(const {a,b,tags,way,version} of items){
   if(!inBounds(a)||!inBounds(b)||restricted(tags)||!(drives.has(tags.highway)||walks.has(tags.highway)))continue;
   sourceOnly.push([a.slice(0,2),b.slice(0,2),tags.name??'',tags.highway,way,version]);
  }
 }
 const stats={sha256,date,checked:WORLD.roads.length,counts,rows:rows.length,profiles:profiles.length,
  changed,changedNames:changedNames.size,cells500m:cells.size,sourceOnly:sourceOnly.length};
 if(reportPath)writeFileSync(reportPath,JSON.stringify({stats,report,sourceOnly}));
 const linesOf=list=>list.map(row=>JSON.stringify(row)).join(',\n');
 const code=`// Generated by checkStreetSegments.mjs. © OpenStreetMap contributors, ODbL 1.0.
// Geofabrik Albania ${date}, SHA-256 ${sha256}.
// [expected fields, supplied fields] then [ax, az, bx, bz, walk, archive way or 0, profile].
export const fields=[
${linesOf(profiles)}
];
export const edges=[
${linesOf(rows)}
];
`;
 return {stats,code};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {stats,code}=checkStreetSegments(process.argv[2],process.argv[3]);
 console.error(stats);
 process.stdout.write(code);
}
