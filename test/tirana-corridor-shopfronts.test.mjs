import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildStreetModel,districtFrontageStyle} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
const cases={
 'Rruga e Durrësit':'westCorridor','Rruga e Kavajës':'westCorridor',
 'Bulevardi Zogu i Parë':'northCorridor','Rruga Mine Peza':'northCorridor','Rruga Bardhyl':'northCorridor',
 'Rruga e Elbasanit':'eastCorridor','Rruga Ali Demi':'eastCorridor','Rruga Todi Shkurti':'eastCorridor'
};
test('known commercial façades in eight principal corridors keep their anchor and shop name',()=>{
 for(const [street,style] of Object.entries(cases)){
  const s={id:'mapped-example',buildingId:'host',name:'Dyqani',kind:'bakery',x:1,z:2,yaw:.2,width:4.5,street};
  assert.equal(districtFrontageStyle(s),style);
  const unknown={...s,street:''};
  const placed=buildStreetModel(s,'storefront'),plain=buildStreetModel(unknown,'storefront');
  assert.notDeepEqual(placed.parts,plain.parts);
  const arterial=arterialFrontageModel(s),base=arterialFrontageModel(unknown);
  assert.ok(arterial.parts.length>base.parts.length);
  assert.ok(arterial.parts.every(part=>part.p[2]+part.s[2]/2<=.17));
  assert.deepEqual([arterial.x,arterial.z,arterial.yaw],[1,2,.2]);
  assert.equal(arterial.signs[0].text,s.name);
  assert.equal(districtFrontageStyle({...s,visualStyle:'local-photo'}),null);
  assert.equal(districtFrontageStyle({...s,placementMatch:'estimated-adjacent-footprint'}),null);
 }
});
