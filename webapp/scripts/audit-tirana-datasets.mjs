// Offline candidate audit. No runtime files are written and nothing is published.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';

const LIMIT=128*1024*1024, MAX_ROWS=250000;
const osm=/^(node|way|relation)\/[1-9]\d*$/;
const layers=['buildings','roads','places','trees','entrances','water','polygonFeatures'];
const date=/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/;
const validDate=v=>typeof v==='string'&&date.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v.slice(0,10))).toISOString().slice(0,10)===v.slice(0,10);
const hash=b=>createHash('sha256').update(b).digest('hex');
const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)};
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000);
const box=b=>Array.isArray(b)&&b.length===4&&point(b.slice(0,2))&&point(b.slice(2))&&b[0]<b[2]&&b[1]<b[3];
const intersects=(a,b)=>!(a[0]>b[2]||b[0]>a[2]||a[1]>b[3]||b[1]>a[3]);
const inside=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const keyOf=(layer,id)=>layer+':'+id;
const stamp=r=>JSON.stringify(canonical([r.geometryHash,r.tags,r.status]));
function validateSet(data,name){
 requireValue(data?.schema===1&&validDate(data.asOf)&&typeof data.source==='string'&&data.source.trim()&&data.origin?.join(',')==='41.3275,19.8188',name+': invalid schema/date/source/origin');
 requireValue(Array.isArray(data.coverage)&&data.coverage.length>0&&data.coverage.length<=100&&data.coverage.every(s=>box(s.bounds)&&Array.isArray(s.layers)&&s.layers.length&&s.layers.every(l=>layers.includes(l))),name+': explicit coverage required');
 requireValue(Array.isArray(data.rows)&&data.rows.length<=MAX_ROWS,name+': too many rows');
 const found=new Map();
 for(const r of data.rows){
  requireValue(r&&osm.test(r.id)&&layers.includes(r.layer)&&boxOrPoint(r.bounds)&&/^[a-f\d]{64}$/.test(r.geometryHash)&&['mapped','approved','under-construction','built','unknown'].includes(r.status)&&r.tags&&Object.getPrototypeOf(r.tags)===Object.prototype&&Object.values(r.tags).every(v=>typeof v==='string'),name+': invalid row '+r?.id);
  if(r.status==='built')requireValue(r.evidence?.kind==='dated-observation'&&validDate(r.evidence.date)&&Date.parse(r.evidence.date)<=Date.parse(data.asOf)&&typeof r.evidence.ref==='string'&&r.evidence.ref.trim(),'Built requires dated observation: '+r.id);
  const key=keyOf(r.layer,r.id);
  if(!found.has(key))found.set(key,[]);
  found.get(key).push(r);
 }
 return found;
}
function boxOrPoint(b){return Array.isArray(b)&&b.length===4&&point(b.slice(0,2))&&point(b.slice(2))&&b[0]<=b[2]&&b[1]<=b[3];}
export function audit(base,next,config,{summary=false}={}){
 const old=validateSet(base,'baseline'), newer=validateSet(next,'candidate');
 requireValue(Date.parse(next.asOf)>Date.parse(base.asOf),'Candidate snapshot must be newer than baseline');
 requireValue(Array.isArray(config?.districts)&&config.districts.length>0&&config.districts.length<=100&&config.districts.every(d=>typeof d.id==='string'&&d.id&&box(d.bounds))&&new Set(config.districts.map(d=>d.id)).size===config.districts.length,'Invalid district boxes');
 requireValue(Array.isArray(config.protectedIds)&&config.protectedIds.every(id=>osm.test(id))&&Array.isArray(config.protectedZones)&&config.protectedZones.every(z=>box(z.bounds)&&typeof z.reason==='string'&&z.reason.trim()),'Explicit protected IDs and zones required');
 const ids=new Set(config.protectedIds);
 const total=()=>({added:0,modified:0,unchanged:0,unverified:0,conflict:0});
 const results=config.districts.map(d=>({...d,counts:total()}));
 const counts=total(), details=[], out=total();
 const covered=(snapshot,row)=>snapshot.coverage.some(s=>s.layers.includes(row.layer)&&inside(row.bounds,s.bounds));
 for(const key of [...new Set([...old.keys(),...newer.keys()])].sort()){
  const a=old.get(key)??[],b=newer.get(key)??[],rows=[...a,...b],r=rows[0];
  const districts=results.filter(d=>rows.some(x=>intersects(x.bounds,d.bounds)));
  let kind='unchanged',reason='same-content';
  const protectedZone=config.protectedZones.find(z=>rows.some(x=>intersects(x.bounds,z.bounds)));
  if(a.length>1||b.length>1){kind='conflict';reason='duplicate-stable-id-within-layer';}
  else if(!a.length||!b.length){
   const other=a.length?next:base;
   if(!covered(other,r)){kind='unverified';reason='outside-comparable-coverage';}
   else if(a.length){kind='unverified';reason='missing-from-candidate-not-deletion';}
   else {kind='added';reason='newly-mapped-not-necessarily-built';}
  }else if(stamp(a[0])!==stamp(b[0])||JSON.stringify(a[0].bounds)!==JSON.stringify(b[0].bounds)){
   kind='modified';reason='geometry-tags-or-status-changed';
  }
  if((ids.has(r.id)||protectedZone)&&kind!=='unchanged'){
   kind='conflict';reason='protected-handcrafted-geometry'+(protectedZone?': '+protectedZone.reason:'');
  }
  counts[kind]++;
  for(const d of districts)d.counts[kind]++;
  if(!districts.length)out[kind]++;
  if(kind!=='unchanged'&&!summary)details.push({id:r.id,layer:r.layer,districts:districts.map(d=>d.id),kind,reason,baselineStatus:a[0]?.status??null,candidateStatus:b[0]?.status??null,evidence:b[0]?.evidence??null,reviewRequired:true});
 }
 return {schema:1,mode:'review-only',baseline:{date:base.asOf,source:base.source,coverage:base.coverage},candidate:{date:next.asOf,source:next.source,coverage:next.coverage},counts,districts:results,outsideListedDistricts:out,details};
}
function read(file){const stat=fs.statSync(file);requireValue(stat.isFile()&&stat.size<=LIMIT,'Inputs must be regular files at most 128 MiB');const bytes=fs.readFileSync(file);return [JSON.parse(bytes),hash(bytes)];}
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const {values:v}=parseArgs({options:{baseline:{type:'string'},candidate:{type:'string'},config:{type:'string'},summary:{type:'boolean'}}});
  requireValue(v.baseline&&v.candidate&&v.config,'Usage: --baseline SNAPSHOT --candidate SNAPSHOT --config CONFIG [--summary]');
  const [a,ah]=read(v.baseline),[b,bh]=read(v.candidate),[c,ch]=read(v.config);
  const report=audit(a,b,c,{summary:v.summary});report.receipt={baselineSha256:ah,candidateSha256:bh,configSha256:ch};
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
