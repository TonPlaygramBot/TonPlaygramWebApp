import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildRegionalMarketFrontageInventory} from '../webapp/scripts/build-tirana-regional-market-frontages.mjs';
import {MARKET_FRONTAGE_WIDTHS} from '../webapp/src/games/tirana-neighbourhood/marketFrontagesData.mjs';
import {recoverRegionalMarketFrontages,regionalMarketFrontage} from '../webapp/src/games/tirana-neighbourhood/marketFrontages.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';

test('regional market storefront recovery round-trips the pinned coverage without runtime geometry indexing',()=>{
 const {selected,counts,gridCells}=buildRegionalMarketFrontageInventory();
 assert.deepEqual(MARKET_FRONTAGE_WIDTHS,selected);
 assert.equal(selected.size,295);
 assert.deepEqual(counts,{convenience:54,supermarket:233,greengrocer:8});
 assert.equal(gridCells,107);
 const hosts=new Map();
 for(const s of NEIGHBOURHOOD.storefronts.filter(s=>selected.has(s.id))){
  const previous=hosts.get(s.buildingId)||[];
  for(const p of previous){
   assert.notEqual(s.name.trim().toLowerCase(),p.name.trim().toLowerCase());
   assert.ok(Math.hypot(s.x-p.x,s.z-p.z)>=(selected.get(s.id)+selected.get(p.id))/2+.7);
  }
  hosts.set(s.buildingId,[...previous,s]);
  assert.ok(pointInUrbanBounds(s,4));
  assert.match(s.source,/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/);
 }
 assert.equal(hosts.size,282);
});

test('rejects a carriageway, an unnamed venue, and a mapped owner rather than guessing',()=>{
 const source='https://www.openstreetmap.org/node/123';
 const site={id:'node/123',source,name:'Rinia Market',kind:'supermarket',x:0,z:6.1,width:4.6,yaw:0,buildingId:'house-a'};
 const building={id:'house-a',p:[[-4,0],[4,0],[4,6],[-4,6]],h:4};
 const road={a:[-12,12],b:[12,12],w:7};
 assert.equal(recoverRegionalMarketFrontages({buildings:[building],roads:[road]},[site]).size,1);
 assert.equal(recoverRegionalMarketFrontages({buildings:[building],roads:[{...road,w:12}]},[site]).size,0);
 assert.equal(recoverRegionalMarketFrontages({buildings:[building],roads:[road]},[{...site,name:'Market'}]).size,0);
 assert.equal(recoverRegionalMarketFrontages({buildings:[building],roads:[road]},[site],[{id:'other',source}]).size,0);
 assert.equal(recoverRegionalMarketFrontages({buildings:[{...building,tags:{building:'construction'}}],roads:[road]},[site]).size,0);
});

test('separate tenants on a long exterior keep both bays; near duplicates and aliases are rejected',()=>{
 const host={id:'block',p:[[-15,0],[15,0],[15,6],[-15,6]],h:7};
 const road={a:[-20,12],b:[20,12],w:7};
 const market=(i,x,name)=>({id:'node/'+i,source:'https://www.openstreetmap.org/node/'+i,name,kind:'supermarket',x,z:6.1,width:4.6,yaw:0,buildingId:host.id});
 const stores=[market(1,-8,'Rinia Market'),market(2,0,'Drita Market'),market(3,.5,'Too Close'),market(4,8,'Rinia Market')];
 assert.deepEqual([...recoverRegionalMarketFrontages({buildings:[host],roads:[road]},stores).keys()],['node/1','node/2']);
});

test('market variation is boxed within shallow original geometry with a single name plate',()=>{
 const s=NEIGHBOURHOOD.storefronts.find(s=>MARKET_FRONTAGE_WIDTHS.has(s.id));
 const width=MARKET_FRONTAGE_WIDTHS.get(s.id),model=regionalMarketFrontage(s,width);
 assert.deepEqual([model.x,model.z,model.yaw],[s.x,s.z,s.yaw]);
 assert.equal(model.signs.length,1);
 assert.equal(model.signs[0].text,s.name);
 assert.ok(model.signs[0].plain&&model.signs[0].frontage);
 assert.ok(model.parts.length<=24);
 assert.ok(model.parts.every(p=>p.shape==='box'&&p.p[2]+p.s[2]/2<.17&&Math.abs(p.p[0])+p.s[0]/2<=width/2));
});

test('the regional renderer shares lobbies and keeps track culling before mounting recovered geometry',()=>{
 const dir='../webapp/src/games/';
 const read=p=>readFileSync(new URL(dir+p,import.meta.url),'utf8');
 assert.match(read('tirana-expansion/WorldEnhancements.ts'),/new NeighbourhoodLayer\(\{\.\.\.options,/);
 const neighbourhood=read('tirana-neighbourhood/NeighbourhoodLayer.ts');
 assert.match(neighbourhood,/options,true,false,MARKET_FRONTAGE_WIDTHS/);
 assert.match(neighbourhood,/!options\.todiSparOwned\|\|s\.id!=='node\/6824084783'/);
 const layer=read('tirana-street-life/StreetLifeLayer.ts');
 assert.match(layer,/blocked\(s\.x,s\.z[^\n]+continue;\s+if\(type==='storefront'&&s\.id===BAR_WEST_ID&&\(this\.labelsOnly\|\|tradesOnly\)\)continue;\s+const regionalMarketWidth/);
 assert.match(layer,/this\.labelsOnly\?'?\(?\(?.*48\*24/);
});
