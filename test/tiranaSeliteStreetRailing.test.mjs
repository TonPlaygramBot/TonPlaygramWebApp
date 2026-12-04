import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WORLD as racing} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {CITY_GROUND_RAILINGS} from '../webapp/src/games/tiranastreets/shared/landscape.mjs';
import {TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {wallWorldMask,wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {SELITE_RAIL_CENTRE,SELITE_RAIL_DEPTH,SELITE_RAIL_WAY,selitePanelParts,seliteRailingPanels} from '../webapp/src/games/tirana-environment/seliteStreetRailing.mjs';

test('one authored public way, contiguous and clear on both maps',()=>{
 assert.equal(SELITE_RAIL_WAY,1302765837);
 for(const world of [racing,streets]){
  const p=seliteRailingPanels(world);
  assert.equal(p.length,13);
  assert.equal(p.filter(x=>x.terminal).length,1);
  const a=p[0].a,b=p.at(-1).b;
  assert.equal(p.reduce((sum,row)=>sum+row.length,0).toFixed(2),'27.94');
  for(let i=1;i<p.length;i++)assert.deepEqual(p[i-1].b,p[i].a);
  assert.ok(wallWorldMask(world)(a,b,SELITE_RAIL_DEPTH));
  const room=world.roads.filter(x=>!x.tunnel&&x.w>0).map(r=>({
   gap:wallSegmentDistance(a,b,r.a,r.b)-r.w/2-SELITE_RAIL_DEPTH/2,walk:r.walk||r.cycle
  }));
  assert.ok(Math.min(...room.filter(r=>r.walk).map(r=>r.gap))>.98);
  assert.ok(Math.min(...room.filter(r=>!r.walk).map(r=>r.gap))>2.75);
 }
 assert.ok(CITY_GROUND_RAILINGS.every(r=>Math.hypot(r.x-SELITE_RAIL_CENTRE[0],r.z-SELITE_RAIL_CENTRE[1])>70));
});
test('actual ribbons, added walkway and nearby ribbon are fail-closed',()=>{
 assert.equal(TRACKS.length,20);
 for(const t of TRACKS)assert.equal(seliteRailingPanels(racing,ribbonExclusion(t)).length,13,t.id);
 const [x,z]=SELITE_RAIL_CENTRE;
 const fakeTrack={width:4,points:[{x:x-5,z:z-6},{x:x+5,z:z+6},{x:x+8,z:z+2}]};
 assert.equal(seliteRailingPanels(racing,ribbonExclusion(fakeTrack)).length,0);
 const roads=[...racing.roads,{a:[x-4,z-4],b:[x+4,z+4],w:2.4,walk:true}];
 assert.equal(seliteRailingPanels({...racing,roads}).length,0);
});
test('all decorative pieces obey the placement depth and span',()=>{
 const p=seliteRailingPanels(racing);
 for(const row of p)for(const k of selitePanelParts(row.length,row.terminal)){
  const hx=(k.w*Math.abs(Math.cos(k.r))+k.h*Math.abs(Math.sin(k.r)))/2;
  assert.ok(k.x-hx>-1e-7&&k.x+hx<row.length+1e-7);
  assert.ok(k.d<=SELITE_RAIL_DEPTH);
 }
 const source=f=>readFileSync(new URL('../webapp/src/games/'+f,import.meta.url),'utf8');
 for(const folder of ['tiranastreets','tiranastreets-november'])
  assert.match(source(folder+'/landscapeVisuals.ts'),/new InfrastructureLayer\(loadTextures,blocked,WORLD\)/);
 assert.match(source('tirana-environment/InfrastructureLayer.ts'),/this\.seliteRail\.update\(viewer,battery\)/);
 assert.match(source('tirana-environment/InfrastructureLayer.ts'),/this\.seliteRail\.dispose\(\)/);
});
