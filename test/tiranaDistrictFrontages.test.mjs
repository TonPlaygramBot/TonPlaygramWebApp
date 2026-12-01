import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {buildStreetModel, districtFrontageStyle} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
const all=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES];
const anchor=[
 ['commercial-frontage/node/5778931853','petro'],
 ['node/6898137785','lana'],
 ['node/4602186248','blloku'],
 ['node/3710399426','myslym']
];

test('a mapped tenant anchors each authored corridor treatment',()=>{
 const totals=new Map();
 for(const s of all){
  const style=districtFrontageStyle(s);
  if(style)totals.set(style,(totals.get(style)??0)+1);
 }
 for(const [id,style] of anchor){
  const site=all.find(s=>s.id===id);
  assert(site,id);
  assert.equal(districtFrontageStyle(site),style);
  assert((totals.get(style)??0)>=3,style);
 }
 const [[id]]=anchor;
 const sample=all.find(s=>s.id===id);
 for(const patch of [{placementMatch:'estimated-adjacent-footprint'},{visualStyle:'authored'},{facadeEntrance:true},{buildingId:null},{width:2.4},{street:null}]){
  assert.equal(districtFrontageStyle({...sample,...patch}),null);
 }
});
test('corridor trims do not change the host, sign, origin, other render passes, or envelope',()=>{
 for(const site of all){
  if(!districtFrontageStyle(site))continue;
  const outside={...site,street:null};
  const before=buildStreetModel(outside,'storefront');
  const after=buildStreetModel(site,'storefront');
  if(after.parts.length===before.parts.length)continue; // bespoke model types
  assert.equal(after.id,before.id,site.id);
  assert.deepEqual([after.x,after.z,after.yaw,after.signs],[before.x,before.z,before.yaw,before.signs],site.id);
  assert.deepEqual(buildStreetModel(site,'store-detail'),buildStreetModel(outside,'store-detail'),site.id);
  assert(after.parts.length-before.parts.length>=2&&after.parts.length-before.parts.length<=4,site.id);
  const bounds=parts=>{
   const range=(axis,sign)=>Math.max(...parts.map(p=>sign*p.p[axis]+p.s[axis]/2));
   return [range(0,-1),range(0,1),range(1,-1),range(1,1),range(2,-1),range(2,1)];
  };
  assert(bounds(after.parts).every((x,i)=>x<=bounds(before.parts)[i]+1e-8),site.id);
  assert(after.parts.every(p=>before.parts.some(b=>p.shape===b.shape)),site.id);
 }
});
