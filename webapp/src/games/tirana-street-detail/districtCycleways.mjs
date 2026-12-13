import {CYCLE_CORRIDORS} from './districtCycleData.mjs';

// The city stores central cycle routes in CITY_SOURCE. Farther out a
// dedicated cycleway is a walking surface in WORLD and has no cycle paint.
// Each reviewed way can only come from one of those two owners.
const eligible = r => !r.bridge&&!r.tunnel&&Number(r.layer??0)===0&&
  r.tags?.highway==='cycleway'&&r.tags.surface==='asphalt'&&
  r.tags.covered!=='yes'&&r.tags.bicycle!=='no'&&
  !['no','private'].includes(r.access??r.tags.access)&&
  (!['designated','yes'].includes(r.tags.foot)||r.tags.segregated==='yes');

export function districtCycling(source,roads,records=CYCLE_CORRIDORS){
  const paths=new Map(records.map(([id])=>['way/'+id,[]]));
  for(const s of source)if(s.kind==='path')paths.get(s.way)?.push(s);
  const regional=new Set(records.filter(([id])=>!paths.get('way/'+id).length).map(r=>r[0]));
  for(const r of roads)if(r.cycle&&regional.has(r.way)&&eligible(r)){
    const way='way/'+r.way;
    paths.get(way).push({a:r.a,b:r.b,way,nodes:[r.nodeA,r.nodeB],tags:r.tags,
      kind:'path',side:0,surface:'asphalt',evidence:'osm-cycleway-centreline'});
  }
  const result=source.slice(),owners=new Map(source.map((s,i)=>[s,i]));
  for(const [id,first,last,count,width,oneway] of records){
    const path=paths.get('way/'+id);
    const start=path.findIndex(s=>s.nodes[0]===first);
    if(start<0)continue;
    const run=path.slice(start,start+count);
    if(run.length!==count||run.at(-1).nodes[1]!==last||run.some((s,i)=>
      !eligible(s)||Math.hypot(s.a[0]-s.b[0],s.a[1]-s.b[1])<.2||
      (i>0&&(run[i-1].nodes[1]!==s.nodes[0]||run[i-1].b[0]!==s.a[0]||run[i-1].b[1]!==s.a[1]))))continue;
    for(const s of run){
      const entry={...s,district:true,oneway,width:width||s.width||1.8,
        widthAccuracy:width?'source-tag':'estimated'};
      const ix=owners.get(s);
      if(ix==null)result.push(entry);else result[ix]=entry;
    }
  }
  return result;
}
