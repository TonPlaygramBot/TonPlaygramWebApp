import test from 'node:test';
import assert from 'node:assert/strict';
import {extendNeighbourhood} from '../webapp/src/games/tirana-neighbourhood/worldExtension.mjs';
import {cityAssetBytes,createCityAssetByteCache} from '../webapp/src/games/tiranastreets/cityAssetBytes.mjs';
import {cityAssetBytes as novemberCache} from '../webapp/src/games/tiranastreets-november/cityAssetBytes.mjs';

for (const pad of [0,12]) test(`exact city seam matching indexes the smaller input (padding ${pad})`,()=>{
  const a=[-2,1],b=[4,-1];
  const core={roads:[{a,b}],buildings:[],graph:{nodes:[a,b],edges:[[0,1]],directions:[-1]}};
  for(let i=0;i<pad;i++)core.roads.push({a:[-2,i],b:[10+i,5]});
  const reverse={a:b,b:a,nodeA:30,nodeB:40,layer:0};
  const walk={...reverse,walk:true};
  const offset={...reverse,nodeB:41,b:[-2,1.000001],oneway:1};
  const next={...reverse,nodeB:42,b:[4,9],oneway:-1};
  const region={roads:[reverse,{...reverse},walk,offset,next,{...next}],buildings:[]};
  const copy=structuredClone({core,region});
  const city=extendNeighbourhood(core,region);
  assert.deepEqual(city.roads.slice(core.roads.length),[walk,offset,next,next]);
  assert.deepEqual(city.graph,{nodes:[a,b,offset.b,next.b],edges:[[0,1],[1,2],[1,3]],directions:[-1,1,-1]});
  assert.deepEqual(city.sourceNodeAliases,{30:'4:-1:0',40:'-2:1:0'});
  assert.deepEqual({core,region},copy);
});

test('both scenes use the same byte pool and visible loads promote queued warmups in FIFO order',async()=>{
  assert.equal(cityAssetBytes,novemberCache);
  const calls=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const cache=createCityAssetByteCache({maxActive:1,fetcher:async url=>{
    calls.push(url);
    await gate;
    const glb=new ArrayBuffer(32);
    const view=new DataView(glb);
    view.setUint32(0,0x46546c67,true);
    view.setUint32(4,2,true);
    view.setUint32(8,32,true);
    return new Response(glb);
  }});
  const active=cache.load('a.glb'),background=cache.load('low.glb'),warm=cache.load('city.glb');
  const visible=cache.load('city.glb',{priority:true}),second=cache.load('p.glb',{priority:true});
  assert.deepEqual(calls,['a.glb']);
  release();
  const bytes=await Promise.all([active,background,warm,visible,second]);
  assert.deepEqual(calls,['a.glb','city.glb','p.glb','low.glb']);
  assert.equal(bytes[2],bytes[3]);
  cache.clear();
});

test('ambiguous seams keep distinct endpoints and the original connected component keeps its order',()=>{
  const core={roads:[{a:[0,0],b:[1,0]}],buildings:[],graph:{
    nodes:[[0,0],[1,0],[0,0],[0,2],[7,8],[6,8]],edges:[[0,1],[1,3],[4,5]],directions:[1,-1,0]
  }};
  const reverse={a:[1,0],b:[0,0],nodeA:10,nodeB:11,layer:0,oneway:-1};
  const region={roads:[reverse],buildings:[]},before=structuredClone({core,region});
  const {graph}=extendNeighbourhood(core,region);
  assert.deepEqual(graph,{nodes:[[0,0],[1,0],[0,2],[0,0]],edges:[[0,1],[1,2],[1,3]],directions:[1,-1,-1]});
  graph.nodes[0][0]=graph.nodes[3][0]=graph.edges[0][0]=12;
  assert.deepEqual({core,region},before);
});
