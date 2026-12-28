// Only Career's free-roam calendar registers closures. Nothing is written
// to the shared graph, network state or saved routes.
const calendars = new WeakMap();
const layouts = new WeakMap();
const buffer = 16;

export function setTrafficDiversions(state, streets) {
  const active = new Set(streets.map(s=>s.district));
  const previous = calendars.get(state);
  if (previous && previous.streets.length===active.size &&
      previous.streets.every(s=>active.has(s.district))) return;
  if (previous) {
    for (let i=state.npcs.length-1;i>=0;i--) {
      const n=state.npcs[i];
      if (n.diversion && !active.has(n.diversion.district)) state.npcs.splice(i,1);
    }
  }
  if (active.size) calendars.set(state,{streets});
  else calendars.delete(state);
}

// Clip a directed lane to the whole street, including its two approaches.
// A single long boulevard link can cross both gates with neither end inside.
function entry(street, a, b) {
  const {x,z,s,c,length}=street;
  const dx=b.x-a.x, dz=b.z-a.z;
  let start=0, end=1;
  // Also called at the traffic update rate. Keep the slab test allocation-free.
  for (let axis=0;axis<2;axis++) {
    const at=axis ? (a.x-x)*s+(a.z-z)*c : (a.x-x)*c-(a.z-z)*s;
    const travel=axis ? dx*s+dz*c : dx*c-dz*s;
    const min=axis ? -length-buffer : -buffer, max=buffer;
    if (Math.abs(travel)<1e-7) {
      if (at<min || at>max) return;
      continue;
    }
    const u=(min-at)/travel, v=(max-at)/travel;
    start=Math.max(start,Math.min(u,v));
    end=Math.min(end,Math.max(u,v));
    if (start>end || end===0) return;
  }
  return start;
}

function inside(street,p) {
  const dx=p.x-street.x,dz=p.z-street.z;
  const along=dx*street.s+dz*street.c;
  return Math.abs(dx*street.c-dz*street.s)<buffer && along<buffer && along>-street.length-buffer;
}

function verge(street,gate,edge,heading,clearStreetPoint) {
  const dx=Math.sin(heading), dz=Math.cos(heading);
  for (const shift of [0,-3,-6]) for (const side of [1,-1]) {
    // Lane offsets are measured from the centre line. Try each pavement
    // beside this actual approach and reject buildings and other lanes.
    const offset=side*(edge.w/2+1.2)-edge.lane;
    const x=gate.x+shift*dx-offset*dz, z=gate.z+shift*dz+offset*dx;
    const along=(x-street.x)*street.s+(z-street.z)*street.c;
    const across=(x-street.x)*street.c-(z-street.z)*street.s;
    if (Math.hypot(across,Math.max(0,along,-street.length-along))<13) continue;
    if (clearStreetPoint({x,z},.55)) return {x,z,heading,diversion:{district:street.district,gate}};
  }
}

// Gather links for every newly opened street in a single pass. Most
// Tirana junctions lie outside the combined bounds of all active sites.
// Expand by link length so even a lane spanning the district is retained.
function streetLayouts(streets,graph,lanePoint,clearStreetPoint) {
  if (!layouts.has(graph)) layouts.set(graph,new Map());
  const cache=layouts.get(graph);
  const pending=streets.filter(r=>!cache.has(r.district)).map(street=>({
    street, mx:street.x-street.length*street.s/2, mz:street.z-street.length*street.c/2, edges:[]
  }));
  if (!pending.length) return cache;
  const minX=Math.min(...pending.map(p=>p.mx))-260, maxX=Math.max(...pending.map(p=>p.mx))+260;
  const minZ=Math.min(...pending.map(p=>p.mz))-260, maxZ=Math.max(...pending.map(p=>p.mz))+260;
  for (const outgoing of graph.links) for (const edge of outgoing) {
    const [ax,az]=graph.nodes[edge.from], len=edge.len;
    if (ax<minX-len || ax>maxX+len || az<minZ-len || az>maxZ+len) continue;
    for(const site of pending) {
      if (Math.max(Math.abs(ax-site.mx),Math.abs(az-site.mz))-len<=260) site.edges.push(edge);
    }
  }
  for(const site of pending)
    cache.set(site.street.district,layout(site,graph,lanePoint,clearStreetPoint));
  return cache;
}

function layout({street,mx,mz,edges},graph,lanePoint,clearStreetPoint) {
  const {s,c}=street;
  const blocked=new Map(), incoming=new Map(), candidates=[], nearby=[];
  for (const edge of edges) {
    const [ax,az]=graph.nodes[edge.from];
    // Index both directions explicitly. A one-way approach is absent
    // from the junction's outgoing links. Bound the search to this block.
    const span=Math.max(Math.abs(ax-mx),Math.abs(az-mz))-edge.len;
    if (!incoming.has(edge.to)) incoming.set(edge.to,[]);
    incoming.get(edge.to).push(edge);
    if (span>120) continue;
    nearby.push(edge);
    const a=lanePoint(edge,0), b=lanePoint(edge);
    const t=entry(street,a,b);
    if (t!=null) blocked.set(edge,t);
    if (t===0) continue;
    // At pedestrianised squares traffic already stops outside the plaza.
    // Put the officers on the nearest actual access roads there.
    const dx=b.x-a.x, dz=b.z-a.z;
    const approach=t ?? Math.min(1,((mx-a.x)*dx+(mz-a.z)*dz)/(edge.len*edge.len));
    if (approach<=0) continue;
    const gate=lanePoint(edge,approach);
    const alignment=Math.abs((dx*s+dz*c)/edge.len);
    candidates.push({gate,edge,heading:Math.atan2(dx,dz),
      cost:(t==null ? 1000 : -alignment*50)+Math.hypot(gate.x-mx,gate.z-mz)});
  }
  const posts=[];
  for (const {gate,edge,heading} of candidates.sort((a,b)=>a.cost-b.cost)) {
    if (posts.some(p=>Math.hypot(gate.x-p.x,gate.z-p.z)<22)) continue;
    const post=verge(street,gate,edge,heading,clearStreetPoint);
    if (!post) continue;
    posts.push(post);
    if (posts.length===2) break;
  }
  return {blocked,posts,incoming,nearby};
}

