import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';

const original=NEIGHBOURHOOD.buildings.find(b=>b.id==='726180756');
const building=reviewedBuildingHeight(original);
const rows=Array.from({length:5},(_,i)=>({y:1.6+i*3.2}));
const edges=facadeEdges(building.p);
const facade=reviewedFrontage(building,edges[2],rows);

test('authored apartment shutters and joints stay on the exact Bora street face and above retail',()=>{
 const shutters=facade.filter(p=>p.color===0xded9cf);
 assert.equal(shutters.length,3);
 assert.equal(facade.filter(p=>p.color===0xa5a196).length,21);
 assert.equal(facade.filter(p=>p.color===0x776b5d).length,3);
 assert.ok(facade.every(p=>p.u-p.w/2>=0&&p.u+p.w/2<=edges[2].length&&p.y-p.h/2>3.2));
 assert.ok(edges.filter((_,i)=>i!==2).every(edge=>reviewedFrontage(building,edge,rows).length===0));
});
test('review guard keeps changed or unreviewed footprints out of this addition',()=>{
 const revised={...original,p:original.p.map(([x,z])=>[x+10,z]),h:17};
 assert.equal(reviewedBuildingHeight(revised).reviewedWall,undefined);
 assert.equal(reviewedFrontage(revised,facadeEdges(revised.p)[2],rows).length,0);
 assert.equal(reviewedFrontage(building,edges[2],rows.slice(1)).length,0);
 assert.equal(building.h,16);
});
