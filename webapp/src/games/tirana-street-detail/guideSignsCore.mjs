// Offline only. The client receives instructions, never the search graph.
const key=(a,b)=>a.join(',')+':'+b.join(',');
const open=v=>!v||['yes','public','permissive','designated'].includes(v);
const ordinary=r=>!r.walk&&!r.cycle&&r.w>=2.75&&
 !['service','track','construction','steps','footway','path','pedestrian','cycleway'].includes(r.highway)&&
 open(r.access??r.tags?.access)&&open(r.motorVehicle??r.tags?.motor_vehicle)&&open(r.tags?.vehicle);
const atGrade=r=>!r.bridge&&!r.tunnel&&Number(r.layer??0)===0&&
 !r.tags?.junction&&r.tags?.covered!=='yes'&&r.tags?.sidewalk!=='no'&&
 !/^(motorway|trunk)/.test(r.highway||'');
const major=r=>/^(primary|secondary|tertiary)$/.test(r.highway)||r.w>=6.5||r.name?.startsWith('Bulevardi ');
const dot=(a,b)=>a.x*b.x+a.z*b.z;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

/** Use the game's legal edges as-is. Source road attributes can only remove
 * links. Do not snap across neighbouring nodes or add reverse connections. */
export function guideNetwork(world){
 const {nodes,edges,directions}=world.graph;
 const incoming=nodes.map(()=>[]),outgoing=nodes.map(()=>[]);
 const roads=new Map(),streets=new Map();
 for(const r of world.roads)if(!r.walk&&!r.cycle){
  const k=key(r.a,r.b);
  if(roads.has(k)||roads.has(key(r.b,r.a))) {
   roads.set(k,null);roads.set(key(r.b,r.a),null);
  }else roads.set(k,r);
 }
 function add(from,to,r,length){
  const a=nodes[from],b=nodes[to],link={from,to,r,length,x:(b[0]-a[0])/length,z:(b[1]-a[1])/length};
  outgoing[from].push(link);incoming[to].push(link);
  if(r.name){
   if(!streets.has(r.name))streets.set(r.name,new Set());
   streets.get(r.name).add(from);
  }
 }
 edges.forEach(([a,b],i)=>{
  const p=nodes[a],q=nodes[b],forward=roads.get(key(p,q)),r=forward||roads.get(key(q,p));
  if(!r||!ordinary(r))return;
  const length=distance(p,q);
  if(length<.05)return;
  const one=r.oneway===-1||r.tags?.oneway==='-1'?-1:
   r.oneway||['yes','true','1'].includes(r.tags?.oneway)?1:0;
  const direction=forward?one:-one;
  if(directions?.[i]!==-1&&direction!==-1)add(a,b,r,length);
  if(directions?.[i]!==1&&direction!==1)add(b,a,r,length);
 });
 return {nodes,incoming,outgoing,streets};
}

/** A district marker or a landmark is often in a building or a square.
 * Stop on the closest mapped street, never invent a driveway into the POI.
 * For a named road, every node that can enter that road is a goal. */
export function guideGoals(graph,target) {
 if(target.road)return [...(graph.streets.get(target.road)??[])];
 let best=target.radius??120,goal=-1;
 for(let i=0;i<graph.nodes.length;i++){
  if(!graph.incoming[i].length||!graph.outgoing[i].length)continue;
  const d=distance(graph.nodes[i],target.point);
  if(d<best){best=d;goal=i;}
 }
 return goal<0?[]:[goal];
}

/** One bounded, multi-source, reverse Dijkstra per destination. Following
 * next[] always reduces distance and ends on an actual destination node. */
export function guideRoute(graph,target){
 const costs=new Float64Array(graph.nodes.length).fill(Infinity);
 const next=new Int32Array(graph.nodes.length).fill(-1);
 const heap=[];
 function push(node,cost){
  let i=heap.length;
  while(i>0){
   const parent=(i-1)>>1;
   if(heap[parent].cost<=cost)break;
   heap[i]=heap[parent];i=parent;
  }
  heap[i]={node,cost};
 }
 function pop(){
  const head=heap[0],last=heap.pop();
  if(!heap.length)return head;
  let i=0;
  while(i*2+1<heap.length){
   let child=i*2+1;
   if(heap[child+1]?.cost<heap[child].cost)child++;
   if(heap[child].cost>=last.cost)break;
   heap[i]=heap[child];i=child;
  }
  heap[i]=last;return head;
 }
 const goals=guideGoals(graph,target);
 for(const node of goals){costs[node]=0;push(node,0);}
 while(heap.length){
  const {node,cost}=pop();
  if(cost>costs[node])continue;
  for(const leg of graph.incoming[node]){
   const total=cost+leg.length;
   if(total>=costs[leg.from]||total>target.range)continue;
   costs[leg.from]=total;next[leg.from]=node;push(leg.from,total);
  }
 }
 return {next,costs,goals,target};
}

