import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arbourPlan,appendGateArbour} from '../webapp/src/games/tirana-environment/gateArbour.ts';
import {RESIDENTIAL_YARD_ROWS as rows} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';

test('only eligible front gates receive a canopy, with an open walk and the original trim footprint',()=>{
  const totals={vine:0,bougainvillea:0,jasmine:0},zones=[0,0,0],cells=new Set(),cost=new Map();
  let arches=0;
  for(const row of rows){
    const plan=arbourPlan(row);
    const positions=[],colors=[];
    const x0=Math.floor((row[0]+row[2])/144)*72,z0=Math.floor((row[1]+row[3])/144)*72;
    appendGateArbour(row,x0,z0,positions,colors);
    if(!plan){
      assert.equal(positions.length+colors.length,0);
      continue;
    }
    assert.ok(row[6]>0);
    const {x,z,ux,uz,half,arch,left,right,plant}=plan;
    totals[plant]++;
    arches+=Number(arch);
    cells.add(Math.floor(x/1000)+':'+Math.floor(z/1000));
    const d=Math.hypot(x,z);
    zones[d<1000?0:d<3000?1:2]++;
    const n=positions.length/9,key=x0+':'+z0;
    assert.ok(n>0&&n<=1000&&Number.isInteger(n));
    cost.set(key,n+(cost.get(key)??0));
    assert.equal(positions.length,colors.length);
    let valid=true;
    for(let i=0;i<positions.length;i+=3){
      const a=positions[i]+x0-x, b=positions[i+2]+z0-z;
      const s=Math.abs(a*ux+b*uz), v=-a*uz+b*ux;
      const h=positions[i+1]-Math.max(left,right);
      valid &&= s<half+.36 && v>=-.15 && v<=.57 && h>.8 && h<3.5 &&
        (s>1.47||h>2.3) && colors[i]>=0 && colors[i+1]>=0 && colors[i+2]>=0;
    }
    assert.ok(valid,'gate '+row[7]);
  }
  // The two additional frontages in acca560 included one jasmine arch
  // in the 1–3 km band. The new compact gates have no overhead canopies.
  assert.deepEqual(totals,{vine:767,bougainvillea:718,jasmine:759});
  assert.equal(arches,1116);
  assert.deepEqual(zones,[24,1030,1190]);
  assert.equal(cells.size,65);
  assert.equal(cost.size,1601);
  assert.ok(Math.max(...cost.values())<=6000);
});

test('repeated streaming creates identical geometry and preserves prior garden data',()=>{
  const row=rows.find(r=>r[7]===682371989&&r[6]);
  const make=()=>{
    const p=[17,18,19],c=[77,88,99];
    appendGateArbour(row,0,0,p,c);
    assert.deepEqual(p.slice(0,3),[17,18,19]);
    assert.deepEqual(c.slice(0,3),[77,88,99]);
    assert.ok(p.length>3 && c.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
    return {p,c};
  };
  const first=make();
  for(const [key,value] of [[0,NaN],[1,Infinity],[4,0],[5,4],[6,0],[6,1],[7,NaN]]) {
    const bad=row.slice();
    bad[key]=value;
    assert.equal(arbourPlan(bad),undefined);
  }
  assert.deepEqual(first,make());
});
