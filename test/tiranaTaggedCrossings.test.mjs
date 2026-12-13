import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadDetails } from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets/shared/world.mjs';
import { STREET_DETAILS } from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';

const marked = {highway:'footway',footway:'crossing','crossing:markings':'zebra'};
function street() {
  return [-1,1].flatMap(sign=>[
    {way:'1',nodeA:'junction',nodeB:'road'+sign,a:[0,0],b:[sign*12,0],w:6.2,tags:{surface:'asphalt'}},
    {way:'2',nodeA:'junction',nodeB:'walk'+sign,a:[0,0],b:[0,sign*6],w:2.4,walk:true,tags:{...marked}}
  ]);
}
const stripes=d=>d.decals.filter(p=>p.kind==='way-zebra');
const render=(roads,options,buildings=[])=>stripes(buildRoadDetails({roads,buildings},options));
const footprint=bar=>{
  const c=Math.cos(bar.yaw),s=Math.sin(bar.yaw);
  return [-.5,0,.5].flatMap(i=>[-.5,0,.5].map(j=>({
    x:bar.x+c*i*bar.w+s*j*bar.d,z:bar.z-s*i*bar.w+c*j*bar.d
  })));
};

test('explicit crossings use the common source node and sit clear of lane lines in either way direction',()=>{
  const roads=street(),snapshot=structuredClone(roads);
  const bars=render(roads);
  assert.equal(bars.length,6);
  for(const p of bars.flatMap(footprint)){
    assert.ok(Math.abs(p.x)<=1.21);
    assert.ok(Math.abs(p.z)<2.83&&Math.abs(p.z)>.16);
  }
  const reverse=roads.map(r=>({...r,a:r.b,b:r.a,nodeA:r.nodeB,nodeB:r.nodeA}));
  assert.deepEqual(render(reverse),bars);
  assert.deepEqual(roads,snapshot);
  for(const r of roads.filter(r=>r.walk))r.tags={footway:'crossing',crossing:'zebra'};
  assert.deepEqual(render(roads),bars);
});

test('ambiguous, unmarked and disconnected footways cannot create stripes',()=>{
  for(const patch of [{nodeA:'different'},{a:[.01,0]},{walk:false},{bridge:true},{layer:1},
    {tunnel:true},{access:'private'},{b:[5,-1]},{cycle:true},
    {tags:{footway:'crossing'}},{tags:{...marked,'crossing:markings':'yes'}},
    {tags:{...marked,crossing:'zebra','crossing:markings':'no'}},{tags:{...marked,covered:'yes'}}]){
    const roads=street();Object.assign(roads[1],patch);assert.deepEqual(render(roads),[]);
  }
  for(const patch of [{nodeA:'unrelated'},{tags:{surface:'gravel'}},{bridge:true},{tunnel:true},{layer:2},{w:2}]){
    const roads=street();Object.assign(roads[0],patch);assert.deepEqual(render(roads),[]);
  }
  assert.deepEqual(render([...street(),{...street()[0],way:'3',b:[5,5]}]),[]);
});

test('existing crosswalks, building footprints and exclusion masks suppress a whole run instead of leaving fragments',()=>{
  assert.deepEqual(render(street(),{signals:[{x:0,z:0,width:6.2,yaw:0}]}),[]);
  assert.deepEqual(render(street(),{exclude:(_,z)=>z>2}),[]);
  assert.deepEqual(render(street(),{},[{p:[[-.3,2],[.3,2],[.3,4],[-.3,4]]}]),[]);
});

test('all shared new stripes come from a marked pedestrian way and fit the two connecting road strips',()=>{
  const bars=stripes(STREET_DETAILS),nodes=new Map();
  for(const bar of bars)nodes.set(bar.node,[]);
  for(const road of WORLD.roads){
    for(const key of [road.nodeA,road.nodeB])nodes.get(key)?.push(road);
  }
  assert.ok(nodes.size>=30&&bars.length>180);
  const labels=new Set();
  for(const bar of bars){
    const group=nodes.get(bar.node);
    assert.ok(group.some(r=>r.walk&&'osm-way:'+r.way===bar.evidence&&r.tags?.footway==='crossing'&&
      (r.tags['crossing:markings']??r.tags.crossing)==='zebra'));
    const cars=group.filter(r=>!r.walk&&!r.cycle&&!r.bridge&&!r.tunnel&&!Number(r.layer)&&r.tags?.surface==='asphalt');
    assert.equal(cars.length,2);
    labels.add(cars[0].name);
    for(const {x,z} of footprint(bar)){
      assert.ok(cars.some(({a,b,w})=>{
        const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
        const along=((x-a[0])*dx+(z-a[1])*dz)/length;
        const lateral=Math.abs((x-a[0])*dz-(z-a[1])*dx)/length;
        return along>=-.06&&along<=length+.06&&lateral<w/2-.265;
      }),bar.evidence);
    }
  }
  assert.ok(labels.has('Rruga e Dibrës')&&labels.has('Bulevardi Bajram Curri')&&labels.has('Rruga Muhamet Gjollesha'));
});
