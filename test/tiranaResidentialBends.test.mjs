import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roadBendCaps, roadRing, generatedPavingRing, roadSurfaceIndex, splitRoadCells,
  isConvex, signedArea, subtractConvex, staticRoadBends
} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const street={way:'163025891',highway:'residential',w:6.2};
const buza=[
  {...street,a:[143.68,-1754.76],b:[146.48,-1759.16]},
  {...street,a:[146.48,-1759.16],b:[149.69,-1762.1]},
  {...street,a:[149.69,-1762.1],b:[184.29,-1778.05]},
];
const gap=([x,z],[u,v])=>Math.hypot(x-u,z-v);

test('mapped local bends meet on both sides without extending the former outer corners',()=>{
  const ids=['1747982022','4587670606','6988165346','6988165345'];
  const rows=buza.map((r,i)=>({...r,nodeA:ids[i],nodeB:ids[i+1]}));
  const reversed=rows.toReversed().map(r=>({...r,a:r.b,b:r.a,nodeA:r.nodeB,nodeB:r.nodeA}));
  const area=ring=>Math.abs(signedArea(ring));
  const overlap=(a,b)=>area(a)-subtractConvex(a,b).reduce((n,p)=>n+area(p),0);
  for(const list of [rows,reversed]){
    const caps=roadBendCaps(list);
    const unverified=list.map(({nodeA,nodeB,...r})=>r);
    const outside=roadBendCaps(unverified);
    for(const ring of [(r,c)=>roadRing(r,r.w,.06,c),(r,c)=>roadRing(r,r.w+.04,.1,c),generatedPavingRing]){
      const next=list.map(r=>ring(r,caps)),before=unverified.map(r=>ring(r,outside));
      for(let i=0;i<next.length;i++){
        assert.ok(isConvex(next[i])&&signedArea(next[i])<0);
        assert.deepEqual(subtractConvex(next[i],before[i]),[]);
        if(!i)continue;
        const a=next[i-1],b=next[i];
        assert.ok(gap(a[1],b[0])<1e-8&&gap(a[2],b[3])<1e-8);
        assert.ok(Math.abs(overlap(a,b))<1e-7);
        assert.ok(overlap(before[i-1],before[i])>.1);
      }
    }
  }
});

test('static city consumers share one bend index while partial networks stay independent',()=>{
  const shared=staticRoadBends(buza);
  assert.equal(staticRoadBends(buza),shared);
  assert.notEqual(roadBendCaps(buza),shared);
  const first=staticRoadBends(buza.slice(0,1));
  assert.equal(first.has(buza[0]),false);
  assert.ok(shared.has(buza[0]));
});

test('straight local runs share ends only at ground level and the same mapped node',()=>{
  for(const highway of ['residential','service','living_street']){
    const a={...street,highway,nodeB:'2',a:[0,0],b:[10,0]};
    const b={...street,highway,nodeA:'2',a:a.b,b:[20,0]};
    const caps=roadBendCaps([a,b]);
    assert.equal(roadRing(a,a.w,.06,caps)[1][0],10);
    assert.equal(roadRing(b,b.w,.06,caps)[0][0],10);
    for(const pair of [[a,{...b,nodeA:'other'}],[{...a,layer:1},{...b,layer:1}],
      [{...a,nodeB:undefined},{...b,nodeA:undefined}]]){
      assert.equal(roadBendCaps(pair).has(pair[0]),false);
    }
  }
});

test('a short local turn keeps its outer corner without folding the neighbouring shared end',()=>{
  const a={...street,a:[0,0],b:[10,0],nodeB:'2'};
  const b={...street,a:a.b,b:[12,0],nodeA:'2',nodeB:'3'};
  const c={...street,a:b.b,b:[22,4],nodeA:'3'};
  const caps=roadBendCaps([a,b,c]);
  assert.equal(caps.get(b)[2],1);
  const p=generatedPavingRing(b,caps),q=generatedPavingRing(c,caps);
  assert.ok(isConvex(p)&&isConvex(q));
  assert.ok(gap(p[2],q[3])<1e-8&&gap(p[1],q[0])>.1);
});

test('outer asphalt and footway corners meet on both bends of Abdurrahim Buza',()=>{
  const rows=structuredClone(buza),caps=roadBendCaps(rows);
  for(const ring of [r=>roadRing(r,r.w,.06,caps),r=>generatedPavingRing(r,caps)]){
    const [a,b,c]=rows.map(ring);
    assert.ok(gap(a[2],b[3])<1e-8);
    assert.ok(gap(b[2],c[3])<1e-8);
    assert.ok(gap(a[2],a[1])>=street.w);
  }
  const rev=rows.toReversed().map(r=>({...r,a:r.b,b:r.a})),rc=roadBendCaps(rev);
  assert.ok(gap(generatedPavingRing(rev[0],rc)[1],generatedPavingRing(rev[1],rc)[0])<1e-8);
  assert.deepEqual(rows,buza);
});

test('the road mask covers the filled asphalt wedge and cells contain the corner of its pavement',()=>{
  const caps=roadBendCaps(buza),[a]=buza;
  const corner=roadRing(a,a.w,.06,caps)[2];
  const p=corner.map((v,i)=>v*.9+a.b[i]*.1);
  const square=[[p,[p[0]+.002,p[1]],[p[0]+.002,p[1]+.002],[p[0],p[1]+.002]]];
  assert.ok(roadSurfaceIndex([a])(square).length>0);
  assert.equal(roadSurfaceIndex(buza)(square).length,0);
  const [x,z]=generatedPavingRing(a,caps)[2];
  const cells=splitRoadCells(buza,1);
  assert.ok(cells.get(Math.floor(x)+':'+Math.floor(z)).roads.includes(a));
});

test('separate ways, layers, widths, elevated roads and acute turns keep original geometry',()=>{
  for(const change of [{way:'other'}, {a:[140,-1759]}, {w:4}, {layer:1}, {bridge:true},
    {tunnel:true}, {walk:true}, {highway:'service'}, {b:buza[0].a}, {b:[146.51,-1759.17]}]){
    const b={...buza[1],...change},caps=roadBendCaps([buza[0],b]);
    assert.equal(caps.has(b),false);
    assert.deepEqual(roadRing(b,b.w,.06,caps),roadRing(b));
  }
});
