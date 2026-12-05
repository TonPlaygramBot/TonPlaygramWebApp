// Point-to-point local event planning, deliberately not registered as a lap race.
const MIN_WIDTH=6;
const STREET_TYPES=new Set(['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified']);
const key=([x,z])=>`${x},${z}`;
const edgeKey=(a,b)=>`${a}>${b}`;
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const denied=(v)=>['no','private','destination','customers','delivery','agricultural','forestry','permit'].includes(v);

function usable(road){
 const t=road.tags??{};
 return !road.walk&&!road.cycle&&!road.tunnel&&!road.construction&&!road.proposed&&
   ![road.access,road.motorVehicle,t.access,t.motor_vehicle,t.motorcar].some(denied)&&
   ([undefined,0,'0'].includes(road.layer)||road.bridge&&[1,'1',2,'2'].includes(road.layer))&&
   STREET_TYPES.has(road.highway)&&road.w>=MIN_WIDTH&&Number.isFinite(road.w)&&
   [road.a,road.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))&&gap(road.a,road.b)>.01;
}
function heapPush(heap,value){
 let i=heap.length;heap.push(value);
 while(i){const p=(i-1)>>1;if(heap[p][0]<=value[0])break;heap[i]=heap[p];i=p;}
 heap[i]=value;
}
function heapPop(heap){
 const first=heap[0],last=heap.pop();
 if(heap.length){let i=0;while(i*2+1<heap.length){
   let child=i*2+1;if(child+1<heap.length&&heap[child+1][0]<heap[child][0])child++;
   if(heap[child][0]>=last[0])break;heap[i]=heap[child];i=child;
  }heap[i]=last;
 }return first;
}

export function sprintRoadGraph(roads){
 const points=new Map(),adj=new Map(),byStreet=new Map();
 const add=(a,b,d)=>{
  if(!adj.has(a))adj.set(a,new Map());if(!adj.has(b))adj.set(b,new Map());
  // Duplicate render segments never merge opposing directions or widen a source edge.
  const old=adj.get(a).get(b);
  if(!old||old.width<d.width)adj.get(a).set(b,d);
 };
 for(const r of roads){
  if(!usable(r))continue;
  const a=key(r.a),b=key(r.b),name=r.name??'',edge={width:r.w,length:gap(r.a,r.b),name,sourceId:r.id??null};
  if(!points.has(a))points.set(a,[...r.a]);if(!points.has(b))points.set(b,[...r.b]);
  if(name){if(!byStreet.has(name))byStreet.set(name,new Set());
   byStreet.get(name).add(a);byStreet.get(name).add(b);}
  const dir=r.tags?.oneway;
  if(dir==='-1'||dir==='reverse'){add(b,a,edge);continue;}
  add(a,b,edge);
  if((dir==='no'||!r.oneway)&&r.tags?.junction!=='roundabout')add(b,a,edge);
 }
 return {points,adj,byStreet};
}

export function sprintStreetAnchors(graph,street,sample,limit=16){
 return [...(graph.byStreet.get(street)??[])].sort((a,b)=>
   gap(graph.points.get(a),sample)-gap(graph.points.get(b),sample)||a.localeCompare(b)).slice(0,limit);
}