// +Z is south. On a northbound approach, the driver's right is +X.
export function guideArrow(incoming,exit){
 const cosine=dot(incoming,exit);
 if(cosine>.91)return 0;
 if(cosine<-.5||cosine>.71)return null;
 return incoming.x*exit.z-incoming.z*exit.x>0?1:-1;
}

function instructions(graph,approach,routes){
 const node=approach.to,exits=graph.outgoing[node].filter(e=>e.to!==approach.from);
 const choices=new Map();
 const laneTags=(approach.r.tags?.['turn:lanes']||'').split(/[|;]/);
 for(const exit of exits){
  const turn=guideArrow(approach,exit);
  if(turn==null||!atGrade(exit.r)||!exit.r.name||exit.length<2)continue;
  if(exits.some(e=>e!==exit&&guideArrow(approach,e)===turn))continue;
  if(laneTags.every(t=>t&&t!=='none'&&!t.includes(['left','through','right'][turn+1])))continue;
  for(const {costs,next,target} of routes){
   if(next[node]!==exit.to||target.road===approach.r.name||costs[node]<105)continue;
   // Filter short detours which would direct a driver away from a nearby
   // destination and back around the same junction.
   if(target.point){
    const direct=distance(graph.nodes[node],target.point);
    if(direct<160||costs[node]>direct*1.85+60||
       distance(graph.nodes[exit.to],target.point)>direct+exit.length*.35)continue;
   }
   const match=exit.r.tags?.destination?.split(';').includes(target.name);
   const score=target.priority+costs[node]/target.range-(match?.45:0);
   if(choices.has(turn)&&choices.get(turn).score<=score)continue;
   choices.set(turn,{score,line:[target.name,turn,target.kind]});
  }
 }
 if(choices.size<2)return;
 const pick=Array.from(choices.values()).sort((a,b)=>a.score-b.score).slice(0,2);
 if(pick.every(p=>p.line[2]==='road'))return;
 return pick.sort((a,b)=>Math.abs(a.line[1])-Math.abs(b.line[1])||a.line[1]-b.line[1]);
}

// Trace the approach back only through unbranched segments of the same road.
// An intervening junction before the indicated turn would make arrows ambiguous.
function site(graph,approach,clear){
 let lead=approach,total=0;
 for(let count=0;count<10&&total<35;count++){
  const [cx,cz]=graph.nodes[lead.to],angle=Math.atan2(-lead.x,-lead.z);
  for(const ahead of [20,24,16,28,12,32,10]){
   const along=ahead-total;
   if(along<.3||along>lead.length-.3)continue;
   for(const pad of [1.76,2.22]){
    const side=lead.r.w/2+pad;
    const x=+(cx-lead.x*along-lead.z*side).toFixed(2);
    const z=+(cz-lead.z*along+lead.x*side).toFixed(2);
    if(clear(x,z))return [x,z,+angle.toFixed(6)];
   }
  }
  total+=lead.length;
  const previous=graph.incoming[lead.from].filter(e=>e.from!==lead.to);
  if(previous.length!==1||graph.outgoing[lead.from].some(e=>e.to!==previous[0].from&&e.to!==lead.to))break;
  lead=previous[0];
  if(lead.r.name!==approach.r.name||dot(lead,approach)<.993||!atGrade(lead.r))break;
 }
}

export function planGuideSigns(graph,targets,clear){
 const routes=targets.map(t=>guideRoute(graph,t)).filter(r=>r.goals.length);
 const candidates=[];
 for(let i=0;i<graph.nodes.length;i++){
  if(graph.outgoing[i].length<2)continue;
  for(const leg of graph.incoming[i]){
   if(!leg.r.name||leg.r.w<4||leg.length<1.5||!atGrade(leg.r))continue;
   const pick=instructions(graph,leg,routes);
   if(!pick)continue;
   const priority=(major(leg.r)?3:0)+Math.min(leg.r.w,10)/5-pick[0].score-pick[1].score;
   candidates.push({leg,pick,priority});
  }
 }
 const chosen=[],used=new Set();
 for(const {leg,pick} of candidates.sort((a,b)=>b.priority-a.priority)){
  if(used.has(leg.to))continue;
  const at=site(graph,leg,(x,z)=>!chosen.some(row=>(x-row[1])**2+(z-row[2])**2<135**2)&&clear(x,z));
  if(!at)continue;
  const face={x:-Math.sin(at[2]),z:-Math.cos(at[2])};
  if(pick.some(p=>graph.outgoing[leg.to].filter(e=>guideArrow(face,e)===p.line[1]).length!==1))continue;
  chosen.push([leg.from+'>'+leg.to,...at,pick[0].line,pick[1].line]);
  used.add(leg.to);
 }
 return chosen;
}
