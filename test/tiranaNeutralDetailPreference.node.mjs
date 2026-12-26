import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {NEUTRAL_DETAIL_PROFILES,NeutralDetailReservation} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
const all=NEUTRAL_DETAIL_PROFILES;
test('preference is optional, validates every profile, never bypasses admission and locks after pinning',()=>{
 for(const profile of all){
  const r=new NeutralDetailReservation();
  assert.equal(r.setPreferred('invalid'),false);
  assert.equal(r.setPreferred(profile.identity),true);
  assert.equal(r.preferredIdentity(),profile.identity);
  assert.equal(r.selectProfile(false,1),null);
  assert.equal(r.selectProfile(true,undefined),null);
  assert.equal(r.selectProfile(true,-1),null);
  assert.equal(r.selectProfile(true,1),profile);
  assert.equal(r.setPreferred(null),false);
  assert.equal(r.selectProfile(true,2),profile);
  const n={kind:'civilian',id:'neutral-test',health:100,motion:'idle',speed:0},base={id:'tirana-citizen-0'};
  assert.equal(r.choose(n,base,true,false,1),false);
  assert.equal(r.choose(n,base,false,true,1),false);
  assert.equal(r.choose(n,base,true,true,2),false);
  assert.equal(r.choose(n,base,true,true,1),true);
  assert.equal(r.choose({...n,id:'another'},base,true,true,1),false);
  r.endScope();
  assert.equal(r.setPreferred(profile.identity),false);
 }
 const a=new NeutralDetailReservation();
 assert.equal(a.setPreferred(all[0].identity),true);assert.equal(a.setPreferred(null),true);
 assert.equal(a.selectProfile(true,9),all[9]);
});
test('actual host getter reports stages without requesting or changing actors',()=>{
 const source=fs.readFileSync(new URL('../webapp/src/games/tiranastreets-november/street-career/SharedHumans.ts',import.meta.url),'utf8');
 const body=source.slice(source.indexOf('  get neutralDetailStatus(){'),source.indexOf('  private request(asset:SharedAsset)')).replace('  get neutralDetailStatus(){','return function(){');
 const read=new Function(body)();
 const r=new NeutralDetailReservation(),host={neutralDetailReservation:r,actors:new Map(),sources:new Map(),failed:new Set()};
 assert.deepEqual(read.call(host),{identity:null,locked:false,stage:'unpinned'});
 r.setPreferred(all[4].identity);assert.equal(read.call(host).identity,all[4].identity);
 r.selectProfile(true,1);const url=all[4].asset.url;
 assert.equal(read.call(host).stage,'loading');assert.equal(read.call(host).locked,true);
 host.failed.add(url);assert.equal(read.call(host).stage,'failed');host.failed.clear();
 host.sources.set(url,{});assert.equal(read.call(host).stage,'waiting');
 host.actors.set('neutral',{neutralDetail:{}});assert.equal(read.call(host).stage,'mounted');
 host.actors.clear();assert.equal(read.call(host).stage,'waiting');
 host.neutralSoloScope=false;assert.equal(read.call(host).stage,'unavailable');
 host.neutralSoloScope=true;r.endScope();assert.equal(read.call(host).stage,'closed');
 assert.equal(host.sources.size,1);assert.equal(host.actors.size,0);
});
