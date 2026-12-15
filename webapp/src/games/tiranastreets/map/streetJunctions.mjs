import {featureBounds,mapCellWindow} from '../../tirana-city-source/viewportGeometry.mjs';

// Only inspect named, public segments retained by streetIndex. The older
// central map has no node IDs. As in the walking graph, only its coincident
// endpoints can join, never an apparent crossing in the middle of a line.
const cached=new WeakMap();
export function streetJunctions(index,street,roads){
  if(cached.has(street))return cached.get(street);
  const endpoints=new Map();
  function add([x,z],node,road,other){
    let column=endpoints.get(x);
    if(!column){
      if(other)return;
      endpoints.set(x,column=[]);
    }
    const layer=road.layer??0,bridge=!!road.bridge;
    const point=column.find(p=>p.z===z&&p.node===(node??null)&&p.layer===layer&&p.bridge===bridge);
    if(!point){
      if(!other)column.push({x,z,node:node??null,layer,bridge,streets:[]});
    }else if(other&&!point.streets.includes(other))point.streets.push(other);
  }
  for(const r of street.segments){
    add(r.a,r.nodeA,r);
    add(r.b,r.nodeB,r);
  }
  // Reuse the atlas grid, including off-screen parts of the selected
  // street. Its raw rows can contain private and unnamed segments.
  const box=featureBounds(street.segments.flatMap(r=>[r.a,r.b]));
  const cells=mapCellWindow({x:box.minX,z:box.minZ,w:box.maxX-box.minX,h:box.maxZ-box.minZ});
  for(const r of roads(cells)){
    if(!endpoints.has(r.a[0])&&!endpoints.has(r.b[0]))continue;
    const other=index.keys.get(r.name);
    if(!other||other===street||!other.segments.includes(r))continue;
    add(r.a,r.nodeA,r,other);
    add(r.b,r.nodeB,r,other);
  }
  const points=[];
  for(const column of endpoints.values())for(const {x,z,streets} of column){
    if(streets.length)points.push({x,z,streets});
  }
  cached.set(street,points);
  return points;
}
