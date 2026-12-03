import test from 'node:test';
import assert from 'node:assert/strict';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {cafeTerraceSites,reviewedCafeAwning,sourceTerrace} from '../webapp/src/games/tirana-street-life/outdoorCafeCore.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
const site=STREET_LIFE.storefronts.find(row=>row.id==='node/5723184088');
test('Abdyl Frashëri reference belongs to the exact mapped branch only',()=>{
 assert.ok(site?.terrace);
 assert.equal(reviewedCafeAwning(site)?.color,0x582537);
 for(const change of [{id:'node/4190307790'},{buildingId:'different'}, {street:'unrelated'}, {shallowMount:true},{visualStyle:'custom'}]){
  assert.equal(reviewedCafeAwning({...site,...change}),null);
 }
 assert.equal(sourceTerrace(site),false);
 assert.deepEqual(cafeTerraceSites([site],{clear:()=>true}),[]);
});
test('reviewed cover is attached to the frontage, with no floor-level parts in the pedestrian strip',()=>{
 const m=buildStreetModel({...site,terrace:false},'storefront');
 const cover=m.parts.filter(p=>p.color===0x582537);
 assert.equal(cover.length,2);
 assert.ok(cover.every(p=>p.p[1]-p.s[1]/2>2.5&&p.p[2]+p.s[2]/2<1.1));
 assert.ok(cover.every(p=>p.s[0]<site.width));
 assert.ok(m.parts.every(p=>p.p[1]>=2.5||p.p[2]<1.05));
 assert.equal(buildStreetModel({...site,id:'other-branch',terrace:false},'storefront').parts.some(p=>p.color===0x582537),false);
});
