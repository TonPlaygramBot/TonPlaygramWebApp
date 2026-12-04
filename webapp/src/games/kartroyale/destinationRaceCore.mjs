// Graph-only route contract for future offline point-to-point races.
// No simulation, navigation, purchases or network protocol is changed here.
export const DESTINATION_MIN_WIDTH = 6.2;
const pointKey = p => p.join(',');
const edgeKey = (a,b) => `${pointKey(a)};${pointKey(b)}`;
const isPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const forbidden = new Set(['motorway','motorway_link','construction','proposed','abandoned','footway','cycleway','steps','pedestrian','path']);
const blockedAccess = new Set(['no','private','destination','delivery','customers','permit']);
const meters = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

function buildDestinationIndex(world) {
  const graph = new Set(), roads = new Map();
  for (const [i,[a,b]] of world.graph.edges.entries()) {
    const p=world.graph.nodes[a], q=world.graph.nodes[b], dir=world.graph.directions[i];
    if (!isPoint(p) || !isPoint(q)) continue;
    if (dir === 0 || dir === 1) graph.add(edgeKey(p,q));
    if (dir === 0 || dir === -1) graph.add(edgeKey(q,p));
  }
  let add = (a,b,r) => {
    const key=edgeKey(a,b);
    if (!graph.has(key) || !meters(a,b)) return;
    const old=roads.get(key);
    if (!old || r.w>old.w || (r.w===old.w && r.name<old.name)) roads.set(key,r);
  };
  for (const r of world.roads) {
    if (!r.name || !isPoint(r.a) || !isPoint(r.b) || !Number.isFinite(r.w) || r.w<DESTINATION_MIN_WIDTH ||
      r.walk || r.cycle || r.tunnel || r.construction || r.proposed ||
      forbidden.has(r.highway) || blockedAccess.has(r.access) || blockedAccess.has(r.motorVehicle)) continue;
    if (r.oneway!==-1) add(r.a,r.b,r);
    if (!r.oneway || r.oneway===-1) add(r.b,r.a,r);
  }
  return roads;
}

/** Prove that every step is in both road geometry and the directed game graph.
 * A future consumer must bind progress to its chosen route id and ordered gates;
 * shared endpoints/intersections alone never constitute race completion. */
export function verifyDestinationRace(world, race) {
  if (!race || ![race.start,race.fork,race.rejoin,race.finish].every(isPoint) ||
    !Array.isArray(race.routes) || race.routes.length!==2 ||
    new Set(race.routes.map(r=>r.id)).size!==2) throw Error('Invalid destination race');
  const roads=buildDestinationIndex(world), start=pointKey(race.start), finish=pointKey(race.finish);
  const fork=pointKey(race.fork), rejoin=pointKey(race.rejoin);
  const traces=race.routes.map(route=>{
    if (!route.id || !Array.isArray(route.points) || route.points.length<4 || !route.points.every(isPoint))
      throw Error('Invalid destination route');
    const keys=route.points.map(pointKey), fi=keys.indexOf(fork), ri=keys.indexOf(rejoin);
    if (keys[0]!==start || keys.at(-1)!==finish || fi<0 || ri<=fi+1 || ri>=keys.length-1 ||
        new Set(keys).size!==keys.length) throw Error(`Invalid anchors or repeat on ${route.id}`);
    let distance=0,minWidth=Infinity;
    const streets=new Set(), edges=[];
    for(let i=0;i<route.points.length-1;i++){
      const a=route.points[i],b=route.points[i+1],key=edgeKey(a,b),road=roads.get(key);
      if(!road) throw Error(`No eligible directed edge on ${route.id} at ${i}: ${key}`);
      edges.push(key);distance+=meters(a,b);minWidth=Math.min(minWidth,road.w);streets.add(road.name);
    }
    if (!streets.has(route.landmarkStreet)) throw Error(`Unverified route label: ${route.id}`);
    return {prefix:edges.slice(0,fi),tail:edges.slice(ri),branch:edges.slice(fi,ri),
      summary:{id:route.id,distance,minWidth,edges:edges.length,streets:[...streets]}};
  });
  const [a,b]=traces;
  if (a.prefix.join('|')!==b.prefix.join('|') || a.tail.join('|')!==b.tail.join('|') ||
      a.branch[0]===b.branch[0] || a.branch.at(-1)===b.branch.at(-1))
    throw Error('The route choice does not use the declared fork and rejoin');
  const shared = new Set(a.branch.filter(e=>b.branch.includes(e)));
  return traces.map(({summary,branch})=>({...summary,exclusiveBranchEdges:branch.filter(e=>!shared.has(e)).length}));
}
