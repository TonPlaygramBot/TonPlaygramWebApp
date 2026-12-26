import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {roadRing} from './roadSurfaceCore.mjs';
import {reviewedBridgePavingFor} from './reviewedBridgePaving.mjs';

const path=WORLD.roads.find(r=>r.id==='1244237890:0'),road=WORLD.roads.find(r=>r.id==='725394223:0');
const area=polygon=>polygon.reduce((sum,[x,z],i)=>{const q=polygon[(i+1)%polygon.length];return sum+x*q[1]-z*q[0];},0)/2;
test('reviewed same-deck bridge sidewalk no longer encroaches on its actual asphalt polygon',()=>{
  const old=clipping.intersection([roadRing(path)],[roadRing(road)]);
  assert.ok(Math.abs(area(old[0][0]))>29.5);
  const fix=reviewedBridgePavingFor(WORLD.roads,true)(path);
  assert.ok(fix.width>1.4&&fix.width<1.5,'retain useful walk width');
  const [[ax,az],[bx,bz]]=[path.a,path.b];
  const painted=roadRing({...path,w:fix.width,a:[ax+fix.ox,az+fix.oz],b:[bx+fix.ox,bz+fix.oz]});
  assert.deepEqual(clipping.intersection([painted],[roadRing(road)]),[]);
  const nx=(bz-az)/Math.hypot(bx-ax,bz-az),nz=-(bx-ax)/Math.hypot(bx-ax,bz-az);
  assert.ok(Math.abs(nx*fix.ox+nz*fix.oz+fix.width/2-path.w/2)<1e-10,'preserve pedestrian-side outer edge');
  assert.equal(path.w,2.4,'gameplay data is unchanged');
});
test('other renderers, paths and distinct grades do not inherit this correction',()=>{
  assert.equal(reviewedBridgePavingFor(WORLD.roads,false)(path),undefined);
  assert.equal(WORLD.roads.filter(r=>reviewedBridgePavingFor([path,road],true)(r)).length,1);
  assert.equal(reviewedBridgePavingFor([path,{...road,layer:2}],true)(path),undefined);
  assert.equal(reviewedBridgePavingFor([{...path,tags:{...path.tags,footway:'crossing'}},road],true)(path),undefined);
});
