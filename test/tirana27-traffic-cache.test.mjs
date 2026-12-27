import test from 'node:test';
import assert from 'node:assert/strict';
import {setTrafficDiversions,trafficDiversions} from '../webapp/src/games/tiranastreets-november/shared/trafficDiversions.mjs';

test('district closures share one graph pass and preserve long one-way approaches',()=>{
  let scans=0;
  const edge={from:0,to:1,w:7,len:1600,lane:0,busLane:true};
  const links=[[edge],[]];
  links[Symbol.iterator]=function(){scans++;return Array.prototype[Symbol.iterator].call(this);};
  const graph={links,nodes:[[0,800],[0,-800]]};
  const sites=Array.from({length:7},(_,district)=>({district,x:0,z:600-200*district,s:0,c:1,length:70}));
  const step=(state,streets)=>{
    setTrafficDiversions(state,streets);
    return trafficDiversions(state,graph,(_,t=1)=>({x:0,z:800-1600*t}),()=>true);
  };
  const city={npcs:[]};
  assert.equal(step(city,sites).blocked.get(edge),(800-600-16)/1600);
  assert.equal(step(city,sites.slice(3)).blocked.get(edge),(800-16)/1600);
  assert.equal(step({npcs:[]},sites).blocked.size,1);
  assert.equal(scans,1);
});
