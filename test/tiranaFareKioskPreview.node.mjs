import assert from 'node:assert/strict';
import {test} from 'node:test';
import {charcoalFareKioskParts,KIOSK_LIMITS,municipalKioskParts} from '../webapp/src/games/tirana-city-source/publicKioskKit.mjs';
import {createMunicipalKioskPreview} from '../webapp/src/games/tirana-city-source/publicKioskPreview.mjs';

test('fare booth has an authored distinct footprint and a short side service zone',()=>{
 const p=charcoalFareKioskParts(),roof=p.find(b=>b.w===3.10&&b.d===2.24);
 assert.notDeepEqual(p,municipalKioskParts());
 assert.equal(p[0].w,2.50);assert.equal(p[0].d,1.64);
 assert.ok((roof.w-p[0].w)/2<KIOSK_LIMITS.eave&&(roof.d-p[0].d)/2<KIOSK_LIMITS.eave);
 assert.ok(p.some(b=>b.x>1.2&&b.emit&&Math.abs(b.z)<.05));
 for(const part of p) assert.ok(part.w>0&&part.h>0&&part.d>0&&part.y-part.h/2>=0);
});

test('closed fare panel has a nonemissive shutter; default trade art is unchanged',()=>{
 const closed=charcoalFareKioskParts({closed:true});
 assert.equal(closed.filter(p=>p.w===.022&&p.x>1.2).length,11);
 assert.equal(closed.filter(p=>p.emit).length,0);
 for(const [opts,n] of [[undefined,municipalKioskParts().length],[{variant:'charcoal-fare',closed:true},closed.length],[{variant:'charcoal-fare'},charcoalFareKioskParts().length]]){
  const fixture=createMunicipalKioskPreview(opts);
  assert.equal(fixture.root.children.reduce((count,mesh)=>count+mesh.count,0),n);
  assert.equal(fixture.root.children.length,opts?.closed?1:2);
  assert.ok(fixture.root.children.every(mesh=>mesh.boundingSphere.radius>0));
  fixture.dispose();fixture.dispose();
  assert.equal(fixture.root.children.length,0);
 }
});
