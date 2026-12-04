
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD as n} from '../tirana-neighbourhood/data.mjs';
import {neAliDemiGabledRoof} from './neAliDemiRoof.mjs';
const area2 = (p,q,r) => (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
assert.deepEqual(n.origin,[41.3275,19.8188]);
const b=n.buildings.find(b=>b.id==='729979417'), c=n.buildings.find(b=>b.id==='1333224058');
const p=neAliDemiGabledRoof(b,b.h);
assert.equal(p.shell.length,36);
assert.equal(p.gables.length,18);
assert.equal(p.footprintChanged,false);
assert.equal(p.gameplayHeightChanged,false);
assert.equal(neAliDemiGabledRoof(c,c.h),null);
assert.equal(neAliDemiGabledRoof({...b,part:true},b.h),null);
assert.equal(neAliDemiGabledRoof({...b,p:[[0,0],[10,10],[0,10],[10,0]]},b.h),null);
assert.equal(neAliDemiGabledRoof({...b, tags:{}},b.h),null);
const polyarea = ([a,b,c,d]) => Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])+(c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]))/2;
let sum=0;
for(let i=0;i<p.shell.length;i+=9){const a=p.shell.slice(i,i+3), b=p.shell.slice(i+3,i+6), c=p.shell.slice(i+6,i+9);const v=area2([a[0],a[2]],[b[0],b[2]],[c[0],c[2]]);assert(v<0);sum-=v/2;}
assert(Math.abs(sum-polyarea(b.p))<1e-10);
console.log(JSON.stringify({accepted:b.id,flatPlanM2:sum,roofTriangles:p.shell.length/9,gableTriangles:p.gables.length/9,estimatedRidgeRise:p.rise,geometryUntouched:true}));
