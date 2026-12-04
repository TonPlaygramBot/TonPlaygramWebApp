import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STREET_SOURCE} from '../webapp/src/games/tirana-street-life/streetSourceData.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {KIOSK_LIMITS,kioskReviewRows,municipalKioskParts} from '../webapp/src/games/tirana-city-source/publicKioskKit.mjs';

test('retains an audit inventory, not automatically spawnable kiosks',()=>{
 const rows=kioskReviewRows(STREET_SOURCE.places,NEIGHBOURHOOD.places);
 assert.ok(rows.length>100);
 assert.equal(rows.length,new Set(rows.map(r=>r.id)).size);
 const newspaper=rows.find(r=>r.id==='node/11129833538');
 assert.equal(newspaper.name,'Shtypi Periodik');
 assert.ok(newspaper.point);
 assert.ok(rows.every(r=>r.state==='unreviewed'&&!Object.hasOwn(r,'yaw')));
 assert.equal(rows.filter(r=>r.id==='way/418943099'&&r.name==='EcoParking').length,1);
});

test('original open and shuttered kits fit the published trade kiosk envelope',()=>{
 for(const closed of [true,false]){
  const p=municipalKioskParts({closed}),plinth=p[0],roof=p.reduce((large,part)=>part.w>large.w?part:large);
  assert.ok(plinth.w<=KIOSK_LIMITS.width&&plinth.d<=KIOSK_LIMITS.depth);
  assert.ok((roof.w-plinth.w)/2<=KIOSK_LIMITS.eave&&(roof.d-plinth.d)/2<=KIOSK_LIMITS.eave);
  assert.ok(p.every(b=>b.w>0&&b.d>0&&b.h>0&&b.y-b.h/2>=0));
  assert.equal(p.some(b=>b.emit),!closed);
  assert.ok(p.length>15&&p.length<35);
 }
});
