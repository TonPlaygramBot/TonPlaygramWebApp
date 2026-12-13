import assert from 'node:assert/strict';
import {test} from 'node:test';
import {HYDROGRAPHY} from '../webapp/src/games/tirana-environment/hydrography.mjs';
import {LANA_PLANTS,LANA_VERGE} from '../webapp/src/games/tirana-environment/lanaBankData.mjs';
import {BANK_WIDTH,CHANNEL_LINER_RUN,offsetRiver} from '../webapp/src/games/tirana-environment/riverShapeCore.mjs';
import {lanaOutfalls} from '../webapp/src/games/tirana-environment/lanaOutfalls.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {bounds,spatialIndex,distance} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const reaches=HYDROGRAPHY.paths.filter(p=>p.lana);
const bridges=spatialIndex(WORLD.roads.filter(r=>r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]),32);

test('plant roots match the actual mitered river slope, leaving bridges and outfalls free',()=>{
 const strips=[];
 for(const p of reaches)for(const sign of [-1,1]){
  const toe=offsetRiver(p.line,sign*(p.width/2+CHANNEL_LINER_RUN));
  const lip=offsetRiver(p.line,sign*(p.width/2+BANK_WIDTH));
  for(let i=1;i<toe.length;i++)strips.push([toe[i-1],toe[i],lip[i-1],lip[i]]);
 }
 const near=spatialIndex(strips,s=>bounds(s),24);
 const outlets=lanaOutfalls(HYDROGRAPHY.paths,WORLD.roads);
 assert.ok(LANA_PLANTS.length>4000);
 for(const [x,z,y] of LANA_PLANTS){
  const f=(y+1.6)/1.625;
  assert.ok(f>.22&&f<.74);
  const at=(a,b)=>[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])];
  assert.ok(near(x,z,.01).some(([a,b,c,d])=>distance([x,z],at(a,c),at(b,d))<.005),[x,z].join());
  assert.ok(outlets.every(o=>Math.hypot(o.x-x,o.z-z)>2.598));
  assert.ok(bridges(x,z,17).every(r=>distance([x,z],r.a,r.b)>r.w/2+2.998));
 }
});

test('promenade benches, lamps and trees stand on dry land, outside roads and structures',()=>{
 const legs=reaches.flatMap(p=>p.line.slice(1).map((b,i)=>({a:p.line[i],b,w:p.width})));
 const near=spatialIndex(legs,e=>bounds([e.a,e.b]),32);
 const gap={tree:8.59,lamp:28.99,bench:34.99};
 assert.ok(LANA_VERGE.length>1000);
 for(const [i,[kind,x,z,yaw]] of LANA_VERGE.entries()){
  assert.ok(kind in gap&&Number.isFinite(yaw));
  const margin=Math.min(...near(x,z,24).map(e=>distance([x,z],e.a,e.b)-e.w/2-BANK_WIDTH));
  assert.ok(margin>=.948&&margin<=7.002);
  assert.ok(clearStreetPoint({x,z},{bench:1.298,tree:.848,lamp:.448}[kind]));
  for(let j=0;j<i;j++){
   const [other,a,b]=LANA_VERGE[j];
   assert.ok(Math.hypot(x-a,z-b)>(kind===other?gap[kind]:2.99));
  }
 }
});
