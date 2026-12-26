import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchAiRoster,eligibleArenaAiIdentities} from '../src/games/shared/matchAiRoster.mjs';
import {createAiAppearanceAdmission} from '../src/games/shared/aiAppearanceAdmission.mjs';
import {detailedTennisOpponentAppearances} from '../src/games/tennis/detailedLocalActor.mjs';
import {NEUTRAL_DETAIL_PROFILES} from '../src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';

test('exact admitted Tennis identities only: distinct and exclude canonical local identity',()=>{
 const eligible=eligibleArenaAiIdentities(detailedTennisOpponentAppearances(),NEUTRAL_DETAIL_PROFILES);
 assert.equal(eligible.length,15);
 assert.equal(new Set(eligible.map(c=>c.identity)).size,15);
 const owner=createMatchAiRoster(()=>0);
 const assignment=owner.begin('first',{eligible,excludedIds:[eligible[0].id],count:14});
 assert.equal(assignment.status,'assigned');
 assert.equal(new Set(assignment.seats.map(c=>c.identity)).size,14);
 assert.ok(!assignment.seats.some(c=>c.identity===eligible[0].identity));
});

test('same match stable through same/reordered options, conflict/failed capacity do not reroll',()=>{
 const eligible=[{id:'A',identity:'one'},{id:'A-alt',identity:'one'},{id:'B',identity:'two'},{id:'C',identity:'three'}];
 let calls=0;const owner=createMatchAiRoster(()=>{calls++;return 0;});
 const a=owner.begin('first',{eligible,count:2});assert.equal(calls,2);
 assert.equal(owner.begin('first',{eligible:[...eligible].reverse(),count:2}),a);
 assert.equal(owner.begin('first',{eligible,count:2,excludedIdentities:[a.seats[0].identity]}).status,'held');
 assert.equal(calls,2);
 const reconnect=createMatchAiRoster(()=>{throw Error('dont resample')});
 assert.deepEqual(reconnect.restore(JSON.parse(JSON.stringify(a)),{eligible,count:2}),a);
 const bad={...a,seats:[a.seats[0],a.seats[0]]};
 assert.equal(createMatchAiRoster().restore(bad,{eligible,count:2}).status,'held');
 const lack=owner.begin('second',{eligible,count:4});assert.equal(lack.status,'insufficient');
 assert.equal(owner.begin('second',{eligible:[...eligible,{id:'D',identity:'four'}],count:4}),lack);
 const fresh=owner.begin('third',{eligible,count:1});assert.equal(fresh.status,'assigned');assert.equal(calls,3);
});

test('one cosmetic owner: prior local choice, readiness, failure, retirement and new owner gates',()=>{
 const owner=createAiAppearanceAdmission(),scene={},other={},matchKey='match';
 const assignment={matchKey,status:'assigned',seats:[{id:'A',identity:'one'}]};
 const args={scene,matchKey,assignment,ready:true,allowed:true};
 assert.equal(owner.claim({...args,playerAttempted:true}),undefined);
 assert.equal(owner.claim({...args,ready:false}),undefined);
 assert.equal(owner.claim({...args,allowed:false}),undefined);
 const ticket=owner.claim(args);assert.ok(ticket);assert.equal(owner.claim(args),undefined);
 assert.equal(owner.claim({...args,scene:other}),undefined);
 assert.equal(owner.settle(other,ticket,true),false);assert.equal(owner.settle(scene,ticket,false),true);
 assert.equal(owner.claim(args),undefined);assert.equal(owner.retire(scene,false),false);
 assert.equal(owner.retire(scene,true),true);assert.equal(owner.claim(args),undefined);
 assert.ok(owner.claim({...args,scene:other}));
});
