import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signRoads} from '../webapp/src/games/tirana-street-detail/streetLabels.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {planJunctionNames,previousPlates} from '../webapp/src/games/tirana-street-detail/junctionNameCore.mjs';
import {JUNCTION_NAMES} from '../webapp/src/games/tirana-street-detail/junctionNameData.mjs';
import {STREET_DETAILS} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

function tee(){
  return [[12,0],[-12,0],[0,11]].map((b,i)=>({
    a:[0,0],b,nodeA:'sheshi',nodeB:'end'+i,w:i===2?5:6,name:i===2?'Rruga Kodra':'Rruga Çelësi'
  }));
}
const make=(roads,clear=()=>true,prior=[])=>planJunctionNames(roads,clear,prior);
test('a source-backed T chooses a clear corner and rotates each plate along its own road',()=>{
  const roads=tee(),snapshot=structuredClone(roads);
  const [entry]=make(roads,x=>x<0);
  assert.equal(entry.x,-3.89);assert.equal(entry.z,4.39);
  assert.deepEqual(entry.names,['Rruga Kodra','Rruga Çelësi']);
  assert.ok(Math.abs(Math.cos(entry.angles[0]))<.00001);
  assert.ok(Math.abs(Math.sin(entry.angles[1]))<.00001);
  const reversed=roads.map(r=>({...r,a:r.b,b:r.a,nodeA:r.nodeB,nodeB:r.nodeA}));
  assert.deepEqual(make(reversed,x=>x<0),[entry]);
  assert.deepEqual(roads,snapshot);
  assert.deepEqual(make(roads,()=>false),[]);
  assert.deepEqual(make(roads,()=>true,[{x:0,z:0,name:'Rruga Kodra'}]),[]);
});
test('no invented intersections on hidden roads, mixed grades, name changes, close endpoints or curves',()=>{
  for(const patch of [{nodeA:'other'},{a:[.001,0]},{bridge:true},{tunnel:true},{layer:1},
    {access:'private'},{motorVehicle:'no'},{walk:true},{cycle:true},{name:''},{highway:'service'},
    {tags:{sidewalk:'no'}},{tags:{junction:'roundabout'}},{b:[9,2]},{b:[0,2]},{name:'Rruga Çelësi'}]){
    const arms=tee();Object.assign(arms[2],patch);assert.deepEqual(make(arms),[],JSON.stringify(patch));
  }
  const centre=tee().map(({nodeA,nodeB,...r})=>r);
  assert.equal(make(centre).length,1);
  centre[2].a=[0,.001];
  assert.deepEqual(make(centre),[]);
  assert.deepEqual(make(tee().slice(1)),[]);
});
test('the shipped name pairs match the shared world, the two directed arms and prior furniture exclusions',t=>{
  assert.equal(STREET_DETAILS.junctionNames,JUNCTION_NAMES);
  const ids=new Map(JUNCTION_NAMES.map(([key])=>[key,[]]));
  const roads=signRoads(WORLD.roads);
  for(const road of roads){
    for(const [a,b,id] of [[road.a,road.b,road.nodeA],[road.b,road.a,road.nodeB]]){
      const key=id==null?'centre:'+a.join(','):'osm:'+id;
      ids.get(key)?.push({a,b,name:road.name});
    }
  }
  const near=spatialIndex(previousPlates(roads),p=>[p.x,p.z,p.x,p.z]);
  const names=new Set();
  for(const [id,x,z,a,b,u,v] of JUNCTION_NAMES){
    assert.ok(pointInUrbanBounds({x,z},3));
    assert.ok(clearStreetPoint({x,z},1.22),id);
    assert.notEqual(a,b);
    for(const [name,yaw] of [[a,u],[b,v]]){
      names.add(name);
      assert.ok(ids.get(id).some(r=>r.name===name&&Math.abs(Math.cos(yaw-Math.atan2(r.a[1]-r.b[1],r.b[0]-r.a[0])))>.99999),name);
    }
    for(const old of near(x,z,30))assert.ok(Math.hypot(old.x-x,old.z-z)>=(a===old.name||b===old.name?28:5));
    for(const [other,xx,zz,c,d] of JUNCTION_NAMES)if(id!==other){
      assert.ok(Math.hypot(x-xx,z-zz)>=([a,b].includes(c)||[a,b].includes(d)?145:46));
    }
  }
  assert.equal(ids.size,JUNCTION_NAMES.length);
  assert.ok(ids.size>180&&names.size>300);
  for(const n of ['Rruga Myslym Shyri','Rruga e Kavajës','Bulevardi Bajram Curri','Rruga Ali Demi','Rruga Muhamet Gjollesha'])
    assert.ok(names.has(n),n);
  t.diagnostic(ids.size+' mapped junctions and '+names.size+' source names');
});
