import test from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from './spatialCore.mjs';
import {traceShot} from './shotCore.mjs';
import {buildTrunkCover,mappedTrunkCover} from './mappedTrunkCover.mjs';
import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';
import {withKavajeCanopy} from '../../tirana-street-life/kavajeCanopy.mjs';
import {keepSquareTree} from '../../tirana-environment/publicRealmCore.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';

const d={x:1,y:0,z:0},a={x:16,y:1.3,z:0};
const trunk={id:'trunk',x:20,z:0,crown:6,height:9};
const actor={id:'actor',health:10,x:24,z:0,y:.08};
const wall=(x)=>({id:'wall',p:[[x,-2],[x+.3,-2],[x+.3,2],[x,2]],h:4,baseY:0});
const fake=(solid=[])=>{const w=new StreetWorld(solid);w.trunkCover=buildTrunkCover([trunk],()=>0);return w;};

test('a rendered trunk proxy blocks an actor behind it in the same game query',()=>{
 const result=traceShot(fake(),a,d,30,[],[actor]);
 assert.equal(result.hit.kind,'tree');assert.equal(result.target,null);
 assert.equal(result.hit.objectId,'tree:trunk');assert.ok(result.hit.distance<4);
});
test('leave air and foliage above the trunk clear; preserve genuinely closer hits',()=>{
 assert.equal(traceShot(fake(),{...a,y:7},d,30,[],[]).hit.kind,'air');
 assert.equal(traceShot(fake(),a,d,30,[],[{...actor,x:17.5}]).target.id,'actor');
 assert.equal(traceShot(fake([wall(18)]),a,d,30,[],[actor]).hit.kind,'wall');
 assert.equal(traceShot(fake([wall(21)]),a,d,30,[],[actor]).hit.kind,'tree');
 assert.equal(traceShot(fake(),a,d,2,[],[]).hit.kind,'air');
});
test('crosses negative grid boundaries, supports vertical scenes, does not change movement casts',()=>{
 const index=buildTrunkCover([{...trunk,x:-20}],()=>0);
 assert.equal(index({x:-15,y:1,z:0},{x:-1,y:0,z:0},10).objectId,'tree:trunk');
 assert.equal(index({x:-20,y:9,z:0},{x:0,y:-1,z:0},10).normal.y,1);
 assert.equal(index({x:-21,y:9,z:0},{x:0,y:-1,z:0},10),null);
 assert.equal(fake().cast(a,d,30).kind,'air');
});
test('shares the mapped city tree positions used by the renderer',()=>{
 const t=CANOPY_TREES.map(withKavajeCanopy).filter(keepSquareTree).find(t=>t.crown>4&&t.height>=6);
 const result=mappedTrunkCover({x:t.x-1,y:groundHeight(t.x,t.z)+1.2,z:t.z},d,1.3);
 assert.equal(result.objectId,'tree:'+t.id);
});
