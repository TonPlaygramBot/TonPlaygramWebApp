import test from 'node:test';
import assert from 'node:assert/strict';
import {venueMediaRoles,marchCompanions} from '../webapp/src/games/tiranastreets-november/street-career/city/marchRoles.mjs';
import {careerGuestRoster} from '../webapp/src/games/tiranastreets-november/street-career/city/marchRoster.mjs';
import {districts} from '../webapp/src/games/tiranastreets-november/revolucion/districtLocations.mjs';
import {stableActorHash} from '../webapp/src/games/tiranastreets-november/street-career/humanRoster.mjs';
import {NOREST_CITIZEN_ID,NOREST_CITIZEN_URL,reserveNamedNeutralBody,isNorestCitizenBody,withoutNorestCitizenBody} from '../webapp/src/games/tiranastreets-november/street-career/neutralNamedBodyReservation.mjs';

test('the named identity and playable reservation remain unique across the existing whole-city roster',()=>{
 assert.equal(venueMediaRoles.filter(x=>x.id==='media-norest').length,1);
 assert.equal(marchCompanions.filter(x=>x.id==='media-norest').length,1);
 const events=districts.map((_,district)=>({district,phase:'riot'}));
 const ids=(roster)=>[...roster.values()].flat(2).map(x=>x.id);
 const all=ids(careerGuestRoster(events));const player=ids(careerGuestRoster(events,'media-norest'));
 assert.equal(all.filter(x=>x==='media-norest').length,1);
 assert.equal(player.filter(x=>x==='media-norest').length,0);
 assert.deepEqual(player.sort(),all.filter(x=>x!=='media-norest').sort());
});
test('only anonymous active solo Career civilian visuals reserve the exact source',()=>{
 assert.equal(NOREST_CITIZEN_ID,'tirana-citizen-1');
 assert.equal(NOREST_CITIZEN_URL,'/assets/tirana-streets/population/citizen-1.glb');
 assert.equal(reserveNamedNeutralBody(true,{kind:'civilian'}),true);
 assert.equal(reserveNamedNeutralBody(false,{kind:'civilian'}),false);
 assert.equal(reserveNamedNeutralBody(true,{kind:'civilian',characterId:'media-ergi'}),false);
 for(const kind of ['dealer','gang','police','soldier','royale-opponent'])assert.equal(reserveNamedNeutralBody(true,{kind}),false);
 const cast=Array.from({length:8},(_,i)=>({id:'tirana-citizen-'+i,url:'/assets/tirana-streets/population/citizen-'+i+'.glb'}));
 const before=cast.slice(),pool=withoutNorestCitizenBody(cast);
 assert.equal(cast.length,8);assert.equal(pool.length,7);assert.deepEqual(cast,before);
 assert.ok(isNorestCitizenBody({id:'alias',url:NOREST_CITIZEN_URL}));
 assert.deepEqual(pool,cast.filter((_,i)=>i!==1));
 let oldDuplicates=0;for(let i=0;i<1400;i++)if(isNorestCitizenBody(cast[stableActorHash('citizen-'+i)%8]))oldDuplicates++;
 assert.equal(oldDuplicates,177);
});
