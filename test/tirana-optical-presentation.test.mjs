import {test} from 'node:test';
import assert from 'node:assert/strict';
import {streetOpticalView} from '../webapp/src/games/tiranastreets-november/street-career/streetOpticalView.mjs';
const b={aim:true,wall:1.1};
const p={weapon:'ar15Attack',health:100};
test('native and equipped virtual scopes select one display mode with UI magnification',()=>{
 assert.deepEqual(streetOpticalView(p,b),{mode:'scope',zoom:3,hideHeldProp:true});
 assert.equal(streetOpticalView({...p,inventory:{scope4x:1}},b).zoom,4);
 assert.equal(streetOpticalView({...p,weapon:'awpSniperAttack'},b).zoom,6);
 assert.deepEqual(streetOpticalView({...p,weapon:'makarovAttack',inventory:{scope4x:1}},b),{mode:'iron',zoom:1,hideHeldProp:false});
});
test('scope clears during interruptions, stays off tools, and returns after aiming is available',()=>{
 for(const body of [{...b,aim:false},{...b,wall:.68},{...b,action:{kind:'reload'}}])assert.equal(streetOpticalView(p,body).mode,'none');
 for(const weapon of ['polyMolotov01Attack','egg','c4Charge','punch','scope4x','not-a-known-item'])assert.equal(streetOpticalView({...p,weapon},b).mode,'none');
 assert.equal(streetOpticalView(p,b,undefined,true).mode,'none');
 assert.equal(streetOpticalView(p,b,{binoculars:true}).mode,'binoculars');
 assert.equal(streetOpticalView(p,b).mode,'scope');
});
