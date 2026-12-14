// Offline scope of the Ali Demi, Qyteti Studenti and Elbasanit review.
// The two rectangles take precedence wherever a corridor touches a district.
// Use projected metres. These windows are independent of administrative borders.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pavementFinish,grassMedian} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {streetSurfaceStyle,reviewedSurface} from '../../src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {compareSegment} from './checkStreetSegments.mjs';
import {compareArea} from './areaIdentity.mjs';

const [streets,buildings,review,destination]=process.argv.slice(2);
if(!destination)throw Error('Expected streets.gz buildings.json building-review.json output.csv');
const [header,...lines]=gunzipSync(readFileSync(streets)).toString().trim().split('\n');
const [west,north,east,south]=WORLD.bounds;
const inBounds=([x,z])=>west<=x&&x<=east&&north<=z&&z<=south;
const corridor=WORLD.roads.filter(r=>r.name==='Rruga e Elbasanit');
function windowAt(x,z){
 if(x>=800&&x<=2650&&z>=-510&&z<=300)return 'Ali Demi';
 if(x>=900&&x<=1700&&z>=520&&z<=970)return 'Qyteti Studenti';
 for(const {a,b} of corridor){
  if(x<Math.min(a[0],b[0])-160||x>Math.max(a[0],b[0])+160||
     z<Math.min(a[1],b[1])-160||z>Math.max(a[1],b[1])+160)continue;
  const u=b[0]-a[0],v=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));
  if(Math.hypot(a[0]+t*u-x,a[1]+t*v-z)<=160)return 'Rruga e Elbasanit';
 }
}
const counts={};
const rows=[['district','type','game_id','osm_id','version','x','z','name','comparison','applied_change']];
function append(x,z,type,id,osm,version,name,result,change){
 const district=windowAt(x,z);
 if(!district)return;
 rows.push([district,type,id,osm,version,x.toFixed(2),z.toFixed(2),name,result,change]);
 const tally=counts[district]??={};
 tally[type+' '+result]=(tally[type+' '+result]??0)+1;
 if(change)tally[change]=(tally[change]??0)+1;
}

const keyOf=(a,b)=>a[0]<b[0]||a[0]===b[0]&&a[1]<b[1]
 ? [a[0],a[1],b[0],b[1]].join(',') : [b[0],b[1],a[0],a[1]].join(',');
const index=new Map(),mapped=new Set();
for(const line of lines){
 const [way,version,tags,points]=JSON.parse(line);
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(!a||!b||a[0]===b[0]&&a[1]===b[1])continue;
  const key=keyOf(a,b);
  if(!index.has(key))index.set(key,[]);
  index.get(key).push({way,version,tags,a,b});
 }
}
for(const [i,road] of WORLD.roads.entries()){
 const {a,b,id,name}=road,key=keyOf(a,b),options=index.get(key);
 mapped.add(key);
 const r=reviewedSurface(road),source=options?.length===1?options[0]:undefined;
 const pavers=name==='Rruga Ali Demi'&&pavementFinish(r,streetSurfaceStyle(r,true),true)===28;
 const change=pavers?'paver finish':grassMedian(r,false)?'median finish':'';
 append((a[0]+b[0])/2,(a[1]+b[1])/2,'street segment',id??('WORLD.roads['+i+']'),
  source?.way??road.way,source?.version,name,compareSegment(road,options),change);
}
for(const [key,list] of index)if(!mapped.has(key))for(const {a,b,way,version,tags} of list){
 if(!inBounds(a)||!inBounds(b))continue;
 append((a[0]+b[0])/2,(a[1]+b[1])/2,'street segment',null,way,version,tags.name,'source candidate');
}

const components=new Map(),seen=new Set();
for(const [id,[tags,polygons,version]] of Object.entries(JSON.parse(readFileSync(buildings,'utf8')))){
 for(const [i,polygon] of polygons.entries()){
  if(!polygon[0].every(inBounds))continue;
  components.set(polygons.length>1?id+'/'+i:id,{tags,polygon,version});
 }
}
const queue=new Map(JSON.parse(readFileSync(review,'utf8')).queue.map(row=>[row.component,row.result]));
const openings=new Set(['344111059','467502157','467502180','548017164','548717179','548718011','1217286573']);
const center=p=>[0,1].map(i=>p.reduce((a,v)=>a+v[i]/p.length,0));
for(const b of WORLD.buildings){
 const id=String(b.id),source=components.get(id),[x,z]=center(b.p);
 seen.add(id);
 if(!windowAt(x,z))continue;
 const status=source?compareArea(source.polygon,b):'outside area comparison';
 append(x,z,'building',id,source?id:'',source?.version,b.name,status,
  openings.has(id)?'entrance':id==='174188545'?'wall finish':'');
}
for(const [id,{tags,polygon,version}] of components)if(!seen.has(id)){
 const [x,z]=center(polygon[0]);
 append(x,z,'building',null,id,version,tags.name,queue.get(id)??'source candidate');
}
const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';
writeFileSync(destination,rows.map(row=>row.map(quote).join(',')).join('\n')+'\n');
console.log(JSON.stringify({source:JSON.parse(header),counts},null,2));
