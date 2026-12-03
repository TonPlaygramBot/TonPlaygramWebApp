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
const ring = p => p.length>3 && p[0][0]===p.at(-1)[0] && p[0][1]===p.at(-1)[1] ? p.slice(0,-1) : p;
const edges = p => p.map((a,i)=>[a,p[(i+1)%p.length]]);
const area = p => Math.abs(edges(p).reduce((sum,[[x,z],[u,v]])=>sum+x*v-z*u,0)/2);
function pointSegmentSquared([x,z],[[a,b],[c,d]]) {
  const dx=c-a, dz=d-b;
  const n=dx*dx+dz*dz;
  const t=n ? Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/n)) : 0;
  return (x-a-t*dx)**2+(z-b-t*dz)**2;
}
function directedBoundaryDistance(from,to) {
  let largest=0;
  for(const [[x,z],[u,v]] of from){
    const steps=Math.max(1,Math.min(32,Math.ceil(Math.hypot(u-x,v-z)/2)));
    for(let n=0;n<steps;n++){
      const t=n/steps, q=[x+(u-x)*t,z+(v-z)*t];
      let best=Infinity;
      for(const edge of to) best=Math.min(best,pointSegmentSquared(q,edge));
      largest=Math.max(largest,best);
    }
  }
  return Math.sqrt(largest);
}
function compareOutline(left,right) {
  const a=ring(left), b=ring(right);
  const ad=area(a), bd=area(b);
  if(ad<.01 || bd<.01) return {state:'same-id-outline-invalid'};
  if(a.length===b.length && a.every(([x,z],i)=>x===b[i][0]&&z===b[i][1]))
    return {state:'same-id-outline-compatible',boundaryDistanceMetres:0,areaDeltaFraction:0};
  const ae=edges(a), be=edges(b);
  const distance=Math.max(directedBoundaryDistance(ae,be),directedBoundaryDistance(be,ae));
  const areaDelta=Math.abs(ad-bd)/Math.max(ad,bd);
  return {state:distance<=1 && areaDelta<=.12 ? 'same-id-outline-compatible' : 'same-id-outline-review',
    boundaryDistanceMetres:Math.round(distance*1000)/1000, areaDeltaFraction:Math.round(areaDelta*1000)/1000};
}
const positive = (value, ceiling) => typeof value==='number' && Number.isFinite(value) && value>0 && value<=ceiling;
function compareHeight(game, feature) {
  const h=game.height, sourceHeight=positive(feature.heightMetres,1500)?feature.heightMetres:null;
  const levels=Number.isInteger(feature.buildingLevels)&&positive(feature.buildingLevels,300)?feature.buildingLevels:null;
  if(sourceHeight!==null){
    const delta=positive(h,1500)?Math.round((sourceHeight-h)*100)/100:null;
    return {state:game.placeholder?'placeholder-source-metres-review':delta===null || Math.abs(delta)>1?'source-metres-difference-review':'source-metres-compatible',
      gameHeightMetres:positive(h,1500)?h:null, sourceHeightMetres:sourceHeight, sourceBuildingLevels:levels, deltaMetres:delta};
  }
  return {state:levels!==null?'source-levels-review':game.placeholder?'placeholder-no-source-height':'no-source-height',
    gameHeightMetres:positive(h,1500)?h:null, sourceHeightMetres:null, sourceBuildingLevels:levels, deltaMetres:null};
}
const boxContains = (a,b) => a[0]<=b[0] && a[1]<=b[1] && a[2]>=b[2] && a[3]>=b[3];

export function audit(world, source=null) {
  const cells=new Map(), index=new Map(), byId=new Map();
  const count=k=>{
    if(!cells.has(k)) cells.set(k,{cell:k,buildings:0,documentedHeightPlaceholders:0,majorRoadSegments:0,roads:0,sourceCandidates:0,sourceOutlineReviews:0,sourceHeightReviews:0});
    return cells.get(k);
  };
  for(const b of world.buildings){
    const box=polygonBounds(b.p);
    const c=count(cellAt(center(box)));
    c.buildings++;
    if(placeholder(b)) c.documentedHeightPlaceholders++;
    const bRecord={id:String(b.id),box,p:b.p,height:b.h,placeholder:placeholder(b)};
    const records=byId.get(bRecord.id)??[];
    records.push(bRecord);
    byId.set(bRecord.id,records);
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
      const linked=f.gameId==null ? [] : byId.get(String(f.gameId))??[];
      const exact=linked.length===1 ? linked[0] : null;
      const outline=linked.length>1 ? {state:'same-id-multiple-game-records-review'}
        : exact ? (gap(box,exact.box)>d ? {state:'same-id-displaced'} : compareOutline(f.p,exact.p))
        : {state:near.size ? 'near-existing-review' : 'candidate-no-nearby-game-envelope'};
      if(!linked.length && !near.size) count(cell).sourceCandidates++;
      const height=exact && outline.state==='same-id-outline-compatible'?compareHeight(exact,f):null;
      if(outline.state.startsWith('same-id-') && outline.state!=='same-id-outline-compatible') count(cell).sourceOutlineReviews++;
      if(height?.state.endsWith('-review')) count(cell).sourceHeightReviews++;
      queue.push({sourceId:f.id,cell,...outline,nearbyGameRecords:[...near].sort(),
        ...(height ? {height} : {}), ...(exact ? {matchedGameId:exact.id} : {})});
    }
  }
  const rows=[...cells.values()].sort((a,b)=>b.sourceCandidates-a.sourceCandidates || b.sourceOutlineReviews-a.sourceOutlineReviews || b.sourceHeightReviews-a.sourceHeightReviews || b.majorRoadSegments-a.majorRoadSegments || b.documentedHeightPlaceholders-a.documentedHeightPlaceholders || a.cell.localeCompare(b.cell));
  const totals=Object.fromEntries(['buildings','documentedHeightPlaceholders','roads','majorRoadSegments','sourceCandidates','sourceOutlineReviews','sourceHeightReviews'].map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)]));
  const evidenceCounts={outline:{},height:{}};
  for(const r of queue){
    evidenceCounts.outline[r.state]=(evidenceCounts.outline[r.state]??0)+1;
    if(r.height) evidenceCounts.height[r.height.state]=(evidenceCounts.height[r.height.state]??0)+1;
  }
  return {cellMetres:SIZE,bounds:world.bounds,origin:world.origin,totals,cellCount:rows.length,evidenceCounts,source:source?{name:source.name,license:source.license,captureDate:source.captureDate,sourceUrl:source.sourceUrl}:null,rows,queue,productionGeometryWritten:0};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const game=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const source=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):null;
  console.log(JSON.stringify(audit(game.WORLD, source), null, 2));
}
