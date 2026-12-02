import {createHash} from 'node:crypto';

const pointKey=(r,p)=>JSON.stringify([p,r.layer,r.bridge,r.tunnel]);
const wayKey=id=>/^(\d+)(?::\d+)?$/.exec(id)?.[1];
// Never assume adjacent unnamed segments are the same route without source way identity.
const identity=r=>r.names.length?'named:'+JSON.stringify(r.names):'unnamed:'+JSON.stringify([...new Set(r.sourceIds.map(wayKey).filter(Boolean))].sort());

/** Review batches only; this does not change a road, input approval, or traversal graph. */
export function buildReviewSpans(segments){
 const links=new Map(), endpoints=new Map(), visited=new Set();
 for(const r of segments){
  if(endpoints.has(r.id))throw Error('Duplicate segment '+r.id);
  const e=[pointKey(r,r.a),pointKey(r,r.b)];
  const label=identity(r),joinable=label!=='unnamed:[]';
  endpoints.set(r.id,{e,label,joinable});
  for(const k of e){if(!links.has(k))links.set(k,[]);links.get(k).push(r);}
 }
 const next=(r,k)=>{
  const adjacent=links.get(k),meta=endpoints.get(r.id);
  if(adjacent.length!==2||!meta.joinable)return null;
  const candidate=adjacent[0].id===r.id?adjacent[1]:adjacent[0];
  return endpoints.get(candidate.id).label===meta.label?candidate:null;
 };
 const spans=[];
 const walk=(first,start)=>{
  const members=[],cells=new Set();
  let r=first,k=start,end;
  let meters=0,fullReference=0,fullRuntime=0;
  while(r&&!visited.has(r.id)){
   visited.add(r.id);
   const e=endpoints.get(r.id).e,forward=k===e[0];
   end=forward?e[1]:e[0];
   members.push({id:r.id,forward});cells.add(r.cell);meters+=r.meters;
   fullReference+=Number(Object.values(r.views).every(v=>v==='current'));
   fullRuntime+=Number(Object.values(r.runtime).every(v=>v==='passed'));
   r=next(r,end);k=end;
  }
  const id=createHash('sha256').update(JSON.stringify(members.map(m=>m.id).sort())).digest('hex');
  spans.push({id,names:first.names,from:JSON.parse(start)[0],to:JSON.parse(end)[0],loop:end===start,members,cells:[...cells].sort(),meters,fullReference,fullRuntime});
 };
 const ordered=[...segments].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 // Walk from real ends first; starting in the middle would split an ordinary street.
 for(const r of ordered){
  if(visited.has(r.id))continue;
  const start=endpoints.get(r.id).e.find(k=>!next(r,k));
  if(start)walk(r,start);
 }
 for(const r of ordered)if(!visited.has(r.id))walk(r,endpoints.get(r.id).e[0]);
 return spans;
}
