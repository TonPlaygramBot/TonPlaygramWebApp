/** Keep the original centre byte-for-byte. Attach source segments only where a
 * complete duplicated road segment proves the shared endpoint correspondence.
 * Never join coincident crossings or nearby endpoints by distance. */
export function extendNeighbourhood(core,region){
 // Index the smaller set: the second extension compares 675 roads against
 // ~100k. Bucket by the smaller X and require all four coordinates to match.
 // Keep every repeated record within the new region, exactly as in the archive.
 const duplicates=overlapWithCore(core.roads,region.roads);
 // Only core nodes at duplicate endpoints can establish a seam.
 // Index their X coordinates, then check the exact pair and reject ties.
 const nodes=core.graph.nodes.slice(),edges=core.graph.edges.slice();
 const directions=edges.map((_,i)=>core.graph.directions?.[i]??0);
 const oldNodes=new Map();
 for(const road of duplicates){
  if(road.walk||road.bridge||road.tunnel||road.layer)continue;
  oldNodes.set(road.a[0],[]);
  oldNodes.set(road.b[0],[]);
 }
 for(let i=0;i<nodes.length;i++)oldNodes.get(nodes[i][0])?.push(i);
 const proven=new Map(),conflicts=new Set();
 function prove(id,p){
  let hit;
  for(const i of oldNodes.get(p[0])){
   if(!equal(nodes[i],p))continue;
   if(hit!==undefined)return;
   hit=i;
  }
  if(hit===undefined)return;
  if(proven.has(id)&&proven.get(id)!==hit)conflicts.add(id);
  else proven.set(id,hit);
 }
 for(const r of duplicates){
  if(r.walk||r.bridge||r.tunnel||r.layer)continue;
  prove(r.nodeA,r.a);
  prove(r.nodeB,r.b);
 }
 for(const id of conflicts)proven.delete(id);
 const inverse=new Map();for(const [id,index] of proven){if(!inverse.has(index))inverse.set(index,[]);inverse.get(index).push(id);}
 for(const ids of inverse.values())if(ids.length>1)for(const id of ids)proven.delete(id);
 const aliasCandidates=new Map(),ambiguous=new Set();
 for(const r of region.roads){if(r.bridge||r.tunnel||r.layer||!duplicates.has(r))continue;
  for(const [id,p] of [[r.nodeA,r.a],[r.nodeB,r.b]]){const key=`${p[0]}:${p[1]}:0`;if(aliasCandidates.has(id)&&aliasCandidates.get(id)!==key)ambiguous.add(id);else aliasCandidates.set(id,key);}
 }
 const aliasReverse=new Map();for(const [id,key] of aliasCandidates){if(!aliasReverse.has(key))aliasReverse.set(key,[]);aliasReverse.get(key).push(id);}
 for(const ids of aliasReverse.values())if(ids.length>1)for(const id of ids)ambiguous.add(id);
 const sourceNodeAliases=Object.fromEntries([...aliasCandidates].filter(([id])=>!ambiguous.has(id)));
 // Node indices are bounded by the core and two endpoints per road.
 // Keep a string fallback beyond exact integer range.
 const stride=nodes.length+2*region.roads.length+1;
 const edgeKey=(a,b)=>stride<=2**26?Math.min(a,b)*stride+Math.max(a,b):
  a<b?`${a}:${b}`:`${b}:${a}`;
 const edgeKeys=new Set();
 for(const [a,b] of edges)edgeKeys.add(edgeKey(a,b));
 const nodeIds=new Map(proven);
 function index(id,point){
  let i=nodeIds.get(id);
  if(i===undefined){i=nodes.length;nodeIds.set(id,i);nodes.push(point);}
  return i;
 }
 const routable=r=>!r.walk&&!r.cycle&&!r.tunnel&&!r.bridge&&r.layer===0&&!['private','no'].includes(r.access)&&!['private','no'].includes(r.motorVehicle)&&!['track','steps'].includes(r.highway);
 for(const r of region.roads){
  if(!routable(r))continue;
  const a=index(r.nodeA,r.a),b=index(r.nodeB,r.b);
  const key=edgeKey(a,b);
  if(edgeKeys.has(key))continue;
  edgeKeys.add(key);
  edges.push([a,b]);
  directions.push(r.oneway===-1?-1:r.oneway===true||r.oneway===1?1:0);
 }
 const graph=connectedComponent(nodes,edges,directions);
 const newRoads=region.roads.filter(r=>!duplicates.has(r));
 return {...core,bounds:region.bounds,roads:[...core.roads,...newRoads],buildings:[...core.buildings,...region.buildings],
  water:[...(core.water??[]),...(region.water??[]).filter(w=>w.line)],
  waterAreas:[...(core.waterAreas??[]),...(region.water??[]).filter(w=>w.polygons)],
  sourceNodeAliases:{...(core.sourceNodeAliases||{}),...sourceNodeAliases},
  graph,
  regionalSource:region.source,regionalCoverage:{sourceRoads:region.roads.length,addedRoads:newRoads.length,addedBuildings:region.buildings.length,provenSeamNodes:proven.size},
  attribution:core.attribution,source:core.source,sourceSha256:core.sourceSha256};
}


// At this step only undirected membership matters. Union by size avoids
// constructing adjacency lists and sorting visited IDs. The subsequent
// directed pass still checks both ways of every return trip.
function connectedComponent(points,pairs,signs){
 const parent=new Int32Array(points.length).fill(-1);
 function root(i){
  while(parent[i]>=0){
   const next=parent[i];
   if(parent[next]>=0)parent[i]=parent[next];
   i=next;
  }
  return i;
 }
 for(const [a,b] of pairs){
  let u=root(a),v=root(b);
  if(u===v)continue;
  if(parent[u]>parent[v]){const swap=u;u=v;v=swap;}
  parent[u]+=parent[v];
  parent[v]=u;
 }
 const centre=root(0),remap=new Int32Array(points.length).fill(-1);
 const nodes=[],edges=[],directions=[];
 // Preserve archive order and independent point arrays for each consumer.
 for(let i=0;i<points.length;i++){
  if(root(i)!==centre)continue;
  remap[i]=nodes.length;
  nodes.push(points[i].slice());
 }
 for(let i=0;i<pairs.length;i++){
  const [a,b]=pairs[i];
  if(remap[a]<0)continue;
  edges.push([remap[a],remap[b]]);
  directions.push(signs[i]);
 }
 return {nodes,edges,directions};
}

function overlapWithCore(core, incoming) {
 const reversed = incoming.length < core.length;
 const smaller = reversed ? incoming : core;
 const larger = reversed ? core : incoming;
 const byX = new Map();
 const duplicates = new Set();
 for(const r of smaller){
  const key=Math.min(r.a[0],r.b[0]);
  const bucket=byX.get(key);
  if(bucket)bucket.push(r);
  else byX.set(key,[r]);
 }
 for(const r of larger){
  const bucket=byX.get(Math.min(r.a[0],r.b[0]));
  if(!bucket)continue;
  for(const other of bucket){
   if(!!r.walk!==!!other.walk)continue;
   if((equal(r.a,other.a)&&equal(r.b,other.b))||(equal(r.a,other.b)&&equal(r.b,other.a))){
    duplicates.add(reversed?other:r);
    if(!reversed)break;
   }
  }
 }
 return duplicates;
}
function equal(a,b){return a[0]===b[0]&&a[1]===b[1]}
