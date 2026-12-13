import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../webapp/src/games/tiranastreets/shared/world.mjs';
import { distance, inside } from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import { selectMappedLakes } from '../webapp/src/games/tirana-environment/mappedLakeCore.mjs';
import { PIERS,WETLANDS } from '../webapp/src/games/tirana-environment/parkLakeSites.mjs';
import { MARGINS } from '../webapp/src/games/tirana-environment/lakeMargins.mjs';

const [large,small]=selectMappedLakes(WORLD.waterAreas);
const clear=(p,r,pad)=>r.every((v,i)=>distance(p,v,r[(i+1)%r.length])>=pad);

test('the detached floating platforms remain offshore and the Dunant pier touches both land and water',()=>{
  assert.deepEqual(PIERS.map(p=>[p.way,p.ring.length]),[[477566386,4],[477566387,4],[668630372,6]]);
  assert.deepEqual(PIERS.map(p=>p.ring.filter(q=>inside(...q,large.polygons[0].outer)).length),[4,4,3]);
  assert.deepEqual(WETLANDS.map(p=>[p.way,p.ring.length,!!p.seasonal]),[
    [473807161,28,false],[473807162,37,true],[1445972982,14,false]
  ]);
});
test('all rushes fit within mapped wetlands and lake margins miss islands and decks',()=>{
  const counts=new Map();
  for(const [way,x,z] of MARGINS){
    counts.set(way,(counts.get(way)??0)+1);
    const p=[x,z],lake=way===466431832?small:large;
    assert.ok(lake.polygons.some(({outer,holes=[]})=>inside(x,z,outer,holes)&&clear(p,outer,1.2)&&holes.every(r=>clear(p,r,1.2))));
    if(lake===large){
      const {ring}=WETLANDS.find(w=>w.way===way);
      assert.ok(inside(x,z,ring)&&clear(p,ring,1.2));
    }
    for(const {ring} of PIERS)assert.ok(!inside(x,z,ring)&&clear(p,ring,3));
  }
  assert.deepEqual([...counts.values()],[115,221,98,402]);
});
test('fitted patches keep clear of roads and one another',()=>{
  const bins=new Map(),size=24,key=(i,j)=>i*65536+j;
  const cells=MARGINS.map(([,x,z])=>[Math.floor(x/size),Math.floor(z/size)]);
  const used=new Set(cells.map(([i,j])=>key(i,j)));
  for(const {a,b,w} of WORLD.roads){
    const pad=w/2+1.2;
    for(let i=Math.floor((Math.min(a[0],b[0])-pad)/size);i<=Math.floor((Math.max(a[0],b[0])+pad)/size);i++)
      for(let j=Math.floor((Math.min(a[1],b[1])-pad)/size);j<=Math.floor((Math.max(a[1],b[1])+pad)/size);j++){
        if(!used.has(key(i,j)))continue;
        const n=key(i,j);
        if(!bins.has(n))bins.set(n,[]);
        bins.get(n).push({a,b,pad});
      }
  }
  for(let i=0;i<MARGINS.length;i++){
    const [,x,z]=MARGINS[i];
    for(const {a,b,pad} of bins.get(key(Math.floor(x/size),Math.floor(z/size)))||[])assert.ok(distance([x,z],a,b)>=pad);
    for(let j=0;j<i;j++){
      const [,a,b]=MARGINS[j];
      assert.ok((x-a)**2+(z-b)**2>=1.8**2);
    }
  }
});
