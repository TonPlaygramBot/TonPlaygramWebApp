/** Offline inventory of the existing game map. Never requests third-party imagery. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildReviewSpans} from './tirana-review-spans.mjs';

const SIDES=['left','right'];
const CHECKS=['carriageway','sidewalk','facades','streetFurniture'];
const REVIEW_STATES=new Set(['current','historical','obscured','unavailable']);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const digest=input=>createHash('sha256').update(input).digest('hex');
const segmentLength=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const cleanName=x=>typeof x==='string'?x.normalize('NFC').trim():'';
const fill=()=>({left:'pending',right:'pending'});
const validMonth=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);

export function auditInventory(world,reviews=[],cellSize=500){
 if(!Array.isArray(world?.roads)||!Array.isArray(reviews)||!Number.isInteger(cellSize)||cellSize<1)throw Error('Expected road array, review array and positive grid spacing');
 const grouped=new Map();let invalidRows=0;
 for(const r of world.roads){
  if(!point(r?.a)||!point(r?.b)||segmentLength(r.a,r.b)===0){invalidRows++;continue;}
  const [a,b]=cmp(JSON.stringify(r.a),JSON.stringify(r.b))<=0?[r.a,r.b]:[r.b,r.a];
  const geometry=JSON.stringify([a,b,Number(r.layer)||0,!!r.bridge,!!r.tunnel]);
  let row=grouped.get(geometry);
  if(!row){
   const cell=a.map((v,i)=>Math.floor((v+b[i])/2/cellSize)).join(',');
   row={id:digest(geometry),a,b,layer:Number(r.layer)||0,bridge:!!r.bridge,tunnel:!!r.tunnel,cell,
    meters:segmentLength(a,b),names:new Set(),sourceIds:new Set(),views:fill(),runtime:fill()};
   grouped.set(geometry,row);
  }
  const name=cleanName(r.name);if(name)row.names.add(name);
  if(r.id!=null)row.sourceIds.add(String(r.id));
 }
 const segments=[...grouped.values()].sort((a,b)=>cmp(a.cell,b.cell)||cmp(a.id,b.id));
 const byId=new Map(segments.map(s=>[s.id,s]));
 const seen=new Set();
 for(const r of reviews){
  if(!byId.has(r?.id))throw Error('Unknown or changed segment '+r?.id);
  if(!SIDES.includes(r.side)||!REVIEW_STATES.has(r.view))throw Error('Invalid side or panorama state for '+r.id);
  const key=r.id+':'+r.side;if(seen.has(key))throw Error('Duplicate review '+key);seen.add(key);
  if(['current','historical','obscured'].includes(r.view)&&!validMonth(r.captureMonth))throw Error('Capture month required for '+key);
  if(r.view==='current'&&(!validMonth(r.checkedMonth)||r.checkedMonth<r.captureMonth||typeof r.freshnessReason!=='string'||!r.freshnessReason.trim()))throw Error('Current coverage requires explicitly checked freshness for '+key);
  if(r.runtime==='passed'&&(r.view!=='current'||r.games?.streets!==true||r.games?.racing!==true||!CHECKS.every(c=>r.checks?.[c]===true)))throw Error('A runtime pass requires both games and all visual checks: '+key);
  const s=byId.get(r.id);s.views[r.side]=r.view;s.runtime[r.side]=r.runtime==='passed'?'passed':'pending';
 }
 const cells=new Map(),names=new Set();
 const totals={inputRows:world.roads.length,invalidRows,uniqueSegments:segments.length,namedSegments:0,distinctStreetLabels:0,fullReference:0,fullRuntime:0,cells:0};
 for(const row of segments){
  const c=cells.get(row.cell)||{cell:row.cell,segments:0,named:0,meters:0,fullReference:0,fullRuntime:0};
  row.names=[...row.names].sort(cmp);row.sourceIds=[...row.sourceIds].sort(cmp);
  c.segments++;c.meters+=row.meters;if(row.names.length){c.named++;totals.namedSegments++;}
  for(const name of row.names)names.add(name);
  if(SIDES.every(side=>row.views[side]==='current')){c.fullReference++;totals.fullReference++;}
  if(SIDES.every(side=>row.runtime[side]==='passed')){c.fullRuntime++;totals.fullRuntime++;}
  cells.set(row.cell,c);
 }
 totals.distinctStreetLabels=names.size;totals.cells=cells.size;
 return {cellSize,totals,cells:[...cells.values()],segments};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);
 const ledger=args.find(a=>a.startsWith('--ledger='))?.slice('--ledger='.length);
 const world=args.find(a=>a.startsWith('--world='))?.slice('--world='.length);
 if(args.some(a=>!['--summary','--spans'].includes(a)&&!a.startsWith('--world=')&&!a.startsWith('--ledger=')))throw Error('Use --summary, --spans, --ledger=path, or --world=path');
 const {WORLD}=await import(world?pathToFileURL(resolve(world)).href:new URL('../webapp/src/games/tiranastreets/shared/world.mjs',import.meta.url).href);
 const result=auditInventory(WORLD,ledger?JSON.parse(readFileSync(ledger,'utf8')):[]);
 if(args.includes('--spans')){
  const spans=buildReviewSpans(result.segments);
  result.totals.reviewSpans=spans.length;
  result.totals.multiSegmentSpans=spans.filter(s=>s.members.length>1).length;
  if(!args.includes('--summary'))result.spans=spans;
 }
 if(args.includes('--summary'))delete result.segments;
 process.stdout.write(JSON.stringify(result)+'\n');
}
