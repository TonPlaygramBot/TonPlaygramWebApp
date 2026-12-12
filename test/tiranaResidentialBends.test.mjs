import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roadBendCaps, roadRing, generatedPavingRing, roadSurfaceIndex, splitRoadCells
} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const street={way:'163025891',highway:'residential',w:6.2};
const buza=[
  {...street,a:[143.68,-1754.76],b:[146.48,-1759.16]},
  {...street,a:[146.48,-1759.16],b:[149.69,-1762.1]},
  {...street,a:[149.69,-1762.1],b:[184.29,-1778.05]},
];
const gap=([x,z],[u,v])=>Math.hypot(x-u,z-v);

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
