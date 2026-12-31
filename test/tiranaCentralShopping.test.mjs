import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {buildStreetModel,districtFrontageStyle} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {centralTrim,centralStreets,drawBusMark} from '../webapp/src/games/tirana-street-life/centralShopfronts.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {boulevardStorefronts,LAGUNA_BOULEVARD_ID} from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import {windowPlan,shopTrim} from '../webapp/src/games/tirana-street-life/shopWindows.mjs';
import {reviewedRetailSites} from '../webapp/src/games/tirana-street-life/reviewedRetailSites.mjs';
import {counterTrim} from '../webapp/src/games/tirana-street-life/coffeeCounters.mjs';
import {businessDoor,careerWindowPlan} from '../webapp/src/games/tirana-street-life/businessDoor.mjs';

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

test('Abdi Toptani fittings follow the recessed door and keep the centre and handle clear only in Career',()=>{
 const bays=central.filter(s=>s.street==='Rruga Abdi Toptani');
 assert.deepEqual(bays.map(s=>s.id).sort(),['commercial-frontage/node/11455452384','node/5096960823','way/405351517']);
 for(const site of bays){
  const parts=buildStreetModel(site,'storefront').parts;
  const normal=centralTrim(site,parts);
  const career=centralTrim(site,parts,true);
  assert.deepEqual(normal,centralTrim(site,parts,false));
  assert.deepEqual(career.slice(0,normal.length),normal);
  assert.deepEqual(centralTrim(site,parts.filter(p=>!p.doorPull),true),normal);
  const door=parts.filter(p=>p.shape==='glass').at(-1);
  const handle=parts.find(p=>p.doorPull);
  const added=career.slice(normal.length);
  assert.equal(added.length,10);
  for(const part of added){
   const [x,y,z]=part.p,[w,h,d]=part.s;
   assert(valid(part)&&part.shape==='box');
   assert(Math.abs(x-door.p[0])+w/2<door.s[0]/2);
   assert(y+h/2<=door.p[1]+door.s[1]/2);
   assert(z-d/2>=door.p[2]+door.s[2]/2-1e-6);
   assert(z+d/2<(site.shallowMount ? .21 : .34));
   if(y-h/2<2.15){
    assert(Math.abs(x-door.p[0])-w/2>.45);
    assert((x-door.p[0])*(handle.p[0]-door.p[0])<0);
   }
  }
 }
 for(const site of central.filter(s=>!bays.includes(s))){
  const parts=buildStreetModel(site,'storefront').parts;
  assert.deepEqual(centralTrim(site,parts,true),centralTrim(site,parts));
 }
});

// Only the original awning arms and their trim rotate about X. Project both
// boxes onto both sets of local axes, allowing contact at the hinge mount.
function overlaps(fitting,part){
 const [x,y,z]=fitting.p.map((v,i)=>v-part.p[i]);
 const [w,h,d]=fitting.s,[bw,bh,bd]=part.s;
 if(2*Math.abs(x)+1e-6>=w+bw)return false;
 const c=Math.cos(part.pitch||0),s=Math.sin(part.pitch||0);
 return [[1,0],[0,1],[c,s],[-s,c]].every(([u,v])=>
   2*Math.abs(y*u+z*v)+1e-6<h*Math.abs(u)+d*Math.abs(v)+bh*Math.abs(c*u+s*v)+bd*Math.abs(c*v-s*u));
}

test('Career door hardware fits mapped Blloku bays, clear of existing glass, signs, pulls and awnings',()=>{
 const streets=new Map(['Rruga Sami Frashëri','Rruga Vaso Pasha','Rruga Pjetër Bogdani','Rruga Abdyl Frashëri'].map(k=>[k,0]));
 let paired=0,shallow=0;
 for(const site of reviewedRetailSites(shops)){
  if(!streets.has(site.street))continue;
  const {parts}=buildStreetModel(site,'storefront');
  const plan=careerWindowPlan(site,parts),portal=businessDoor(site,plan);
  assert.deepEqual(centralTrim(site,parts),[]);
  const hardware=centralTrim(site,parts,true);
  if(!hardware.length)continue;
  streets.set(site.street,streets.get(site.street)+1);
  const door=parts.filter(p=>p.shape==='glass').at(-1);
  const grips=parts.filter(p=>p.doorPull);
  if(grips.length===2)paired++;
  if(site.shallowMount)shallow++;
  assert(hardware.length<=10&&hardware.length>=9,site.id);
  assert.deepEqual(businessDoor(site,careerWindowPlan(site,parts)),portal);
  const occupied=[...parts,...(plan?shopTrim(site,plan,parts):[]),...(plan?.tile<=5?counterTrim(site,plan):[])];
  for(const p of hardware){
   const [x,y,z]=p.p,[w,h,d]=p.s;
   assert(valid(p)&&p.shape==='box',site.id);
   assert(Math.abs(x-door.p[0])+w/2<door.s[0]/2,site.id);
   assert(y+h/2<=door.p[1]+door.s[1]/2+1e-6,site.id);
   assert(z-d/2>=door.p[2]+door.s[2]/2-1e-6,site.id);
   assert(z+d/2<(site.shallowMount?.21:.34),site.id);
   if(y-h/2<2.15)assert(Math.abs(x-door.p[0])-w/2>door.s[0]*.29,site.id);
   assert(!occupied.some(other=>overlaps(p,other)),site.id);
   occupied.push(p);
  }
 }
 for(const [street,n] of streets)assert(n>=15,street);
 assert(paired>10&&shallow>20);
});

test('Career entrance pass requires the existing door and never dresses menu boards or estimated shops',()=>{
 const site=shops.find(s=>s.id==='node/3508550545');
 const {parts}=buildStreetModel(site,'storefront');
 assert(centralTrim(site,parts,true).length>0);
 for(const change of [{lowGallery:true},{wallPlaque:true},{visualStyle:'special'},{kind:'fast_food'},
   {buildingId:null},{facadeEntrance:true},{placementMatch:'estimated-adjacent-footprint'}])
  assert.deepEqual(centralTrim({...site,...change},parts,true),[]);
 assert.deepEqual(centralTrim(site,parts.filter(p=>!p.doorPull),true),[]);
 assert.deepEqual(centralTrim(site,parts.filter(p=>p.shape!=='glass'),true),[]);
});