// Trace the closure to the last usable turn for each vehicle class. A narrow
// side street can let a car escape while leaving a bus stuck at the cordon.
function approaches(graph,incoming,blocked,bus) {
  const avoid=new Set();
  for (const edge of blocked.keys()) if (!bus || edge.busLane) avoid.add(edge);
  for (const edge of avoid) {
    if (blocked.get(edge)===0) continue;
    const exits=graph.links[edge.from];
    for (const previous of incoming.get(edge.from) || []) {
      if (bus && !previous.busLane) continue;
      if (!exits.some(e=>e.to!==previous.from && (!bus || e.busLane) && !avoid.has(e)))
        avoid.add(previous);
    }
  }
  return avoid;
}

// Cars already inside when the calendar changes may follow a short, legal
// chain out. Relax only directed lanes originating inside the closed area.
// Each chosen edge strictly reduces distance to an open lane, so the exit
// cannot loop or send a bus against the direction of a one-way street.
function escapeRoutes(graph,blocked,bus) {
  const cost=new Map(), routes=new Map();
  const interior=[];
  for (const [edge,t] of blocked) {
    if (t!==0 || bus && !edge.busLane) continue;
    interior.push(edge);
    if (graph.links[edge.to].some(e=>(!bus || e.busLane) && !blocked.has(e)))
      cost.set(edge.to,0);
  }
  let changed=true;
  while (changed) {
    changed=false;
    for (const edge of interior) {
      const distance=edge.len+(cost.get(edge.to)??Infinity);
      if (distance>=(cost.get(edge.from)??Infinity)) continue;
      cost.set(edge.from,distance);
      routes.set(edge.from,edge);
      changed=true;
    }
  }
  return routes;
}

// Clip the path actually driven from the last junction, including the
// lateral offset between two lanes. Check each nearby district separately:
// exiting one closure never gives permission to cross the next one.
export function diversionDistance(plan,edge,from,to,distance) {
  const streets=plan.nearby.get(edge);
  if (!streets) return Infinity;
  let gap=Infinity;
  for (const street of streets) {
    const t=entry(street,from,to);
    if (t>0 || t===0 && !inside(street,from)) gap=Math.min(gap,distance*t);
  }
  return gap;
}

export function trafficDiversions(state,graph,lanePoint,clearStreetPoint) {
  const calendar=calendars.get(state);
  if (!calendar || calendar.plan) return calendar?.plan;
  const blocked=new Map(), incoming=new Map(), nearby=new Map();
  const sites=streetLayouts(calendar.streets,graph,lanePoint,clearStreetPoint);
  for (const street of calendar.streets) {
    const site=sites.get(street.district);
    for (const [edge,t] of site.blocked) blocked.set(edge,Math.min(t,blocked.get(edge)??1));
    for (const [node,edges] of site.incoming) {
      if (!incoming.has(node)) incoming.set(node,new Set());
      for (const edge of edges) incoming.get(node).add(edge);
    }
    for (const edge of site.nearby) {
      if (!nearby.has(edge)) nearby.set(edge,[]);
      nearby.get(edge).push(street);
    }
    for (const [i,post] of site.posts.entries()) {
      const id='march-traffic-'+street.district+'-'+i;
      if (state.npcs.some(n=>n.id===id)) continue;
      state.npcs.push({...post,id,kind:'police',role:'traffic-controller',forceCharacter:'traffic_officer',
        motion:'idle',anim:'signal-stop',speed:0,health:100,weapon:null,downUntil:0});
    }
  }
  // A fork may have two different closures ahead. Backtrack from their
  // union, or each district would incorrectly see the other as a bypass.
  calendar.plan={blocked,nearby,
    avoid:approaches(graph,incoming,blocked,false),
    busAvoid:approaches(graph,incoming,blocked,true),
    escape:escapeRoutes(graph,blocked,false),busEscape:escapeRoutes(graph,blocked,true)};
  return calendar.plan;
}

// Prefer a legal side road, then a legal return lane. Drivers caught inside
// a new closure still need to clear it. The normal bus restrictions apply.
export function openExits(plan, exits, from, bus, position) {
  const legal=exits.filter(edge=>!bus || edge.busLane);
  for (const restricted of [bus ? plan.busAvoid : plan.avoid,plan.blocked]) {
    const open=legal.filter(edge=>!restricted.has(edge));
    if (open.length) {
      const onward=open.filter(edge=>edge.to!==from);
      return onward.length ? onward : open;
    }
  }
  if (position && legal.length) {
    const escape=(bus ? plan.busEscape : plan.escape).get(legal[0].from);
    if (escape && legal.includes(escape) && plan.nearby.get(escape)?.some(street=>
      inside(street,position))) return [escape];
  }
  return [];
}
