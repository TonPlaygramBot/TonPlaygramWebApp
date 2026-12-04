import assert from 'node:assert/strict';
import {STREET_LIFE} from '../src/games/tirana-street-life/streetLifeData.mjs';
import {buildStreetModel} from '../src/games/tirana-street-life/streetModels.mjs';
import {applyNorthCenterRetailFinish,NORTH_CENTER_RETAIL_FINISH} from '../src/games/tirana-street-life/northCenterRetailFinish.mjs';

for(const candidate of NORTH_CENTER_RETAIL_FINISH){
 const site=STREET_LIFE.storefronts.find(s=>s.id===candidate.id);
 assert.ok(site,candidate.id);
 const model=buildStreetModel(site,'storefront'),before=JSON.stringify(model);
 const edited=applyNorthCenterRetailFinish(site,model);
 assert.notEqual(edited,model);
 assert.equal(JSON.stringify(model),before);
 assert.equal(edited.parts.length,model.parts.length+2);
 assert.equal(edited.signs.length,model.signs.length);
 assert.equal(edited.signs.filter(s=>s.plain).length,1);
 assert.ok(edited.signs.find(s=>s.plain).text===candidate.label);
 assert.ok(edited.parts.slice(-2).every(p=>p.p[2]+p.s[2]/2<=.218&&p.s[0]<=site.width));
 for (const updated of [{buildingId:'incorrect'},{x:700},{name:'Former identity'},{facadeEntrance:true},{shallowMount:true},{visualStyle:'bespoke'}])
   assert.equal(applyNorthCenterRetailFinish({...site,...updated},model),model);
 const noExistingPanel={...model,parts:[]};
 assert.equal(applyNorthCenterRetailFinish(site,noExistingPanel),noExistingPanel);
 console.log(`${candidate.label}: original fascia/panel trim within existing envelope`);
}
