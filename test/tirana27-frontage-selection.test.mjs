import test from 'node:test';
import assert from 'node:assert/strict';
import {facadeEdges, frontage, segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';

function exhaustive(site,roads) {
  const edges=facadeEdges(site.footprint).filter(e=>e.length>=3);
  const scores=edges.map(e=>{
    const x=e.x+e.nx*2,z=e.z+e.nz*2;
    let score=Infinity;
    for(const r of roads)if(r.name)score=Math.min(score,segmentDistance(x,z,r.a,r.b));
    return {e,score};
  });
  return scores.sort((a,b)=>a.score-b.score||b.e.length-a.e.length)[0]?.e;
}

test('storefronts match exhaustive selection across empty cells, long roads and distance ties',()=>{
  const site={footprint:[[-10,-5],[10,-5],[10,5],[-10,5]]};
  for(const gap of [0,1,119.9,120,121,241,479.99,480,481,2001]){
    const roads=[
      {name:'',a:[-10,-5],b:[10,-5]},
      {name:'a',a:[-240,-7-gap],b:[240,-7-gap]},
      {name:'b',a:[12+gap,0],b:[12+gap,0]},
      {name:'c',a:[-4,7+gap],b:[4,7+gap]}
    ];
    for(const group of [roads,[...roads].reverse(),roads.slice(2),roads.slice(0,1)])
      assert.deepEqual(frontage(site,group),exhaustive(site,group));
  }
});

test('a candidate in the first cell is not necessarily the closest named street',()=>{
  const site={footprint:[[110,101],[118,101],[118,109],[110,109]]};
  const roads=[
    {name:'diagonal',a:[-110,-110],b:[-109,-109]},
    {name:'across boundary',a:[-18,91],b:[-18,121]}
  ];
  assert.deepEqual(frontage(site,roads),exhaustive(site,roads));
});
