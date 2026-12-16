import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {segmentDistance} from '../webapp/src/games/tiranastreets/shared/streetLayout.mjs';
import {STREET_DETAILS} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {JUNCTION_NAMES} from '../webapp/src/games/tirana-street-detail/junctionNameData.mjs';
import {STREET_NAMES} from '../webapp/src/games/tirana-street-detail/streetNameData.mjs';
import {NAME_REVISIONS} from '../webapp/src/games/tirana-street-detail/nameRevisions.mjs';
import {streetLabel,signRoads} from '../webapp/src/games/tirana-street-detail/streetLabels.mjs';
import {planStreetNames,namedPublicWay} from '../webapp/src/games/tirana-street-detail/streetNamePlan.mjs';
import {clearNameSite} from '../webapp/src/games/tirana-street-detail/nameSiteClearance.mjs';
import {spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const roads=signRoads(WORLD.roads);
const posts=[...JUNCTION_NAMES,...STREET_NAMES];
const labels=rows=>new Set(rows.flatMap(r=>r.slice(3,5)).filter(Boolean));

test('source corrections match the complete edge and old spelling without changing the game graph',()=>{
  const tally=new Map();
  for(const road of WORLD.roads){
    const text=streetLabel(road);
    if(text!==road.name)tally.set(JSON.stringify([...road.a,...road.b]),text);
  }
  for(const [x,z,bx,bz,old,next,way,version,nodeA,nodeB] of NAME_REVISIONS){
    const original={a:[x,z],b:[bx,bz],way,nodeA,nodeB,name:old};
    const expected=next.replace(/^RrugaAqif /,'Rruga Aqif ');
    assert.ok(version>0);
    assert.equal(tally.get(JSON.stringify([x,z,bx,bz])),expected);
    assert.equal(streetLabel(original),expected);
    assert.equal(streetLabel({...original,nodeA:'other'}),old);
    assert.equal(streetLabel({...original,b:[bx+.01,bz]}),old);
    assert.equal(streetLabel({...original,name:'Rruga tjetër'}),'Rruga tjetër');
    assert.equal(original.name,old);
  }
  assert.ok(NAME_REVISIONS.length>=248);
  const shown=labels(posts);
  for(const name of ['Rruga Adriatik Isakaj','Rruga Ramazan Zakja','Rruga Myslym Shyri','Rruga Tomor Malasi','Rruga Todi Shkurti','Rruga Petro Nini Luarasi'])assert.ok(shown.has(name),name);
});

test('all named public streets have signs and long stretches have repeat plates',t=>{
  assert.equal(STREET_DETAILS.streetNames,STREET_NAMES);
  const eligible=roads.filter(namedPublicWay),named=labels(posts);
  assert.deepEqual(named,new Set(eligible.map(r=>r.name)));
  const near=new Map();
  for(const [,x,z,a,b] of posts)for(const name of [a,b]){
    if(!name)continue;
    if(!near.has(name))near.set(name,[]);
    near.get(name).push([x,z]);
  }
  let visible=0;
  for(const r of eligible){
    const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
    if(near.get(r.name).some(([u,v])=>Math.hypot(x-u,z-v)<90))visible++;
  }
  t.diagnostic(named.size+' names, '+posts.length+' mounts, '+visible+' of '+eligible.length+' named public segment centres within 90 m of a matching name');
  assert.ok(visible>.999*eligible.length);
});

test('plates run along their source streets, clear the scenery and reserve other sign types',()=>{
  const pairs=new Map(posts.filter(r=>r[4]).map(([id])=>[id,[]]));
  for(const r of roads){
    for(const [p,id] of [[r.a,r.nodeA],[r.b,r.nodeB]])
      pairs.get(id==null?'centre:'+p.join(','):'osm:'+id)?.push(r);
  }
  const fixtures=[...STREET_DETAILS.guideSigns.map(r=>[r[1],r[2],4]),...STREET_DETAILS.urbanSigns.map(r=>[r[1],r[2],2.5])];
  const at=spatialIndex(fixtures,([x,z])=>[x,z,x,z],12);
  const nearby=spatialIndex(posts,([,x,z])=>[x,z,x,z],12);
  const aligned=(road,yaw)=>Math.abs(Math.cos(yaw-Math.atan2(road.a[1]-road.b[1],road.b[0]-road.a[0])))>.99999;
  assert.equal(new Set(posts.map(r=>r[0])).size,posts.length);
  for(const [id,x,z,a,b,u,v] of posts) {
    for(const [other,X,Z] of nearby(x,z,5))if(id!==other)assert.ok(Math.hypot(X-x,Z-z)>=5,id);
    for(const [X,Z,pad] of at(x,z,4))assert.ok(Math.hypot(X-x,Z-z)>=pad,id);
    if(b) {
      assert.ok(clearNameSite(x,z),id);
      for(const [name,yaw] of [[a,u],[b,v]])
        assert.ok(pairs.get(id).some(r=>r.name===name&&aligned(r,yaw)),id+' '+name);
    }else{
      const r=roads[Number(id.split(':')[1])];
      assert.equal(a,r.name);
      assert.ok(namedPublicWay(r)&&aligned(r,u),id);
      assert.ok(segmentDistance(x,z,r.a,r.b)<=r.w/2+2.24,id);
      for(const d of [-1.04,0,1.04])assert.ok(clearNameSite(x+Math.cos(u)*d,z-Math.sin(u)*d,.18),id);
    }
  }
});

test('a narrow road is labelled once, closed or unnamed ways cannot lend it a name',()=>{
  const road={a:[0,0],b:[11,0],name:'Rruga Çelësi',w:4};
  const rows=[road,...[{name:''},{access:'no'},{access:'private'},{tunnel:true},{bridge:true},{layer:1}].map(p=>({...road,name:'Rruga e Fshehur',...p}))];
  const place=()=>planStreetNames(rows,[],[],(_x,z)=>z>2&&z<2.6);
  assert.equal(place().length,1);
  assert.equal(place()[0][3],road.name);
  assert.deepEqual(place(),place());
  assert.deepEqual(planStreetNames(rows,[],[],()=>false),[]);
});

test('all street-name sockets clear the bench seats and existing transit kits',async()=>{
 const {BENCHES}=await import('../webapp/src/games/tirana-neighbourhood/benchSites.mjs');
 const {TRANSIT_SITES}=await import('../webapp/src/games/tirana-street-life/transitSites.ts');
 const hardware=spatialIndex([
  ...BENCHES.map(([id,x,z,,width])=>({id,x,z,r:Math.hypot(width/200,.42)})),
  ...TRANSIT_SITES.map(([id,x,z,,kind])=>({id,x,z,r:({post:.67,shelter:1.96,rack:1.34})[kind]}))
 ],p=>[p.x,p.z,p.x,p.z],16);
 for(const [key,x,z] of posts)for(const p of hardware(x,z,3)){
  assert.ok(Math.hypot(x-p.x,z-p.z)>p.r+.126,key+' vs '+p.id);
 }
 const [,u,v]=posts.find(p=>p[0]==='osm:15461424');
 const [,x,z]=BENCHES.find(p=>p[0]===11084362200);
 // The old Mihal Popi / Mustafa Qosja sign was right on the seat.
 assert.ok(Math.hypot(x+1016.91,z-813.61)<.5);
 assert.ok(Math.hypot(x-u,z-v)>1.1);
});

test('the promenade keeps a sight line on the entrance inscription of Kalaja e Tiranës',()=>{
  const mounts=posts.filter(([,x,z,a])=>a==='Kalaja e Tiranës'&&Math.hypot(x-283.07,z-114.83)<20);
  assert.ok(mounts.length);
  for(const [id,x,z] of mounts)assert.ok(Math.hypot(x-274,z-109)>=4.5,id);
});
