import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const SIZE = 250;
const placeholder = b => b.heightBasis === 'Unknown height; one-storey visual placeholder';
const major = r => /^(trunk|primary|secondary|tertiary)(_link)?$/.test(r.highway??'');
const key = (x,z) => `${x}:${z}`;
const cellAt = ([x,z]) => key(Math.floor(x/SIZE), Math.floor(z/SIZE));
const polygonBounds = p => {
  if (!Array.isArray(p) || p.length < 3 || p.some(v => v?.length !== 2 || !v.every(Number.isFinite))) throw Error('Invalid footprint coordinates');
  const box=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,z] of p){
    box[0]=Math.min(box[0],x); box[1]=Math.min(box[1],z);
    box[2]=Math.max(box[2],x); box[3]=Math.max(box[3],z);
  }
  if(box[0]===box[2] || box[1]===box[3]) throw Error('Degenerate footprint envelope');
  return box;
};
const center = b => [(b[0]+b[2])/2, (b[1]+b[3])/2];
function* boundsKeys([x0,z0,x1,z1]){
  for(let x=Math.floor(x0/SIZE);x<=Math.floor(x1/SIZE);x++)
    for(let z=Math.floor(z0/SIZE);z<=Math.floor(z1/SIZE);z++) yield key(x,z);
}
const gap = (a,b) => Math.hypot(Math.max(0,a[0]-b[2],b[0]-a[2]),Math.max(0,a[1]-b[3],b[1]-a[3]));
const boxContains = (a,b) => a[0]<=b[0] && a[1]<=b[1] && a[2]>=b[2] && a[3]>=b[3];

export function audit(world, source=null) {
  const cells=new Map(), index=new Map(), byId=new Map();
  const count=k=>{
    if(!cells.has(k)) cells.set(k,{cell:k,buildings:0,documentedHeightPlaceholders:0,majorRoadSegments:0,roads:0,sourceCandidates:0});
    return cells.get(k);
  };
  for(const b of world.buildings){
    const box=polygonBounds(b.p);
    const c=count(cellAt(center(box)));
    c.buildings++;
    if(placeholder(b)) c.documentedHeightPlaceholders++;
    const bRecord={id:String(b.id),box};
    byId.set(bRecord.id,bRecord);
    for(const k of boundsKeys(box)){
      if(!index.has(k)) index.set(k,[]);
      index.get(k).push(bRecord);
    }
  }
  for(const r of world.roads){
    if (![...r.a,...r.b].every(Number.isFinite)) throw Error('Invalid road coordinates');
    const c=count(cellAt([(r.a[0]+r.b[0])/2,(r.a[1]+r.b[1])/2]));
    c.roads++;
    if(major(r)) c.majorRoadSegments++;
  }
  const queue=[];
  if(source){
    const {name,license,captureDate,features,worldOrigin,sourceUrl}=source;
    const parsedDate=Date.parse(captureDate);
    const date=Number.isFinite(parsedDate) && typeof captureDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(captureDate) && new Date(parsedDate).toISOString().slice(0,10)===captureDate;
    if(typeof name!=='string'||!name.trim()||typeof license!=='string'||!license.trim()||!date||!Array.isArray(features)) throw Error('Source name, verified license, date and footprint features required');
    let url;
    try { url=new URL(sourceUrl); } catch { throw Error('HTTPS source provenance required'); }
    if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS source provenance required');
    if(/google|street\s*view/i.test(name)||/(^|\.)google\.[a-z.]+$/i.test(url.hostname)) throw Error('Google is for separate manual visual QA only');
    if(!Array.isArray(worldOrigin)||worldOrigin.length!==2||worldOrigin.some((v,i)=>v!==world.origin[i])) throw Error('Source must use exact game world origin and projection');
    const seen=new Set();
    for(const f of features){
      if((typeof f.id!=='string' && typeof f.id!=='number') || String(f.id).trim()==='' || seen.has(String(f.id))) throw Error('Missing or duplicate reference ID');
      seen.add(String(f.id));
      const box=polygonBounds(f.p), cell=cellAt(center(box));
      if(!boxContains(world.bounds,box)){
        queue.push({sourceId:f.id,cell,state:'outside-review-bounds'});
        continue;
      }
      const near=new Set();
      const d=5;
      for(const k of boundsKeys([box[0]-d,box[1]-d,box[2]+d,box[3]+d]))
        for(const b of index.get(k)??[]) if(gap(box,b.box)<=d) near.add(b.id);
      const exact=f.gameId==null ? null : byId.get(String(f.gameId));
      const state=exact ? (gap(box,exact.box)>d ? 'same-id-displaced' : 'same-id-check-footprint') : near.size ? 'near-existing-review' : 'candidate-no-nearby-game-envelope';
      if(!exact && !near.size) count(cell).sourceCandidates++;
      queue.push({sourceId:f.id,cell,state,nearbyGameRecords:[...near].sort()});
    }
  }
  const rows=[...cells.values()].sort((a,b)=>b.sourceCandidates-a.sourceCandidates || b.majorRoadSegments-a.majorRoadSegments || b.documentedHeightPlaceholders-a.documentedHeightPlaceholders || a.cell.localeCompare(b.cell));
  const totals=Object.fromEntries(['buildings','documentedHeightPlaceholders','roads','majorRoadSegments','sourceCandidates'].map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)]));
  return {cellMetres:SIZE,bounds:world.bounds,origin:world.origin,totals,cellCount:rows.length,source:source?{name:source.name,license:source.license,captureDate:source.captureDate,sourceUrl:source.sourceUrl}:null,rows,queue,productionGeometryWritten:0};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const career=process.argv[2]==='--career';
  const game=career?await import('../webapp/src/games/tiranastreets-november/shared/world.mjs'):
    await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const file=process.argv[career?3:2];
  const source=file?JSON.parse(await readFile(file,'utf8')):null;
  console.log(JSON.stringify(audit(game.WORLD, source), null, 2));
}
