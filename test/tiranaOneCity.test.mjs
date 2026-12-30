import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CITY_VENUES, careerReturnRoute, returningTable} from '../webapp/src/games/tiranastreets-november/street-career/city/venues.mjs';
import {cityEvents, localEvent, applyCityTraffic, updateHosts} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {hosts, normalizeCity, actInCity, resolveEvent, contactAt, periods} from '../webapp/src/games/tiranastreets-november/street-career/city/careerCity.mjs';
import {createCampaign,CHAPTER_IDS} from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import {careerStorage} from '../webapp/src/games/tiranastreets-november/street-career/careerStorage.mjs';
import {WEAPONS,STARTER_WEAPON} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';

const now = 7*720000;
const club = id=>CITY_VENUES.find(v=>v.id===id);
const visit = (city,p,id,action,value,time=now)=>actInCity(city,p,club(id),CITY_VENUES,action,time,value);
const walk = (p,v) => Object.assign(p,{x:v.x,z:v.z});

test('A Free Protest result only settles its own site and time slot, with no reward on joining',()=>{
  const city=normalizeCity(null), first=cityEvents(now,null)[0];
  assert.equal(first.phase,'recovery');
  const active=cityEvents(now,null).find(e=>e.phase==='riot');
  assert.equal(active.name,'Piramida');
  assert.equal(localEvent(cityEvents(now-1,null),active).phase,'gathering');
  assert.equal(contactAt(city,club('piramida'),now).phase,'riot');
  assert.equal(contactAt(city,club('liqeni'),now).phase,'normal');
  assert.equal(resolveEvent(city,{...active,owner:''}),false);
  assert.equal(resolveEvent(city,{...active,owner:'police',district:5}),false);
  assert.equal(city.news.length,0);
  assert.equal(resolveEvent(city,{...active,owner:'marchers'}),true);
  assert.equal(resolveEvent(city,{...active,owner:'police'}),false);
  assert.equal(contactAt(city,club('piramida'),now).phase,'recovery');
  assert.equal(city.xp,0);
  assert.equal(city.news.length,1);
  assert.equal(localEvent(cityEvents(now+16*60000,city.last),active),undefined);
  assert.equal(localEvent(cityEvents(now+7*720000,city.last),active).phase,'riot');
});
test('Vehicles slow near the active gathering, pedestrians remember the threat and hosts stay unique',()=>{
  const events=cityEvents(now,null), e=events.find(e=>e.phase==='riot');
  const state={traffic:[{...e},{x:1000,z:1000}],npcs:[{...e,kind:'civilian',motion:'walk',health:100}],elapsed:10,players:{local:e}};
  applyCityTraffic(state,events);
  assert.equal(state.traffic[0].cityPace,2);
  assert.equal(state.traffic[1].cityPace,undefined);
  assert.equal(state.npcs[0].fleeMemory.x,e.x);
  applyCityTraffic(state,[]);
  assert.equal(state.traffic[0].cityPace,undefined);
  for (let i=0;i<10;i++) updateHosts(state,CITY_VENUES,now,events,hosts);
  assert.equal(state.npcs.filter(n=>n.cityHost).length,6);
});

test('New halls use the live catalogue without duplicating contact NPCs or reopening retired games',()=>{
  const city=normalizeCity(null);
  const player={health:100};
  assert.equal(CITY_VENUES.length,40);
  const games=new Set(CITY_VENUES.flatMap(v=>v.games.map(g=>g.slug)));
  assert.equal(games.size,15);
  assert.equal(games.has('oligarchs'),false);
  assert.equal(club('pazari').games.find(g=>g.slug==='backgammon')?.route,'/games/backgammon/lobby');
  assert.equal([...games].some(id=>/golf|bowling/i.test(id)),false);
  for(const branch of CITY_VENUES.filter(v=>v.home)){
    assert.equal(contactAt(city,branch,now).id,branch.home);
    walk(player,branch);
    assert.equal(visit(city,player,branch.id,'meet'),false);
  }
  assert.equal(city.xp,0);
});

