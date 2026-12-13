import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {karlTopiaIsland,ZOGU_I_ZI} from '../webapp/src/games/tirana-landmarks/junctionLandmarks.mjs';
import {MAPPED_PARKS} from '../webapp/src/games/tirana-environment/mappedAmenitiesCore.mjs';
import {insideRing} from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import {segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {DURRES_GARDENS,JASHARI} from '../webapp/src/games/tirana-environment/durresGardens.mjs';

const roads=WORLD.roads.filter(r=>!r.tunnel&&!r.bridge);
const lawns=new Map(CITY_COMPLETION.greenAreas.map(w=>[w.id,w.p]));
for(const p of MAPPED_PARKS)if(p.ring)lawns.set(p.id,p.ring);

function clear(x,z,r=0) {
  for(const road of roads) {
    if(Math.min(road.a[0],road.b[0])>x+40||Math.max(road.a[0],road.b[0])<x-40)continue;
    if(Math.min(road.a[1],road.b[1])>z+40||Math.max(road.a[1],road.b[1])<z-40)continue;
    const d=segmentDistance(x,z,road.a,road.b)-road.w/2-r;
    assert.ok(d>(road.walk?.22:2),[x,z,r,road.name,d].join(','));
  }
}

test('Karl Topia follows the complete island and rejects open or obstructed arcs',()=>{
  const k=karlTopiaIsland(WORLD);
  assert.ok(k&&Math.hypot(k.x-ZOGU_I_ZI.x,k.z-ZOGU_I_ZI.z)<.1);
  const arcs=roads.filter(r=>ZOGU_I_ZI.roadWays.includes(r.way));
  assert.equal(arcs.length,29);
  assert.equal(karlTopiaIsland({roads:arcs.slice(1)}),null);
  assert.equal(karlTopiaIsland({roads:arcs.concat(arcs[0])}),null);
  const extra={a:[k.x-40,k.z],b:[k.x+40,k.z],w:3};
  assert.equal(karlTopiaIsland({roads:[...arcs,extra]}),null);
  assert.deepEqual(karlTopiaIsland({roads:[...arcs,{...extra,tunnel:true}]}),k);
  clear(k.x,k.z,k.radius);
  const lawn=lawns.get('way/457941832');
  for(let i=0;i<128;i++){
    const a=i*Math.PI/64;
    assert.ok(insideRing([k.x+k.radius*Math.cos(a),k.z+k.radius*Math.sin(a)],lawn));
  }
});

test('the Durrësit basin fits its square and leaves the bench, paths and lamps clear',()=>{
  const lawn=lawns.get(JASHARI.park);
  const bench=MAPPED_PARKS.find(p=>p.id===JASHARI.park).furnishingAnchor;
  assert.ok(insideRing([bench.x,bench.z],lawn));
  assert.ok(Math.hypot(bench.x-JASHARI.x,bench.z-JASHARI.z)>6.3);
  clear(bench.x,bench.z,1.17);
  assert.equal(JASHARI.pond.length,14);
  for(let i=0;i<14;i++){
    const [x,z]=JASHARI.pond[i],[bx,bz]=JASHARI.pond[(i+1)%14];
    assert.ok(insideRing([x,z],lawn));
    clear(x,z);
    clear((x+bx)/2,(z+bz)/2);
  }
  assert.ok(insideRing(JASHARI.memorial,JASHARI.pond));
  assert.ok(!CITY_COMPLETION.fixtures.some(f=>Math.hypot(f.x-JASHARI.x,f.z-JASHARI.z)<5.4));
});

test('the low planting batches stay inside their source polygons and past the lane edges',()=>{
  const placed=[];
  for(const {plots} of DURRES_GARDENS) for(const [id,rows] of plots) {
    const lawn=id===832248060
      ? WORLD.parks.find(p=>p.some(([x,z])=>Math.hypot(x+336.57,z+219.59)<.2))
      : lawns.get('way/'+id);
    assert.ok(lawn,id+' mapped bed');
    for(const [x,z,r] of rows){
      for(let i=0;i<18;i++){
        const a=i*Math.PI/9;
        assert.ok(insideRing([x+r*Math.cos(a),z+r*Math.sin(a)],lawn),id+' at '+[x,z,r]);
      }
      clear(x,z,r);
      assert.ok(!placed.some(([u,v,d])=>Math.hypot(u-x,v-z)<r+d));
      assert.ok(!CITY_COMPLETION.fixtures.some(f=>Math.hypot(f.x-x,f.z-z)<r+.22));
      placed.push([x,z,r]);
    }
  }
  assert.equal(placed.length,40);
});
