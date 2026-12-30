import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {addShoppers} from '../webapp/src/games/tiranastreets-november/shared/shopFootTraffic.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';

test('extra city walkers start on separate clear pavements near mapped businesses',()=>{
  const state=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo',false,'normal',2026);
  const walkers=state.npcs.filter(n=>n.id.startsWith('shop-walk-'));
  const shops=[...STREET_LIFE.storefronts,...LOCAL_SHOPS];
  assert.equal(walkers.length,64);
  assert.equal(new Set(walkers.map(n=>n.id)).size,walkers.length);
  assert.equal(new Set(walkers.map(n=>[Math.floor(n.x/28),Math.floor(n.z/28)].join(','))).size,walkers.length);
  for(const n of walkers){
    assert.ok(shops.some(s=>n.id==='shop-walk-'+s.id && Math.hypot(n.x-s.x,n.z-s.z)<14));
    assert.equal(n.motion,'walk');
    assert.equal(n.kind,'civilian');
    assert.ok(n.health>0 && !n.weapon);
    const [a,b]=n.path;
    assert.ok(Math.abs((n.x-a.x)*(b.z-a.z)-(n.z-a.z)*(b.x-a.x))<1e-6);
    assert.ok(Math.hypot(n.x-n.path[n.pathIndex].x,n.z-n.path[n.pathIndex].z)>1.25);
    assert.ok(state.npcs.every(other=>n===other || Math.hypot(n.x-other.x,n.z-other.z)>=.8));
  }
});

test('no new walkers in shared modes or on a blocked, narrow or unwalkable path',()=>{
  const {x,z}=STREET_LIFE.storefronts[0];
  const way={a:[x-5,z+4],b:[x+6,z+4],walk:true,w:2};
  const run=(mode,trafficSeed,paths,pass)=>{
    const state={mode,trafficSeed,npcs:[]};
    addShoppers(state,paths,pass);
    return state.npcs;
  };
  const clear=()=>true;
  assert.equal(run('solo',2026,[way],clear).length,1);
  assert.deepEqual(run('solo',2026,[way],()=>false),[]);
  assert.deepEqual(run('team',2026,[way],clear),[]);
  assert.deepEqual(run('solo',undefined,[way],clear),[]);
  assert.deepEqual(run('solo',2026,[{...way,w:1},{...way,walk:false},{...way,bridge:true}],clear),[]);
});
