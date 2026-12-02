import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as shared} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {reviewedPetroFrontage,isReviewedOneWall} from '../webapp/src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
const stores=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES];
test('the same reviewed One window mounts once on Petro Nini in both worlds',()=>{
 const [site]=reviewedPetroFrontage(shared,stores);
 assert.equal(site.id,'node/11643279495');
 assert.equal(site.buildingId,'728217060');
 assert.deepEqual(reviewedPetroFrontage(streets,stores),[site]);
 assert.deepEqual(reviewedPetroFrontage(shared,[...stores,site]),[]);
 assert.deepEqual(reviewedPetroFrontage({...shared,roads:[]},stores),[]);
 assert.deepEqual(reviewedPetroFrontage({...shared,buildings:[]},stores),[]);
 const model=buildStreetModel(site,'storefront');
 assert.equal(model.signs.length,1);
 assert.equal(model.signs[0].text,'One');
 assert.equal(model.signs[0].plain,true);
 assert.ok(model.parts.some(p=>p.shape==='glass'));
 assert.ok(model.parts.every(p=>p.p[2]+p.s[2]/2<.18));
 assert.equal(site.terrace,false);
});

 test('One uses only the reviewed wall and its lettering clears the fascia',()=>{
 const [site]=reviewedPetroFrontage(shared,stores);
 const {parts,signs}=buildStreetModel(site,'storefront');
 const fascia=parts.find(p=>p.color===0x472b76);
 assert.ok(signs[0].p[2]>fascia.p[2]+fascia.s[2]/2);
 const a=[864.5,226.58],b=[872.55,225.75];
 assert.equal(isReviewedOneWall(site.buildingId,{a,b}),true);
 assert.equal(isReviewedOneWall(site.buildingId,{a,b:[874.17,239.55]}),false);
 assert.equal(isReviewedOneWall('other',{a,b}),false);
 });
