import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES as sites} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';

test('detailed commercial frontages fit the shared city instance and pavement budget',()=>{
 assert.ok(sites.length>=989);
 const anchors=new Set(['node/4603856736','node/6841408107','node/3217843766','way/331538179']);
 for(const site of sites){
  const m=buildStreetModel(site,'storefront');
  assert.equal(m.signs.length,1,site.id);
  assert.equal(m.signs[0].text,site.name,site.id);
  assert.deepEqual([m.x,m.z,m.yaw],[site.x,site.z,site.yaw]);
  assert(m.parts.length<=70,site.id);
  for(const part of m.parts){
   assert(part.s.every(value=>Number.isFinite(value)&&value>0),site.id);
   assert(part.p[2]+part.s[2]/2<.42,site.id);
   assert(Math.abs(part.p[0])+part.s[0]/2<=site.width/2+.10,site.id);
  }
  anchors.delete(site.source.split('openstreetmap.org/')[1]);
 }
 assert.equal(anchors.size,0);
});

test('fixtures distinguish trades without inventing signs, using more render buckets or blocking the wash portal',()=>{
 const example=(kind)=>sites.find(s=>s.kind===kind);
 const parts=(k)=>buildStreetModel(example(k),'storefront').parts;
 assert(parts('photo').some(p=>p.color===0xb6cec4));
 assert(parts('restaurant').some(p=>p.color===0x826451));
 assert(parts('bakery').some(p=>p.color===0xbba06d));
 assert.equal(parts('car_wash').filter(p=>p.color===0x717b77).length,7);
 assert(parts('car_wash').every(p=>p.p[1]<.05||Math.abs(p.p[0])>1||p.p[1]>1.9));
 const kinds=['photo','restaurant','bakery','car_wash','kiosk','car_repair','pharmacy'];
 assert(kinds.every(k=>parts(k).every(p=>['box','glass','cylinder'].includes(p.shape))));
});
