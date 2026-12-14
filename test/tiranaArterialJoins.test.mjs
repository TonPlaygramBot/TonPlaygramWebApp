import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  generatedPavingRing,roadBendCaps,roadRing,isConvex,signedArea,subtractConvex,
  splitRoadCells,roadSurfaceIndex
} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';
import {
  cycleContext,cyclePaths,buildCyclePath
} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';

const finish=job=>{let next;do next=job.next();while(!next.done);return next.value;};
const asphalt=(r,c)=>roadRing(r,r.w,.06,c);
const mask=(r,c)=>roadRing(r,r.w+.04,.1,c);
const area=ring=>Math.abs(signedArea(ring));
const overlap=(a,b)=>area(a)-subtractConvex(a,b).reduce((sum,p)=>sum+area(p),0);
const gap=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);

function checkRun(rows){
  const snapshot=structuredClone(rows),caps=roadBendCaps(rows);
  for(const ring of [asphalt,mask,generatedPavingRing]){
    const strips=rows.map(r=>ring(r,caps));
    for(let i=1;i<strips.length;i++){
      const p=strips[i-1],q=strips[i];
      assert.ok(gap(p[1],q[0])<1e-8&&gap(p[2],q[3])<1e-8);
      assert.ok(Math.abs(overlap(p,q))<1e-7);
      assert.ok(isConvex(p)&&isConvex(q)&&signedArea(p)<0&&signedArea(q)<0);
    }
    assert.ok(overlap(ring(rows[0]),ring(rows[1]))>.1);
  }
  assert.deepEqual(rows,snapshot);
}

const tagged={way:'123',w:6.2,highway:'primary'};
const a={...tagged,a:[0,0],b:[20,0],nodeA:'1',nodeB:'2'};
const b={...tagged,a:[20,0],b:[40,9],nodeA:'2',nodeB:'3'};
test('both sides meet on left, right and straight shared nodes, including the wider masks',()=>{
  const rows=[a,b,{...tagged,a:b.b,b:[60,9],nodeA:'3',nodeB:'4'},
    {...tagged,a:[60,9],b:[80,9],nodeA:'4',nodeB:'5'}];
  checkRun(rows);
  checkRun(rows.toReversed().map(r=>({...r,a:r.b,b:r.a,nodeA:r.nodeB,nodeB:r.nodeA})));
  const c=roadBendCaps(rows);
  const [x,z]=generatedPavingRing(a,c)[2];
  assert.ok(splitRoadCells(rows,1,c).get(Math.floor(x)+':'+Math.floor(z)).roads.includes(a));
  const [u,v]=asphalt(a,c)[2].map((val,i)=>val*.93+a.b[i]*.07);
  const marker=[[[u,v],[u+.002,v],[u+.002,v+.002],[u,v+.002]]];
  assert.notEqual(roadSurfaceIndex([a])(marker).length,0);
  assert.equal(roadSurfaceIndex(rows)(marker).length,0);
});

test('central legacy joins need a unique unoccupied shared endpoint and a matching street name',()=>{
  const r={name:'Rruga Luigj Gurakuqi',w:12.4};
  const rows=[{...r,a:[549.21,-227.88],b:[545.71,-208.36]},
    {...r,a:[545.71,-208.36],b:[540.89,-201.75]},
    {...r,a:[540.89,-201.75],b:[533.04,-196.59]}];
  checkRun(rows);
  const [p,q]=rows;
  for(const roads of [[p,{...q,name:'Other'}],[p,q,{...r,a:p.b,b:[600,-200]}],[{...p,name:''},{...q,name:''}]]){
    assert.deepEqual(asphalt(roads[0],roadBendCaps(roads)),asphalt(roads[0]));
  }
  const shop={name:'Rruga e Barrikadave',w:6.2};
  const pair=[{...shop,a:[154.35,-372.76],b:[155.97,-368.37]},
    {...shop,a:[155.97,-368.37],b:[156.72,-347.02]}];
  assert.ok(roadBendCaps(pair,new Set()).has(pair[0]));
  assert.ok(!roadBendCaps(pair).has(pair[0]));
});

test('source discontinuities, steep angles, short edges and changes of grade are left alone',()=>{
  for(const edit of [{way:'other'},{nodeA:'different'},{a:[20.01,0]},{w:3},{highway:'trunk'},
    {tunnel:true},{bridge:true},{walk:true},{layer:1},{tags:{layer:'-1'}},{b:[20,20]},{b:[21,.4]}]){
    const caps=roadBendCaps([a,{...b,...edit}]);
    assert.deepEqual(asphalt(a,caps),asphalt(a));
    assert.deepEqual(generatedPavingRing(a,caps),generatedPavingRing(a));
  }
});

const cycle=z=>cyclePaths([{district:true,kind:'path',surface:'asphalt',way:'way/test',width:1.2,
  a:[0,z],b:[18,z],nodes:['1','2']}])[0];
test('cycle paint follows the same extended asphalt corner and only the raised sidewalk side',()=>{
  const p=cycle(4);
  const c=finish(cycleContext({roads:[a,b],buildings:[]},[p],[]));
  const roads=c.roads(20,0,4);
  assert.equal(roads.length,2);
  assert.deepEqual(roads[0].asphalt,mask(a,roadBendCaps([a,b])));
  assert.ok(gap(roads[0].asphalt[1],roads[1].asphalt[0])<1e-8);
  for(const reversed of [false,true]){
    const r={...a,tags:{sidewalk:reversed?'left':'right',surface:'asphalt'}};
    if(reversed)[r.a,r.b]=[r.b,r.a];
    for(const z of [-4,4]){
      const path=cycle(z);
      const context=finish(cycleContext({roads:[r],buildings:[]},[path],[]));
      const {positions,kerbs}=finish(buildCyclePath(path,context));
      assert.ok(positions.length>0);
      assert.ok(positions.every((v,i)=>i%3!==1||Math.abs(v-(z>0 ? .235 : .098))<1e-8));
      assert.ok(kerbs.every(k=>k.y===(z>0 ? .23 : .075)));
    }
  }
});
