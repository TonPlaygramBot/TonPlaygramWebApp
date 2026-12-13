import {test} from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {NODE_ZEBRAS} from '../webapp/src/games/tirana-street-detail/nodeZebraData.mjs';
import {dashAtCrossing,nodeZebras,touchesCrossing,trimPaint} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';
import {buildRoadDetails,ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';

const point=['node',10,10,'Street'];
const arm=(x,z=10)=>({a:[10,10],b:[x,z],nodeA:'node',w:6.2,name:'Street',tags:{surface:'asphalt'}});
const testArms=(roads=[arm(0),arm(20)],exclude=()=>false,existing=[])=>
 nodeZebras(WORLD.origin,()=>roads,()=>false,()=>false,exclude,existing,[point]);

test('new bars in the retained central snapshot are tied to exact named source nodes and stay on asphalt',()=>{
 const lookup=new Map(NODE_ZEBRAS.map(([id,...row])=>[id,row]));
 // The previous central extract still leads the list, in its original order.
 assert.equal(createHash('sha256').update(JSON.stringify(NODE_ZEBRAS.slice(0,205))).digest('hex'),
  'b042e2ae9fba0e46144cee4e9bcd9f19d532e0ec75634bb4b14e0bf190940219');
 assert.equal(lookup.size,858);
 assert.equal(lookup.size,NODE_ZEBRAS.length);
 const {decals}=buildRoadDetails(WORLD,{includeCycling:false,includePosts:false});
 const bars=decals.filter(p=>p.kind==='node-zebra'),nodes=new Set(),names=new Set();
 for(const p of bars){
  const [x,z,name]=lookup.get(p.node);
  assert.equal(p.evidence,'osm-node:'+p.node);
  assert.equal(x,p.reserved.x);assert.equal(z,p.reserved.z);
  const roads=WORLD.roads.filter(r=>r.name===name&&!r.walk&&[r.a,r.b].some(q=>q[0]===x&&q[1]===z));
  assert.equal(roads.length,2);
  nodes.add(p.node);names.add(name);
  for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
   const tx=p.x+u*p.w*Math.cos(p.yaw)+v*p.d*Math.sin(p.yaw);
   const tz=p.z-u*p.w*Math.sin(p.yaw)+v*p.d*Math.cos(p.yaw);
   assert.ok(roads.some(r=>{
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
    const along=((tx-r.a[0])*dx+(tz-r.a[1])*dz)/len;
    const across=Math.abs((tz-r.a[1])*dx-(tx-r.a[0])*dz)/len;
    return along>=-.06&&along<=len+.06&&across<=r.w/2-.2;
   }),p.evidence);
  }
 }
 for(const name of ['Rruga e Kavajës','Rruga Vaso Pasha','Rruga Myslym Shyri','Rruga Ismail Qemali'])assert.ok(names.has(name),name);
 assert.ok(nodes.size>15);
 const zones=new Set(bars.map(p=>p.reserved));
 assert.equal(nodes.size,zones.size);
 for(const c of zones)for(const p of decals){
  if(p.reserved===c||Math.abs(p.x-c.x)+Math.abs(p.z-c.z)>15)continue;
  assert.ok(!touchesCrossing(c,p,0),p.kind);
 }
});

test('reject an unrelated name or node, side-road corner, ambiguous surface, sharp turn or cut-off arm',()=>{
 const roads=[arm(0),arm(20)];
 const {bars,zones}=testArms(roads);
 assert.equal(bars.length,6);
 assert.equal(zones.length,1);
 for(const patch of [{name:'Other'},{nodeA:'other'},{bridge:true},{walk:true},{w:5},{access:'private'},
  {tags:{surface:'gravel'}},{layer:1},{b:[0,12]},{b:[9,10]}]){
  assert.deepEqual(testArms([{...roads[0],...patch},roads[1]]).bars,[]);
 }
 const corner={a:[12.5,10],b:[12.5,16],w:3,name:'Driveway'};
 assert.deepEqual(testArms([...roads,corner]).bars,[]);
 assert.deepEqual(testArms(roads,()=>false,[bars[2]]).bars,[]);
 const race=ribbonExclusion({points:[[5,15],[15,15]],width:2});
 assert.deepEqual(testArms(roads,race).bars,[]);
});

test('oblique crossings shorten paint to both edges of the reservation and protect a whole bicycle symbol',()=>{
 const zone={x:0,z:0,dx:Math.cos(.21),dz:Math.sin(.21),length:3.7,half:1.3};
 const p={x:1,z:0,w:.11,d:6,yaw:.09,kind:'edge'};
 const parts=trimPaint(p,[zone]);
 assert.equal(parts.length,2);
 for(const part of parts){
  assert.ok(part.d>0&&part.d<2);
  assert.equal(touchesCrossing(zone,part),false);
 }
 assert.deepEqual(trimPaint({...p,kind:'bicycle'},[zone]),[]);
});

test('legacy city centre dashes reserve both caps and leave the Blloku crossing clear',()=>{
 const {zones}=testArms();
 const near=()=>zones;
 for(const [width,extra] of [[.13,.2],[.12,.1]]){
  assert.ok(dashAtCrossing(near,[6,10],[9,10],width,extra));
  assert.ok(!dashAtCrossing(near,[2,10],[5,10],width,extra));
  const edge=10-zones[0].half-.08-extra/4;
  assert.ok(dashAtCrossing(near,[edge,10],[edge-3,10],width,extra));
  assert.ok(!dashAtCrossing(near,[edge,10],[edge-3,10],width,0));
 }
 const {crossingZones}=buildRoadDetails(WORLD,{includeCycling:false,includePosts:false});
 const blloku=crossingZones.find(c=>Math.hypot(c.x+231,c.z-779.82)<1);
 assert.ok(blloku);
 const end=t=>[blloku.x+t*blloku.dz,blloku.z-t*blloku.dx];
 assert.ok(dashAtCrossing(()=>[blloku],end(-4),end(-1),.13,.2));
 assert.ok(!dashAtCrossing(()=>[blloku],end(4),end(7),.13,.2));
});
