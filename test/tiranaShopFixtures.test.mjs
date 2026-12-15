import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shopRoom, windowPlan} from '../webapp/src/games/tirana-street-life/shopWindows.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
import {boulevardStorefronts} from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {MARKET_FRONTAGE_WIDTHS} from '../webapp/src/games/tirana-neighbourhood/marketFrontagesData.mjs';
import {regionalMarketFrontage} from '../webapp/src/games/tirana-neighbourhood/marketFrontages.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';

function* storefronts() {
  for (const site of boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES])) {
    if(pointInUrbanBounds(site,4)) yield [site,windowPlan(site,buildStreetModel(site,'storefront').parts)];
  }
  for (const site of [...ARTERIAL_FRONTAGES,...LOCAL_SHOPS]) {
    if(pointInUrbanBounds(site,4)) yield [site,arterialFrontageModel(site).display];
  }
  for (const site of NEIGHBOURHOOD.storefronts) {
    if(!pointInUrbanBounds(site,4)) continue;
    const width=MARKET_FRONTAGE_WIDTHS.get(site.id);
    if(width) yield [site,windowPlan(site,regionalMarketFrontage(site,width).parts)];
    else if(site.model&&!['greengrocer','supermarket','convenience','marketplace'].includes(site.shop||site.kind))
      yield [site,windowPlan(site)];
  }
}

test('mapped trade assigns a case without inferring a display from a tenant name',()=>{
  const base={id:'exterior',buildingId:'63',name:'Photo Salon',kind:'unknown',width:4};
  for(const [shop,fitting] of [['butcher',10],['deli',10],['seafood',11],['cheese',12],['dairy',12],
    ['dry_cleaning',4],['car_parts',5],['bed',6],['photo',7],['shoe_repair',9]]) {
    const site={...base,shop};
    assert.equal(shopRoom(site).fitting,fitting);
    assert.equal(windowPlan(site).showcase,undefined);
    assert.deepEqual(windowPlan(site),windowPlan({...site,name:'Changed'}));
    for(const patch of [{visualStyle:'custom'},{buildingId:null},{facadeEntrance:true},
      {placementMatch:'estimated-adjacent-footprint'}])assert.equal(shopRoom({...site,...patch}),null);
  }
  assert.equal(shopRoom(base),null);
});

test('fixed service panes preserve special inserts and never choose a style for unmapped shops',()=>{
  const base={id:'front',buildingId:'48',width:3.8};
  for(const [kind,finish] of [['optician',1],['dentist',1],['bureau_de_change',2],['office_it',3],['car_rental',3]]) {
    const row={...base,kind};
    assert.equal(windowPlan(row).finish,finish);
    assert.equal(windowPlan(row,undefined,{tile:11,flip:false}).finish,undefined);
    assert.equal(windowPlan(row,[{shape:'glass',s:[1.4,2.35,.08],p:[0,1.23,.12]}]).finish,undefined);
  }
  assert.equal(windowPlan({...base,kind:'office_unknown'}),undefined);
  assert.equal(windowPlan({...base,kind:'pharmacy'}).finish,undefined);
});

test('candidate inventory covers usable service panes on all five existing shop datasets',()=>{
  const cases=[0,0,0],finish=[0,0,0],rails=new Set(),streets=new Set();
  const workshops=Array(8).fill(0),workshopStreets=new Set();
  for(const [site,p] of storefronts()){
    if(!p||p.tile<6) continue;
    assert.ok(!rails.has(site.id));
    rails.add(site.id);
    if (p.workshop!==undefined) {
      assert.ok(p.panes.length>=2);
      assert.equal(p.fitting,undefined);
      workshops[p.workshop]++;
      if (site.street) workshopStreets.add(site.street);
    }
    if(site.street) streets.add(site.street);
    if(p.fitting>=10)cases[p.fitting-10]++;
    if(p.finish)finish[p.finish-1]++;
    if(!p.finish&&!(p.fitting>=4))continue;
    assert.ok(p.panes.length>=2);
    for(const pane of p.panes.slice(0,-1)){
      assert.ok(pane.du*p.width>.9&&pane.h>1.6,site.id);
      assert.ok(pane.u>=-1e-6&&pane.u+pane.du<=1.000001);
    }
  }
  assert.deepEqual(cases,[67,30,10]);
  assert.deepEqual(finish,[106,80,137]);
  // Three of the newly mapped generic retail windows already had
  // district-specific fittings. Do not count them twice.
  assert.deepEqual(workshops,[22,18,12,9,7,12,7,16]);
  assert.equal(workshopStreets.size,61);
  // The Ali Demi market recovered on the reviewed footprint adds one
  // existing business to the original set of service windows.
  assert.equal(MARKET_FRONTAGE_WIDTHS.get('node/11678989436'),4.6);
  assert.ok(rails.has('node/11678989436'),'Bio Ju on Rruga Ali Demi');
  assert.equal(rails.size,1756+158+1);
  assert.equal(streets.size,307+14);
});

test('service displays belong to mapped trades and stay off single panes and custom inserts',()=>{
  const trades=[
    ['optician'], ['travel_agency','office_travel_agent'], ['office_estate_agent'],
    ['post_office','office_courier'], ['car_rental'], ['ice_cream'], ['gift'], ['bureau_de_change']
  ];
  const sample={id:'window',buildingId:'421',name:'Gelateria Optika',kind:'office',width:4};
  assert.equal(windowPlan(sample).service,undefined);
  for(const [index,types] of trades.entries()) for(const shop of types){
    const row={...sample,shop};
    const plan=windowPlan(row);
    assert.equal(plan.service,index);
    assert.ok([0,1,2,3].includes(plan.palette));
    assert.equal(windowPlan(row,undefined,{tile:11,flip:false}).service,undefined);
    assert.equal(windowPlan(row,[{shape:'glass',s:[1,2,.04],p:[0,1,.1]}]).service,undefined);
    assert.equal(windowPlan({...row,facadeEntrance:true}),undefined);
    assert.equal(windowPlan({...row,placementMatch:'estimated-adjacent-footprint'}),undefined);
  }
  const counts=trades.map(()=>0),ids=new Set(),streets=new Set();
  for(const [site,p] of storefronts()){
    if(p?.service===undefined)continue;
    assert.ok(trades[p.service].includes(site.shop||site.kind));
    assert.equal(p.showcase,undefined);
    assert.equal(p.workshop,undefined);
    assert.ok(p.panes.length>1);
    counts[p.service]++;
    ids.add(site.id);
    if(site.street)streets.add(site.street);
  }
  assert.deepEqual(counts,[25,37,21,23,11,9,12,39]);
  assert.equal(ids.size,177);
  assert.equal(streets.size,60);
});