function findPath(graph,start,finish,overlap,allowEdge,penalty=2){
 if(!graph.points.has(start)||!graph.points.has(finish)||start===finish)return null;
 const visitedCost=new Map([[start,0]]),prev=new Map(),queue=[];
 heapPush(queue,[0,0,start]);
 while(queue.length){
  const [,d,a]=heapPop(queue);if(d!==visitedCost.get(a))continue;
  if(a===finish){
   const ids=[a];while(ids.at(-1)!==start)ids.push(prev.get(ids.at(-1)));ids.reverse();
   const path=[],streetNames=[];let length=0,minWidth=Infinity,sharedLength=0;
   for(let i=0;i+1<ids.length;i++){
    const u=ids[i],v=ids[i+1],e=graph.adj.get(u).get(v);
    path.push({a:graph.points.get(u),b:graph.points.get(v),...e});
    length+=e.length;minWidth=Math.min(minWidth,e.width);
    if(overlap.has(edgeKey(u,v)))sharedLength+=e.length;
    if(e.name&&streetNames.at(-1)!==e.name)streetNames.push(e.name);
   }
   return {path,points:ids.map(id=>[...graph.points.get(id)]),streetNames,length,minWidth,sharedLength};
  }
  for(const [b,e] of graph.adj.get(a)??[]){
   if(!allowEdge(graph.points.get(a),graph.points.get(b),e))continue;
   const cost=d+e.length*(1+(overlap.has(edgeKey(a,b))?penalty:0))*(1+.18*Math.max(0,10-e.width));
   if(cost>=(visitedCost.get(b)??Infinity))continue;
   visitedCost.set(b,cost);prev.set(b,a);
   heapPush(queue,[cost+gap(graph.points.get(b),graph.points.get(finish)),cost,b]);
  }
 }
 return null;
}

/** Two directed alternatives from the same start to the same finish, or null.
 * A road snapshot is game geography, not a current real-world driving itinerary. */
export function planOpenCitySprint(graph,start,finish,{allowEdge=()=>true}={}){
 const direct=findPath(graph,start,finish,new Set(),allowEdge);if(!direct)return null;
 const used=new Set(direct.path.map(e=>edgeKey(key(e.a),key(e.b))));
 const alternatives=[];
 for(const penalty of [.32,.55,.85,1.2,1.6,2]){
  const choice=findPath(graph,start,finish,used,allowEdge,penalty);
  if(choice&&choice.sharedLength/Math.min(direct.length,choice.length)<=.78&&choice.length<=direct.length*1.40)alternatives.push(choice);
 }
 const alternate=alternatives.sort((a,b)=>a.length-b.length||a.sharedLength-b.sharedLength)[0];
 return alternate?{direct,alternate}:null;
}

/** Ordered, one-pass timing gates for an open event. Gate width never extends
 * outside the mapped lane edge; no finish→start wrapping or closed-loop laps. */
export function openSprintGates(course,spacing=175){
 if(!course?.path?.length||!Number.isFinite(spacing)||spacing<20)throw Error('Invalid sprint geometry');
 const gates=[];let distance=0,next=spacing;
 for(const [i,edge] of course.path.entries()){
  const {a,b,width,length}=edge;
  if(![width,length,...a,...b].every(Number.isFinite)||width<MIN_WIDTH||length<=0)throw Error('Invalid sprint edge');
  const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
  const emit=(d)=>{const t=d/length;gates.push({x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,dx,dz,halfWidth:width/2-.5,distance:distance+d});};
  while(next<=distance+length+1e-5){emit(Math.min(length,next-distance));next+=spacing;}
  if(i===course.path.length-1&&Math.abs((gates.at(-1)?.distance??-Infinity)-(distance+length))>1e-5)emit(length);
  distance+=length;
 }
 return Object.freeze(gates.map(Object.freeze));
}
export const startOpenSprint=()=>({nextGate:0,finished:false,finishTime:null});
/** Given two successive fixed-step poses, consume only the next gate and only
 * crossing it in-course. Recovery transitions never register a gate. */
export function stepOpenSprint(state,gates,before,after,{elapsed,recovered=false}={}){
 if(state.finished||recovered||![before?.x,before?.z,after?.x,after?.z,elapsed].every(Number.isFinite)||
    elapsed<0||Math.hypot(after.x-before.x,after.z-before.z)>10)return state;
 const g=gates[state.nextGate];if(!g)return state;
 const u=(before.x-g.x)*g.dx+(before.z-g.z)*g.dz,v=(after.x-g.x)*g.dx+(after.z-g.z)*g.dz;
 if(u>=0||v<0)return state;
 const t=-u/(v-u),x=before.x+(after.x-before.x)*t-g.x,z=before.z+(after.z-before.z)*t-g.z;
 if(Math.abs(x*-g.dz+z*g.dx)>g.halfWidth)return state;
 const nextGate=state.nextGate+1,finished=nextGate===gates.length;
 return {nextGate,finished,finishTime:finished?elapsed:null};
}
