import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WORLD as STREETS} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../src/games/tirana-street-detail/roadDetailCore.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {CLIPPED_WALL_PANELS as ESTABLISHED} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {buildWallCells,wallWorldMask,wallSegmentDistance,WALL_CELL} from '../src/games/tirana-environment/perimeterWallCore.mjs';

const PIN='dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602';
// One spatial batch per material/cell at runtime. Max is an upper bound, not a target.
export const BOUNDARY_LIMITS=Object.freeze({perCell:30,cityTotal:2500});
const fence=new Set(['wire-mesh','metal-rail','wood-rail']),wall=new Set(['masonry','concrete','stone']);
const kind=style=>style==='hedge'?'hedge':fence.has(style)?'fence':'wall';
const round=v=>+v.toFixed(6);
const asRow=p=>[p.id,p.edgeIndex,...p.a.map(round),...p.b.map(round),p.height,p.depth,p.style,p.surveyedHeight];
const totalLength=rows=>Math.round(rows.reduce((sum,r)=>sum+Math.hypot(r[4]-r[2],r[5]-r[3]),0)*100)/100;
const byKind=rows=>Object.fromEntries((rows.some(r=>r[8]==='hedge')?['fence','wall','hedge']:['fence','wall']).map(k=>{const g=rows.filter(r=>kind(r[8])===k);return [k,{ways:new Set(g.map(r=>r[0])).size,panels:g.length,metres:totalLength(g)}];}));
const key=p=>Math.floor(p.x/WALL_CELL)+':'+Math.floor(p.z/WALL_CELL);
const near=(a,b,c,d,gap)=>Math.min(a[0],b[0])-gap<=Math.max(c[0],d[0])&&
 Math.max(a[0],b[0])+gap>=Math.min(c[0],d[0])&&Math.min(a[1],b[1])-gap<=Math.max(c[1],d[1])&&Math.max(a[1],b[1])+gap>=Math.min(c[1],d[1]);

export function conflictsWithExisting(a,b,depth,rows){
 const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
 for(const r of rows){
  const c=[r[2],r[3]],d=[r[4],r[5]],gx=d[0]-c[0],gz=d[1]-c[1];
  const pad=(depth+r[7]+.11)/2+.24;
  if(!near(a,b,c,d,pad)||Math.abs(dx*gx+dz*gz)<.92*L*Math.hypot(gx,gz))continue;
  // Shared end at a corner is fine; detach only actual parallel overlaps.
  const proj=q=>((q[0]-a[0])*dx+(q[1]-a[1])*dz)/L;
  const v=proj(c),w=proj(d);
  if(Math.min(L,Math.max(v,w))-Math.max(0,Math.min(v,w))>.20&&wallSegmentDistance(a,b,c,d)<pad)return true;
 }
 return false;
}
export function stripTouchesTrack(a,b,depth,track){
 const m=depth/2+.55,bounds=track.bounds,pad=track.width/2+m+4;
 if(!near(a,b,[bounds[0],bounds[1]],[bounds[2],bounds[3]],pad))return false;
 const pts=track.points;
 for(let i=0;i<pts.length;i++){
  const p=pts[i],n=pts[(i+1)%pts.length],radius=Math.max(p.width||track.width,n.width||track.width)/2+m;
  const c=[p.x,p.z],d=[n.x,n.z];
  if(near(a,b,c,d,radius)&&wallSegmentDistance(a,b,c,d)<radius)return true;
 }
 return false;
}
const ribbonProbe=(p,track,exclude)=>{
 if(stripTouchesTrack(p.a,p.b,p.depth+.055,track))return true;
 const pad=track.width/2+p.depth/2+4;
 if(!near(p.a,p.b,[track.bounds[0],track.bounds[1]],[track.bounds[2],track.bounds[3]],pad))return false;
 const n=Math.ceil(p.len/.25);
 for(let i=0;i<=n;i++){
  const f=i/n;
  if(exclude(p.a[0]+(p.b[0]-p.a[0])*f,p.a[1]+(p.b[1]-p.a[1])*f,(p.depth+.055)/2+.42))return true;
 }
 return false;
};

