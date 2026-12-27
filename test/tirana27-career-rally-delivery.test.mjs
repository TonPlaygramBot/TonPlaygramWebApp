import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin,effects} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {clearPath} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {stepField} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {CITY_VENUES} from '../webapp/src/games/tiranastreets-november/street-career/city/venues.mjs';
import {actInCity,finishRallyDelivery,normalizeCity} from '../webapp/src/games/tiranastreets-november/street-career/city/careerCity.mjs';
import {deliveryOffers,parcelStop} from '../webapp/src/games/tiranastreets-november/street-career/city/rallyDelivery.mjs';

const now=1700000000000;
const host=CITY_VENUES.find(v=>v.id==='blloku');
const visitor={x:host.x,z:host.z,health:100};
const pick=(city,offer,p=visitor)=>actInCity(city,p,host,CITY_VENUES,
  'parcel:'+offer.kind+':'+offer.site.district,now);

function delivery(kind) {
  const fresh=normalizeCity();
  const offer=deliveryOffers(fresh,host.id,now).find(p=>p.kind===kind);
  assert.equal(pick(fresh,offer),true);
  assert.equal(pick(fresh,offer),false);
  assert.equal(actInCity(fresh,visitor,host,CITY_VENUES,'accept',now),false);
  const city=normalizeCity(JSON.parse(JSON.stringify(fresh)));
  const {site}=parcelStop(city.parcel);
  const p={health:100,cash:44,...toWorld(site.district,{x:2,z:-42})};
  const state=begin(0,false,{...preset('free'),career:true,district:site.district,count:30});
  const march={event:site,state};
  const drop=(person=p,active=march)=>finishRallyDelivery(city,person,active,'deliver',now+720001);
  assert.equal(drop(visitor),false);
  assert.equal(drop({...p,carId:'car'}),false);
  assert.equal(drop({...p,arrest:true}),false);
  assert.equal(drop(p,{...march,event:{district:(site.district+1)%7}}),false);
  assert.equal(city.xp,0);
  const inventory={...state.duel.player.ammo};
  const actors=state.duel.actors, before=actors.map(a=>a.duel.ammo[kind]);
  assert.equal(drop(),true);
  assert.equal(drop(),false);
  assert.deepEqual(state.duel.player.ammo,inventory);
  assert.equal(p.cash,44);
  assert.equal(city.jobs,1);
  assert.equal(city.xp,offer.xp);
  assert.equal(city.leagues.weekly.jobs,1);
  assert.equal(city.parcel,null);
  assert.equal(city.contacts[host.id].deliveries,1);
  const helped=actors.filter((a,i)=>a.supplies[kind] || before[i]!==a.duel.ammo[kind]);
  assert.equal(helped.length,4);
  assert.ok(helped.every(a=>a.faction==='marcher' && !a.helper));
  return {state,helped,before};
}

for (const kind of ['flare','nova']) test(kind+' · host to rally replenishes the actual crowd once',()=>{
  const {helped,before}=delivery(kind);
  for (const a of helped) {
    assert.equal(a.duel.ammo[kind],before[a.id]+1);
    assert.ok(a.duel.ammo[kind]<=2);
  }
});

for (const kind of ['mask','goggles']) test(kind+' · donated protection changes cloud exposure on existing actors',()=>{
  const {state:s,helped:[a]}=delivery(kind);
  const control=s.duel.actors.find(b=>b.faction==='marcher' && !b.helper && !b.supplies[kind]);
  // Use the airborne cloud centre, clear of the pavement and parked vehicles.
  Object.assign(a,{x:-.5,z:-4});
  Object.assign(control,{x:.5,z:-4});
  Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-4});
  for (const b of [a,control]) assert.ok(clearPath(s,b,s.duel.light));
  for(let i=0;i<24;i++) stepField(s,1/60,effects);
  assert.ok(control.eyeSting>5);
  if (kind==='mask') assert.equal(a.eyeSting,0);
  else assert.ok(a.eyeSting>0 && a.eyeSting<2);
});

test('each supply rotates across seven districts, stale orders and malformed saves cannot award XP',()=>{
  const city=normalizeCity();
  const route=new Set();
  for(let i=0;i<7;i++){
    city.contacts[host.id].deliveries=i;
    const offers=deliveryOffers(city,host.id,now);
    assert.equal(new Set(offers.map(o=>o.site.district)).size,4);
    route.add(offers[0].site.district);
  }
  assert.equal(route.size,7);
  const [offer]=deliveryOffers(city,host.id,now);
  assert.equal(pick(city,offer,{...visitor,carId:'x'}),false);
  assert.equal(pick(city,offer),true);
  for(const bad of [{kind:'wallet'},{from:'other'},{district:7},{district:'0'}])
    assert.equal(normalizeCity({...city,parcel:{...city.parcel,...bad}}).parcel,null);
  assert.equal(finishRallyDelivery(city,visitor,null,'cancel',now),true);
  assert.equal(city.jobs,0);
  assert.equal(city.xp,0);
});