test('Returning to Pazari after retirement never opens another table at a stale index',()=>{
  const player=walk({},club('pazari'));
  const stale=new URLSearchParams('returnVenue=pazari&returnGame=oligarchs');
  assert.equal(returningTable(player,stale),null);
  assert.equal(careerReturnRoute('pazari','oligarchs').includes('returnGame'),false);
  const active=new URLSearchParams(careerReturnRoute('pazari','backgammon').split('?')[1]);
  const {place,index}=returningTable(player,active);
  assert.equal(place.games[index].slug,'backgammon');
});

test('Club jobs require two on-foot visits, persist across sessions and grant only XP',()=>{
  const city=normalizeCity(null), p={health:100,cash:450};
  const owned={blloku:2};
  walk(p,club('blloku'));
  assert.equal(visit(city,p,'blloku','accept'),false);
  assert.equal(visit(city,p,'blloku','meet'),true);
  assert.equal(visit(city,p,'blloku','meet'),false);
  assert.equal(visit(city,p,'blloku','promote'),false);
  assert.equal(visit(city,p,'blloku','promote',owned),true);
  assert.equal(visit(city,p,'blloku','accept'),true);
  assert.equal(visit(city,p,'blloku','accept'),false);
  assert.equal(visit(city,p,'pazari','deliver'),false);
  const loaded=normalizeCity(JSON.parse(JSON.stringify(city)));
  walk(p,club('pazari'));
  assert.equal(visit(loaded,{...p,carId:'car'},'pazari','deliver'),false);
  assert.equal(visit(loaded,p,'pazari','deliver',owned),true);
  assert.equal(visit(loaded,p,'pazari','deliver',owned),false);
  assert.equal(loaded.contacts.blloku.trust,2);
  assert.equal(loaded.contacts.blloku.customers,3);
  assert.equal(loaded.contacts.blloku.income,72);
  assert.equal(loaded.contacts.blloku.promo,2);
  assert.equal(loaded.xp,72+loaded.leagues.daily.xp);
  assert.equal(loaded.contacts.pazari.trust,1);
  assert.equal(p.cash,450);
  assert.deepEqual(owned,{blloku:2});
});

test('A weekly trophy requires five distinct handoffs, not app visits, and rolls over by week',()=>{
  const city=normalizeCity(null), p={health:100};
  walk(p,club('blloku'));
  visit(city,p,'blloku','meet');
  function job(time) {
    walk(p,club('blloku'));
    assert.equal(visit(city,p,'blloku','accept',undefined,time),true);
    const to=city.job.to;
    walk(p,club(to));
    assert.equal(visit(city,p,to,'deliver',undefined,time),true);
    assert.equal(visit(city,p,to,'deliver',undefined,time),false);
  }
  for(let i=0;i<4;i++) job(now);
  assert.equal(city.trophies,0);
  job(now);
  job(now);
  assert.equal(city.trophies,1);
  const week=now+7*86400000;
  job(week);
  assert.equal(city.leagues.weekly.jobs,1);
  assert.equal(city.leagues.weekly.period,periods(week).weekly);
  assert.equal(city.leagues.monthly.jobs,7);
  assert.deepEqual(normalizeCity(city).leagues,city.leagues);
});

test('Career account saves keep inventory and contacts separate without importing wallet data',()=>{
  const db=new Map();
  const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const a=careerStorage(storage,'A'), b=careerStorage(storage,'B');
  const campaign=createCampaign(CHAPTER_IDS.map(id=>({id})),WEAPONS,STARTER_WEAPON);
  const fresh=campaign.fresh();
  const old={...fresh};
  delete old.city;
  assert.equal(campaign.normalize(old).city.jobs,0);
  const player={health:100,...club('pazari')};
  visit(fresh.city,player,'pazari','meet');
  fresh.city.balanceTPG=99999;
  fresh.loadout.inventory[STARTER_WEAPON].ammo=2;
  assert.equal(campaign.save(a,fresh),true);
  const reopened=campaign.load(a);
  assert.equal(reopened.city.contacts.pazari.met,true);
  assert.equal(reopened.city.balanceTPG,undefined);
  assert.equal(reopened.loadout.inventory[STARTER_WEAPON].ammo,2);
  assert.equal(campaign.load(b).city.contacts.pazari.met,false);
});