export function compile(input,{streets=STREETS,racing=RACING,tracks=TRACKS.map(({id})=>makeTrack(id)),established=ESTABLISHED,limits=BOUNDARY_LIMITS,clearFixtures,reserveEstablished=false,allowHedges=false}={}){
 if(input.provenance.sha256!==PIN)throw new Error('Unexpected intermediate archive pin');
 if(!input.rows.every(r=>Array.isArray(r)&&r.length===10&&[...r.slice(0,8)].every(Number.isFinite)&&(fence.has(r[8])||wall.has(r[8])||allowHedges&&r[8]==='hedge')&&typeof r[9]==='boolean'))throw new Error('Invalid mapped boundary tuple');
 const good=new Map(), cutoff={racingWorld:0,rounding:0,activeRibbons:0,existingOrParallel:0,perCell:0,cityTotal:0};
 const streetClear=wallWorldMask(streets),raceClear=wallWorldMask(racing),ribbons=tracks.map(t=>[t,ribbonExclusion(t)]);
 const open=[...buildWallCells(input.rows,streets).values()].flat();
 let both=0;
 for(const p of open){
  if(!raceClear(p.a,p.b,p.depth+.055)){cutoff.racingWorld++;continue;}
  const row=asRow(p),q={...p,a:row.slice(2,4),b:row.slice(4,6)};
  if(!streetClear(q.a,q.b,p.depth+.055)||!raceClear(q.a,q.b,p.depth+.055)){cutoff.rounding++;continue;}
  both++;
  if(ribbons.some(([t,block])=>ribbonProbe(q,t,block))){cutoff.activeRibbons++;continue;}
  if(conflictsWithExisting(q.a,q.b,q.depth,established)){cutoff.existingOrParallel++;continue;}
  if(clearFixtures&&!clearFixtures(q)){cutoff.fixtures=(cutoff.fixtures||0)+1;continue;}
  const c=key(p);if(!good.has(c))good.set(c,[]);
  good.get(c).push(row);
 }
 const keys=[...good.keys()].sort((a,b)=>{const [x,z]=a.split(':').map(Number),[x2,z2]=b.split(':').map(Number);return x-x2||z-z2;});
 const rank=(a,b)=>Number(b[9])-Number(a[9])||Math.hypot(b[4]-b[2],b[5]-b[3])-Math.hypot(a[4]-a[2],a[5]-a[3])||a[0]-b[0]||a[1]-b[1];
 const reserved=new Map();
 if(reserveEstablished)for(const r of established){
  const cell=key({x:(r[2]+r[4])/2,z:(r[3]+r[5])/2});
  reserved.set(cell,(reserved.get(cell)??0)+1);
 }
 let available=0;
 for(const c of keys){
  const group=good.get(c).sort(rank),accepted=[];
  for(const row of group){
   if(conflictsWithExisting(row.slice(2,4),row.slice(4,6),row[7],accepted)){cutoff.existingOrParallel++;continue;}
   if(accepted.length+(reserved.get(c)??0)>=limits.perCell){cutoff.perCell++;continue;}
   accepted.push(row);
  }
  good.set(c,accepted);available+=accepted.length;
 }
 const rows=[];
 // Balance spatial coverage first instead of favouring the first source way IDs.
 const budget=limits.cityTotal-(reserveEstablished?established.length:0);
 for(let i=0;i<limits.perCell&&rows.length<budget;i++)
  for(const c of keys){const row=good.get(c)[i];if(row)rows.push(row);if(rows.length>=budget)break;}
 cutoff.cityTotal=available-rows.length;
 return {rows,stats:{...input.provenance,streetMaskedPieces:open.length,bothWorldPieces:both,cutoff,
  testedRaceRoutes:tracks.length,limits,renderCompatible:byKind(rows),renderedLength:totalLength(rows),
  streamCells:new Set(rows.map(r=>key({x:(r[2]+r[4])/2,z:(r[3]+r[5])/2}))).size}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const supplement=process.argv.slice(2).includes('--residential-areas-only');
 const args=process.argv.slice(2).filter(a=>a!=='--residential-areas-only');
 if(args.length!==1&&args.length!==2)throw new Error('Usage: node webapp/scripts/compile-tirana-mapped-boundaries.mjs [--residential-areas-only] INTERMEDIATE.json [OUTPUT.mjs]');
 const name=supplement?'mappedResidentialAreaBoundaryData.mjs':'mappedOrdinaryBoundaryData.mjs';
 const target=args[1]||fileURLToPath(new URL('../src/games/tirana-environment/'+name,import.meta.url));
 const input=JSON.parse(readFileSync(args[0],'utf8'));
 if(supplement!==Object.hasOwn(input.provenance.contexts,'mapped residential landuse')&&input.rows.length)throw new Error('Boundary batch does not match the selected source mode');
 const {rows,stats}=compile(input,supplement?{established:[...ESTABLISHED,...ORDINARY_BOUNDARY_PANELS]}:{});
 const prefix=supplement?'RESIDENTIAL_AREA_BOUNDARY':'ORDINARY_BOUNDARY';
 writeFileSync(target,'// Pinned source: © OpenStreetMap contributors, ODbL 1.0. Do not edit generated rows.\n'+
  'export const '+prefix+'_SOURCE='+JSON.stringify(stats)+';\n'+
  'export const '+prefix+'_PANELS=[\n'+rows.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n');
 console.log(JSON.stringify(stats));
}
