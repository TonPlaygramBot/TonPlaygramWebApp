import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WORLD as raceWorld} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as soloWorld} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {selectStreetKioskPilot} from '../webapp/src/games/tirana-city-source/streetKioskPilotPlacement.mjs';
import {kioskPilotArt} from '../webapp/src/games/tirana-city-source/streetKioskPilotArt.mjs';

const places=NEIGHBOURHOOD.places;
test('mapped blue kiosk plus side cooler fits both worlds outside lanes and pedestrian corridor',()=>{
 for(const w of [raceWorld,soloWorld]){
  const row=selectStreetKioskPilot(w,places);
  assert.equal(row?.id,'node/11137311492');
  assert.ok(row.kioskClearance.walk>=1.8&&row.coolerClearance.walk>=1.8);
  assert.ok(row.kioskClearance.street>.55&&row.coolerClearance.street>.55);
 }
});
test('all current race layouts are evaluated and intrusion fail-closes',()=>{
 assert.equal(TRACKS.length,20);
 for(const track of TRACKS)assert.ok(selectStreetKioskPilot(raceWorld,places,ribbonExclusion(track)),track.id);
 assert.equal(selectStreetKioskPilot(raceWorld,places,()=>true),null);
 const fake=ribbonExclusion({width:8,points:[{x:150,z:1131},{x:180,z:1131},{x:180,z:1141}]});
 assert.equal(selectStreetKioskPilot(raceWorld,places,fake),null);
});
test('missing or moved source and newly blocking scenery suppress both props',()=>{
 assert.equal(selectStreetKioskPilot(raceWorld,[]),null);
 assert.equal(selectStreetKioskPilot(raceWorld,[{id:'node/11137311492',tags:{shop:'kiosk'},point:[171,1131.18]}]),null);
 const w={...raceWorld,roads:[...raceWorld.roads,{a:[163,1134],b:[172,1134],w:3,walk:true}]};
 assert.equal(selectStreetKioskPilot(w,places),null);
 const blocked={...raceWorld,buildings:[...raceWorld.buildings,{p:[[165,1130],[169,1130],[169,1133],[165,1133]]}]};
 assert.equal(selectStreetKioskPilot(blocked,places),null);
});
test('all authored faces including canopy and handle lie inside reserved radii',()=>{
 const row=selectStreetKioskPilot(raceWorld,places);
 const art=kioskPilotArt(),kinds=new Set(art.map(p=>p.layer));
 assert.equal(kinds.size,3);
 assert.equal(art.filter(p=>p.layer==='glass').length,1);
 assert.ok(art.length<100);
 for(const p of art){
  const radius=row.radii[p.part==='cooler'?1:0];
  const dz=Math.abs(Math.sin(p.rx))*p.h/2+Math.abs(Math.cos(p.rx))*p.d/2;
  assert.ok(Math.hypot(Math.abs(p.x)+p.w/2,Math.abs(p.z)+dz)<radius,JSON.stringify(p));
 }
});
test('shared scene owns culling and disposal of the visual-only layer',()=>{
 const file=(f)=>readFileSync(new URL('../webapp/src/games/'+f,import.meta.url),'utf8');
 const common=file('tirana-expansion/WorldEnhancements.ts');
 assert.match(common,/new StreetKioskPilotLayer\(groundWorld,NEIGHBOURHOOD.places,raceRibbon\)/);
 assert.match(common,/this\.streetKioskPilot\.update\(viewer,battery\)/);
 assert.match(common,/this\.streetKiosks\.update\(viewer,battery\)/);
 assert.match(common,/this\.streetKiosks\.dispose\(\)/);
 assert.match(common,/this\.streetKioskPilot\.dispose\(\)/);
 assert.match(file('tiranastreets-november/renderer.ts'),/this\.cityDetails=attachEnhancements\(this\.scene/);
 assert.match(file('kartroyale/tiranaScenery.ts'),/new TiranaCityScene\(true, freeRoam\?undefined:track, true,nightBoulevard\)/);
});

test('Myslym Shyri variant clears both maps and every active circuit',()=>{
 for(const w of [raceWorld,soloWorld]){
  const row=selectStreetKioskPilot(w,places,undefined,'myslym-shyri');
  assert.equal(row?.id,'node/4538197459');
  assert.ok(row.kioskClearance.walk>=2.35&&row.coolerClearance.walk>=2.35);
  assert.ok(row.kioskClearance.street>.55&&row.coolerClearance.street>.55);
 }
 assert.equal(TRACKS.length,20);
 for(const track of TRACKS)assert.ok(selectStreetKioskPilot(raceWorld,places,ribbonExclusion(track),'myslym-shyri'),track.id);
 assert.equal(selectStreetKioskPilot(raceWorld,places,()=>true,'myslym-shyri'),null);
 assert.equal(selectStreetKioskPilot(raceWorld,places,undefined,'unknown'),null);
 assert.equal(selectStreetKioskPilot(raceWorld,places.filter(x=>x.id!=='node/4538197459'),undefined,'myslym-shyri'),null);
});
test('Myslym Shyri has independent closed frontage and bounded cooler',()=>{
 const row=selectStreetKioskPilot(raceWorld,places,undefined,'myslym-shyri');
 const old=kioskPilotArt(),chosen=kioskPilotArt('myslym-shyri');
 assert.ok(chosen.length>old.length&&chosen.length<120);
 assert.equal(chosen.filter(p=>p.layer==='glass').length,1);
 assert.deepEqual(chosen.filter(p=>p.part==='cooler'),old.filter(p=>p.part==='cooler'));
 for(const p of chosen){
  const radius=row.radii[p.part==='cooler'?1:0];
  const dz=Math.abs(Math.sin(p.rx))*p.h/2+Math.abs(Math.cos(p.rx))*p.d/2;
  assert.ok(Math.hypot(Math.abs(p.x)+p.w/2,Math.abs(p.z)+dz)<radius,JSON.stringify(p));
 }
});
test('Myslym Shyri second kiosk shares scene lifecycle without replacing Nënë Tereza',()=>{
 const source=readFileSync(new URL('../webapp/src/games/tirana-expansion/WorldEnhancements.ts',import.meta.url),'utf8');
 assert.match(source,/new StreetKioskPilotLayer\(groundWorld,NEIGHBOURHOOD.places,raceRibbon,'myslym-shyri'\)/);
 assert.match(source,/this\.myslymKiosk\.update\(viewer,battery\)/);
 assert.match(source,/this\.myslymKiosk\.dispose\(\)/);
});

import {BOOTH_PINS,BOOTH_RADIUS,boothClearance,mappedKiosks} from '../webapp/src/games/tirana-city-source/streetKioskPilotPlacement.mjs';
import {compactKioskArt} from '../webapp/src/games/tirana-city-source/streetKioskPilotArt.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';

test('compact kiosk set keeps both source worlds and every race ribbon clear',()=>{
 const selected=mappedKiosks(places);
 assert.equal(selected.length,30);
 assert.deepEqual(selected,BOOTH_PINS);
 const blocked=TRACKS.map(t=>ribbonExclusion(t));
 for(const site of selected){
  for(const world of [raceWorld,soloWorld]){
   const clearance=boothClearance(site,world);
   assert.ok(clearance&&clearance.street>=.55&&clearance.walk>=1.3,site.id);
  }
  assert.ok(!blocked.some(check=>check(site.x,site.z,BOOTH_RADIUS)),site.id);
  assert.ok(!CANOPY_TREES.some(p=>Math.hypot(p.x-site.x,p.z-site.z)<2.5),site.id);
  assert.ok(!STREET_LIFE.stops.some(p=>Math.hypot(p.x-site.x,p.z-site.z)<4),site.id);
  assert.ok(selected.filter(p=>Math.hypot(p.x-site.x,p.z-site.z)<=220).length<=4);
 }
 assert.equal(mappedKiosks(places,()=>true).length,0);
 const [{id}]=selected;
 assert.equal(mappedKiosks([{id,point:[0,0],tags:{shop:'kiosk'}}]).length,0);
});

test('compact booth trim, stock and pitched canopy stay within the placement envelope',()=>{
 for(const {id} of BOOTH_PINS){
  const art=compactKioskArt(id);
  assert.ok(art.length<=128);
  for(const key of ['glass','light'])assert.equal(art.filter(p=>p.layer===key).length,1);
  for(const p of art){
   const dz=Math.abs(Math.sin(p.rx))*p.h/2+Math.abs(Math.cos(p.rx))*p.d/2;
   assert.ok(Math.hypot(Math.abs(p.x)+p.w/2,Math.abs(p.z)+dz)<BOOTH_RADIUS,JSON.stringify(p));
  }
 }
});
