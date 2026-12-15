import {searchText,streetLabel} from '../../tirana-city-source/streetAtlas.mjs';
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
    const other=index.keys.get(streetLabel(r));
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

export function junctionPlace(street,{x,z,streets}){
  const name=street.name+' × '+streets.map(s=>s.name).join(' · ');
  return {x,z,name:name.slice(0,80),id:street.key+'@'+x.toFixed(1)+','+z.toFixed(1),available:true};
}

const normalize=text=>searchText(text).replace(/\bhoxha tahsim\b/g,'hoxha tahsin');
function candidates(index,needle){
  const words=needle.split(' '),exact=[],partial=[];
  for(const street of index.names.values()){
    if(street.text===needle||street.short===needle)exact.push(street);
    else if(words.every(word=>street.text.includes(word)))partial.push(street);
  }
  // A longer name containing the requested street is not a substitute
  // when the exact street doesn't meet the other one.
  return new Set(exact.length?exact:partial);
}

// Keep ordinary place searches (including business names like H&M) intact.
// Queries with an empty second side list all junctions of the first street.
export function junctionSearch(index,roads){
  return (query,anchor)=>{
    const pair=query.split(/[&×@]|\s[xX]\s/);
    if(pair.length!==2)return null;
    const [first,second]=pair.map(normalize);
    if(first.length<2)return null;
    const left=candidates(index,first);
    if(!left.size)return null;
    const right=second?candidates(index,second):null;
    const reverse=right&&right.size<left.size;
    const [starts,ends]=reverse?[right,left]:[left,right];
    // A generic prefix like "rr & blv" could otherwise query the entire
    // geometry grid on every keystroke. Ask for a more specific street.
    if(starts.size>12)return {places:[],hint:'Type more of either street name.'};
    const unique=new Map();
    for(const street of starts){
      for(const point of streetJunctions(index,street,roads)){
        const matches=ends?point.streets.filter(s=>ends.has(s)):point.streets;
        if(!matches.length)continue;
        const primary=reverse?matches[0]:street;
        const place=junctionPlace(primary,{...point,streets:reverse?[street]:matches});
        unique.set(point.x+','+point.z,place);
      }
    }
    const distance=p=>(p.x-anchor.x)**2+(p.z-anchor.z)**2;
    const places=[...unique.values()].sort((a,b)=>distance(a)-distance(b));
    return {places,hint:places.length?'Junctions · Straight-line distances':'No mapped junction. Try another cross street.'};
  };
}
