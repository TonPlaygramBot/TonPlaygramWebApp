import assert from 'node:assert/strict';
import test from 'node:test';
import {URBAN_SIGNS} from '../webapp/src/games/tirana-street-detail/urbanSignsData.mjs';
import {JUNCTION_NAMES} from '../webapp/src/games/tirana-street-detail/junctionNameData.mjs';
import {planUrbanSigns} from '../webapp/src/games/tirana-street-detail/urbanSignsCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';

const road=(way,a,b,nodeA,nodeB)=>({way,nodeA,nodeB,a,b,w:6});
const way=(id,nodes,tags)=>({id,type:'way',nodes,tags:{highway:'residential',...tags}});
const clear=()=>true;
function controls(tags,direction={},roads){
 const archive=[{type:'node',id:2,tags},way(100,[1,2,3],direction)];
 const approaches=roads??[road(100,[-11,0],[0,0],1,2),road(100,[0,0],[11,0],2,3)];
 return (existing=new Set(),allowed=clear)=>planUrbanSigns(approaches,archive,existing,allowed);
}

test('signs use the actual incoming arm and right kerb in both directions',()=>{
 for(const [direction,side] of [['forward',1],['backward',-1]]){
  const find=controls({highway:'stop',direction});
  const [p]=find();
  assert.equal(p[3],'stop');
  assert.ok(p[1]*side<0&&p[2]*side>3&&Math.sin(p[4])*side<-.999);
  assert.equal(find(new Set(['node/2'])).length,0);
  assert.equal(find(new Set(),()=>false).length,0);
 }
 assert.equal(controls({highway:'give_way'})().length,0);
 assert.equal(controls({traffic_sign:'maxspeed',maxspeed:'50',direction:'forward'})()[0][3],'speed50');
 assert.equal(controls({maxspeed:'50',direction:'forward'})().length,0);
});

test('only marked unsignalled crossings use approach plates and one-way roads omit the wrong side',()=>{
 const crossing={highway:'crossing',crossing_ref:'zebra'};
 assert.equal(controls(crossing)().length,2);
 for(const oneway of ['yes','-1']){
  const hits=controls(crossing,{oneway})();
  assert.equal(hits.length,1);
  assert.equal(hits[0][1]<0,oneway==='yes');
 }
 for(const extra of [{crossing:'unmarked'},{'crossing:markings':'no'},{crossing:'traffic_signals'}])
  assert.equal(controls({...crossing,...extra})().length,0);
 const approaches=[road(100,[-11,0],[0,0],1,2),road(100,[0,0],[11,0],2,3)];
 for(const patch of [{bridge:true},{tunnel:true},{layer:1},{cycle:true},{nodeB:4},{nodeA:7},{walk:true}])
  assert.equal(controls(crossing,{},[approaches[0],{...approaches[1],...patch}])().length,0);
});

test('one-way entry is on the outgoing approach of a genuine shared junction only',()=>{
 const junction=[road(1,[0,-10],[0,0],10,20),road(2,[0,0],[0,10],20,30),road(3,[0,0],[10,0],20,40)];
 const run=(tags,ids=[20,40])=>planUrbanSigns(junction,[way(1,[10,20]),way(2,[20,30]),way(3,ids,tags)],new Set(),clear);
 const [entry]=run({oneway:'yes'});
 assert.equal(entry[3],'oneway');
 assert.ok(entry[1]>3&&entry[2]>3&&Math.sin(entry[4])<-.999);
 assert.deepEqual(run({oneway:'-1'},[40,20])[0].slice(1),entry.slice(1));
 for(const patch of [{oneway:'no'},{oneway:'-1'},{access:'private'},{junction:'roundabout'},{highway:'service'}])
  assert.equal(run({oneway:'yes',...patch}).length,0);
 assert.equal(run({oneway:'yes'},[20,100,40]).length,0);
});

test('every generated sign matches a real game approach, faces traffic and clears the shared city',()=>{
 const arms=new Map();
 for(const r of WORLD.roads)if(r.nodeA!=null&&!r.walk&&!r.cycle){
  arms.set(r.nodeA+':'+r.way+':1',[r.a,r.b,r]);
  arms.set(r.nodeB+':'+r.way+':0',[r.b,r.a,r]);
 }
 const count={},ids=new Set();
 const controls=new Set(CITY_COMPLETION.fixtures.map(s=>s.id));
 const points=JUNCTION_NAMES.map(([,x,z])=>[x,z]);
 for(const [id,x,z,kind,yaw] of URBAN_SIGNS){
  assert.ok(!ids.has(id),id);ids.add(id);
  count[kind]=(count[kind]??0)+1;
  const [,node,way,side]=id.split(':');
  const arm=arms.get(node+':'+way+':'+side);
  assert.ok(arm,id);
  const [a,b,r]=arm,d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/d,dz=(b[1]-a[1])/d,travel=kind==='oneway'?1:-1;
  const right=((z-a[1])*dx-(x-a[0])*dz)*travel;
  assert.ok(right>=r.w/2+.77&&right<=r.w/2+1.51,id);
  assert.ok(travel*(Math.sin(yaw)*dx+Math.cos(yaw)*dz)<-.999999,id);
  if(kind==='oneway')assert.ok(r.oneway,id);
  else assert.ok(!controls.has('node/'+node),id);
  assert.ok(clearStreetPoint({x,z},.72)&&pointInUrbanBounds({x,z},3),id);
  assert.ok(points.every(([px,pz])=>(px-x)**2+(pz-z)**2>=3.2**2),id);
  points.push([x,z]);
 }
 assert.deepEqual(count,{crossing:593,oneway:557,stop:4,speed50:1});
});
