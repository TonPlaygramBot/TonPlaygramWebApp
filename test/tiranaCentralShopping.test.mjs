import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {buildStreetModel,districtFrontageStyle} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {centralTrim,centralStreets,drawBusMark} from '../webapp/src/games/tirana-street-life/centralShopfronts.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {boulevardStorefronts,LAGUNA_BOULEVARD_ID} from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import {windowPlan} from '../webapp/src/games/tirana-street-life/shopWindows.mjs';

const shops=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const central=shops.filter(s=>centralStreets.has(s.street));
const valid=p=>p.p.every(Number.isFinite)&&p.s.every(x=>Number.isFinite(x)&&x>0);

test('central routes retain mapped bays and use a bounded set of instanced close details',()=>{
 const styles=new Map();
 for(const site of central){
  const model=buildStreetModel(site,'storefront'),style=districtFrontageStyle(site);
  assert.equal(style,centralStreets.get(site.street));
  styles.set(style,(styles.get(style)??0)+1);
  const details=centralTrim(site,model.parts);
  assert(details.length>0&&details.length<=14,site.name);
  assert.deepEqual(details,centralTrim(site,model.parts));
  assert.deepEqual([model.x,model.z,model.yaw],[site.x,site.z,site.yaw]);
  const shade=model.parts.find(p=>p.pitch===.12);
  for(const p of details){
   assert(valid(p)&&p.shape==='box',site.name);
   assert(Math.abs(p.p[0])+p.s[0]/2<=site.width/2,site.name);
   assert(p.p[1]+p.s[1]/2<3.45,site.name);
   if(p.pitch)assert.equal(p.pitch,shade?.pitch);
   const depth=shade ? shade.p[2]+shade.s[2]/2+.03 : site.shallowMount ? .21 : .34;
   assert(p.p[2]+p.s[2]/2<depth,site.name);
  }
 }
 assert.deepEqual(Object.fromEntries(styles),{villas:10,market:17,promenade:8,bush:8,castle:5});
});

test('only the existing awning receives canvas stripes, and special entrances stay untouched',()=>{
 const site=central.find(s=>s.name==='Zgara Te Pazari');
 const {parts}=buildStreetModel(site,'storefront');
 assert.equal(centralTrim(site,parts).filter(p=>p.pitch).length,5);
 for(const patch of [{placementMatch:'estimated-adjacent-footprint'},{visualStyle:'authored'},{facadeEntrance:true},{buildingId:null},{width:1.8},{street:null}]){
  assert.deepEqual(centralTrim({...site,...patch},parts),[]);
 }
 assert.deepEqual(centralTrim(site,[]),[]);
});

test('Laguna reuses two existing openings and keeps the service fittings off the entry',()=>{
 const site=shops.find(s=>s.id===LAGUNA_BOULEVARD_ID);
 const {parts}=buildStreetModel(site,'storefront');
 const plan=windowPlan(site,parts,{tile:5,flip:false});
 assert.equal(plan.panes.length,2);
 assert.equal(plan.tile,5);
 const door=plan.panes.at(-1);
 const slats=parts.filter(p=>[0x513d31,0x594136].includes(p.color));
 assert.equal(slats.length,11);
 assert(slats.every(p=>p.p[0]+p.s[0]/2<door.x-door.w/2));
 assert(parts.length<45&&parts.every(valid));
 assert.equal(parts.filter(p=>p.awningGlow).length,1);
});

test('existing bus stops keep their names and source furniture, with light strips only under shelter roofs',()=>{
 for(const stop of STREET_LIFE.stops){
  const {parts,signs}=buildStreetModel(stop,'stop');
  assert.equal(signs.filter(s=>s.busMark).length,1);
  assert.equal(parts.filter(p=>p.awningGlow).length,stop.shelter?2:0);
  assert.equal(parts.filter(p=>p.shape==='glass').length,stop.shelter?3:0);
  assert(parts.every(valid)&&parts.length<=70);
  const nameplates=signs.filter(s=>s.text===stop.name);
  assert.equal(nameplates.length,stop.shelter?2:1);
  if(stop.shelter){
   const header=nameplates.at(-1);
   assert(header.p[0]+header.s[0]/2<-.29,'stop post obscures header');
  }
 }
 const rects=[],ctx={fillRect:(...args)=>rects.push(args),save(){},translate(){},scale(){},fillText(){},restore(){}};
 drawBusMark(ctx,256,48,'#21578a','#ffffee');
 assert(rects.length>6&&rects.every(([x,y,w,h])=>x>=256&&y>=48&&x+w<512&&y+h<96));
});

test('castle louvers clear the door and shutter, with the same near-detail budget',()=>{
 const court=central.filter(site=>site.street==='Kalaja e Tiranës');
 assert.deepEqual(court.map(s=>s.name).sort(),['Ceren Ismet Shehu','Gzona','La Gioia','Lezet','Son Juice Shop']);
 for(const site of court){
  const {parts}=buildStreetModel(site,'storefront');
  const [window,entry]=windowPlan(site,parts).panes;
  const detail=centralTrim(site,parts);
  const slats=detail.filter(p=>p.s[1]===.043);
  assert.equal(slats.length,6);
  assert.equal(detail.length,14);
  for(const [i,p] of slats.entries()){
   assert(Math.abs(p.p[0]-window.x)+p.s[0]/2<window.w/2);
   assert(p.p[2]-p.s[2]/2>window.z);
   assert(p.p[1]+p.s[1]/2<2.598);
   if(i)assert(p.p[1]-slats[i-1].p[1]>p.s[1]);
  }
  for(const p of detail.filter(t=>t.p[1]<2.7))
   assert(Math.abs(p.p[0]-entry.x)>(p.s[0]+entry.w)/2);
 }
});

test('Murat Toptani mullions keep the centre of each display clear and stop before the shutter',()=>{
 const promenade=central.filter(site=>site.street==='Shëtitorja Murat Toptani');
 assert.equal(promenade.length,3);
 for(const site of promenade){
  const {parts}=buildStreetModel(site,'storefront');
  const [display]=windowPlan(site,parts).panes;
  const stiles=centralTrim(site,parts).filter(p=>p.s[1]===2.27);
  assert.equal(stiles.length,2);
  for(const p of stiles){
   const delta=Math.abs(p.p[0]-display.x);
   assert(delta-p.s[0]/2>display.w*.21&&delta+p.s[0]/2<display.w/2);
   assert(p.p[1]+p.s[1]/2<2.598);
   assert(p.p[2]-p.s[2]/2>display.z);
  }
 }
});
