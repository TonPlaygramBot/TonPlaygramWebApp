import test from 'node:test';
import assert from 'node:assert/strict';
import {footprintIndex,streetBuildingGrid} from '../webapp/src/games/tirana-city-source/footprintIndex.mjs';
import {cyclingDecals,facadeEdges,frontage,mappedTrees,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';

test('footprint buckets keep source order, duplicate references and precise inclusive cell boundaries',()=>{
  const block={p:[[-160,-80],[-5,0],[160,80]]};
  const corner={p:[[-2,1],[1,1],[-1,-2]]};
  const objects=[block,{p:[]},corner,block,{}];
  for(const [size,pad] of [[80,0],[40,10],[80,2],[80,.4]]){
    const lookup=footprintIndex(objects,size,pad);
    for(let i=-6;i<=6;i++)for(let j=-4;j<=4;j++){
      const expected=objects.filter(({p})=>{
        if(!p?.length)return false;
        const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]);
        return i>=Math.floor((Math.min(...xs)-pad)/size)&&i<=Math.floor((Math.max(...xs)+pad)/size)&&
               j>=Math.floor((Math.min(...zs)-pad)/size)&&j<=Math.floor((Math.max(...zs)+pad)/size);
      });
      const actual=lookup(i*size,j*size);
      assert.equal(actual.length,expected.length);
      expected.forEach((candidate,k)=>assert.equal(actual[k],candidate));
    }
  }
});

test('shared street index leaves courtyard trees and cycle paint clear and keeps different maps separate',()=>{
  const block={p:[[1,-4],[16,-4],[16,4],[1,4]],holes:[[[6,-2],[10,-2],[10,2],[6,2]]]};
  const city={bounds:[-5,-10,20,10],buildings:[block]};
  const open={...city,buildings:[]};
  const source={trees:[-.1,4,8,12,17].map(x=>({id:x,p:[x,0],tags:{}}))};
  const grid=streetBuildingGrid(city.buildings);
  assert.equal(grid(-.1,0)[0],block);
  assert.deepEqual(mappedTrees(city,source).map(t=>t.id),[-.1,8,17]);
  assert.equal(mappedTrees(open,source).length,5);
  const lanes=[{a:[-2,0],b:[18,0],width:1.5,way:1}];
  const paint=cyclingDecals(lanes,open);
  const keep=paint.filter(p=>p.x===0||p.x===8||p.x===16);
  assert.ok(keep.length>0&&keep.length<paint.length);
  assert.deepEqual(cyclingDecals(lanes,city),keep);
  assert.equal(streetBuildingGrid(city.buildings),grid);
});

test('a distant landmark can face a different street than the one nearest its first edge',()=>{
  const site={footprint:[[-8,-36],[8,-36],[8,36],[-8,36]]};
  const north={name:'north',a:[-20,-620],b:[20,-620]};
  const south={name:'south',a:[-20,610],b:[20,610]};
  const remote={name:'far',a:[-30,4000],b:[30,4000]};
  const unnamed={a:[10,0],b:[10,5]};
  for(const roads of [[north,south,remote,unnamed],[south,north],[north,remote],[unnamed]]){
    const edges=facadeEdges(site.footprint);
    const exhaustive=e=>Math.min(...roads.filter(r=>r.name).map(r=>segmentDistance(e.x+2*e.nx,e.z+2*e.nz,r.a,r.b)));
    const expected=edges.sort((a,b)=>exhaustive(a)-exhaustive(b)||b.length-a.length)[0];
    assert.deepEqual(frontage(site,roads),expected);
  }
});
