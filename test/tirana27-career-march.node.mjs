import test from 'node:test';
import assert from 'node:assert/strict';
import { CareerMarch } from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import { cityEvents, marchDistance, meters, streamedMarch } from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import { normalizeCity, resolveEvent } from '../webapp/src/games/tiranastreets-november/street-career/city/careerCity.mjs';
import { districts, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { arcadeGrip, inkGesture, novaFrame } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import { kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { mediaBay } from '../webapp/src/games/tiranastreets-november/revolucion/newsroom.mjs';
import { custodyBayFor, vanPose } from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import { toptaniIndex, toptaniRails } from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

const dt = 1/60;
const minute = 60_000;
const now = 7 * 12 * minute + minute;
const sites = districts.map((_, i) => cityEvents(now + i * 12 * minute).find(e => e.phase === 'riot'));

function visit(event = sites[0]) {
  const march = new CareerMarch(event, 30);
  const state = march.state;
  const position = Object.freeze({...toWorld(event.district, {x:0,z:-2}), health:82, inventory:['map']});
  const motion = {x:0, y:0, fast:false, yaw:districts[event.district].yaw, pitch:0};
  const advance = (steps = 1, point = position, firstPerson = true) => {
    for (let i = 0; i < steps; i++) march.play(dt,point,motion,firstPerson);
  };
  return {march, state, position, motion, advance, player:state.duel.player, session:state.session};
}

test('seven scheduled streets use the live Career position and camera without a second movement step', () => {
  assert.equal(new Set(sites.map(e => e.district)).size, 7);
  for (const site of sites) {
    const {march,state,position,motion,advance,player,session} = visit(site);
    const end = toWorld(site.district, {x:-4,z:-70});
    assert.equal(streamedMarch([site], end), site);
    assert.ok(Math.abs(marchDistance(site, end) - 4) < 1e-6);
    assert.equal(state.tour.district,site.district);
    assert.equal(session.mode,'free');
    assert.equal(march.select('ink'),false);
    assert.equal(march.hands(),undefined);
    march.input('fire',true);
    assert.equal(state.duel.commands.length,0);
    march.observe(dt,position,false);
    assert.equal(state.elapsed,0);
    for (let n=0;n<3;n++) march.observe(dt,position,true);
    assert.ok(session.crowd.tick > 0);
    assert.equal(session.rounds,0);
    assert.equal(player.health,100);
    assert.equal(march.owner,'');
    // On the outside of the media van. A standalone lane clamp would
    // teleport the player through the vehicle to x=6.14.
    const pavement = Object.freeze(toWorld(site.district,{x:10,z:-2}));
    assert.ok(march.join(pavement,motion.yaw,0));
    assert.equal(march.join(pavement,motion.yaw,0),false);
    motion.yaw += .28;
    motion.pitch = -.09;
    motion.y = 1;
    advance(1,pavement,false);
    assert.ok(meters(state.player,{x:10,z:-2}) < 1e-6);
    assert.ok(Math.abs(player.facing + .28) < 1e-6);
    assert.equal(player.pitch,motion.pitch);
    assert.equal(session.camera.kind,'follow');
    assert.equal(player.selected,'chalk');
    assert.equal(march.select('__proto__'),false);
    march.input('guard',true);
    advance(1,pavement);
    assert.equal(session.camera.kind,'first');
    assert.equal(session.guard,true);
    assert.ok(march.pace > 0 && march.pace < 1);
    assert.equal(march.hands(),undefined);
    march.leave();
    assert.equal(session.guard,false);
    assert.equal(march.hands(),undefined);
  }
});

test('gathering and recovery stay ambient, with a slower crowd tick far from the street', () => {
  const gathering = cityEvents(now-2*minute).find(e=>e.phase==='gathering');
  const recovery = cityEvents(now).find(e=>e.phase==='recovery');
  for (const event of [gathering,recovery]) {
    const {march,state,motion,session} = visit(event);
    const far = toWorld(event.district, {x:60,z:-2});
    assert.equal(march.join(march.target(),motion.yaw,0),false);
    for (let n=0;n<11;n++) march.observe(dt,far,false);
    assert.equal(state.elapsed,0);
    march.observe(dt,far,false);
    assert.ok(session.crowd.tick > 0);
    assert.equal(session.director.event,event.phase==='gathering' ? 'gather' : 'disperse');
    assert.equal(state.duel.shots.length,0);
    assert.equal(state.events.length,0);
  }
});

test('Career and the live kit use the same hands, one action and one ammo debit across leave/rejoin', () => {
  for (const kit of Object.keys(kits)) {
    const {march,state,position,motion,advance,player,session} = visit();
    const actor = session.crowd.agents[0], truck = state.trucks[0];
    assert.ok(march.join(position,motion.yaw,0));
    advance();
    assert.ok(march.select(kit));
    advance();
    const ammo = {...player.ammo};
    march.input('fire',true);
    march.input('fire',true);
    advance(8);
    assert.equal(player.action.kind,kit);
    assert.equal(player.action.phase,'wind');
    assert.deepEqual(player.ammo,ammo);
    const hands = march.hands();
    assert.deepEqual(hands.right,arcadeGrip(player));
    if (kit==='ink') assert.deepEqual(hands.left,inkGesture(player).anchor);
    else if (kit==='nova' || kit==='flare') {
      assert.equal(hands.left.glow,true);
      assert.ok(hands.left.lid>.98);
      assert.ok(hands.left.right<hands.right.right);
    } else assert.equal(hands.left,undefined);
    const id = player.action.id;
    march.input('fire',false);
    advance(21);
    assert.equal(player.action.id,id);
    assert.equal(player.action.spent,true);
    assert.equal(march.select('chalk'),false);
    assert.equal(march.hands().open,kit!=='pad' && kit!=='nova');
    if (kit==='nova') {
      const barrel=novaFrame(player), support=march.hands();
      for (const axis of ['right','height','forward'])
        assert.ok(Math.abs(support.left[axis]-support.right[axis]-.32*barrel[axis])<1e-6);
    } else if (kit==='flare') assert.equal(march.hands().left,undefined);
    if (kit!=='pad') {
      ammo[kit]--;
      assert.ok(state.duel.shots.some(shot=>shot.action.id===id && shot.kind===kit));
    }
    assert.deepEqual(player.ammo,ammo);
    march.leave();
    assert.equal(player.selected,null);
    assert.equal(player.action,null);
    for (const list of [state.hazards,state.duel.shots,state.duel.effects,state.duel.zones,state.events])
      assert.equal(list.length,0);
    march.observe(.2,position,false);
    assert.ok(march.join(position,motion.yaw,0));
    advance();
    assert.equal(player.selected,kit);
    assert.deepEqual(player.ammo,ammo);
    assert.equal(session.crowd.agents[0],actor);
    assert.equal(state.trucks[0],truck);
  }
});

test('Career and the live kit retain same-tick taps for the two festival props',()=>{
  for (const kit of ['flare','nova']) {
    const {march,position,motion,advance,player}=visit();
    assert.ok(march.join(position,motion.yaw,0));
    assert.ok(march.select(kit));
    advance();
    const stock=player.ammo[kit];
    march.input('fire',true);
    march.input('fire',false);
    advance(Math.ceil(kits[kit].wind/dt)-1);
    assert.equal(player.ammo[kit],stock);
    assert.ok(player.action.ignition>0);
    advance();
    assert.equal(player.ammo[kit],stock-1);
    assert.equal(player.action.spent,true);
  }
});

test('pause during wind-up releases the controls without a delayed shot or lost ammo', () => {
  const {march,state,position,motion,advance,player} = visit();
  march.join(position,motion.yaw,0);
  march.select('ink');
  march.input('fire',true);
  const before = {...player.ammo};
  advance(5);
  assert.equal(player.action.phase,'wind');
  march.input('action',true);
  march.input('guard',true);
  march.pause();
  assert.equal(player.action,null);
  assert.ok(!march.guard && !march.action && !march.tap && !march.fire);
  advance(40);
  assert.deepEqual(player.ammo,before);
  assert.equal(state.duel.shots.length,0);
});

test('rotated tanker, rescue and custody bays plus both Toptani approaches are solid in world coordinates', () => {
  for (const site of sites) {
    const {march,state} = visit(site);
    const i = site.district;
    const at = ({x,z,yaw}, side, depth) => toWorld(i,{
      x:x+Math.cos(yaw)*side+Math.sin(yaw)*depth,
      z:z-Math.sin(yaw)*side+Math.cos(yaw)*depth
    });
    for (const bay of [state.trucks[0],mediaBay,vanPose(state.duel.van,i),custodyBayFor(i)]) {
      const edge = (bay.halfWidth ?? 1.38) + .34;
      const stop = march.contact(at(bay,edge+.3,0),at(bay,edge-.1,.2));
      assert.ok(meters(stop,at(bay,edge,.2))<1e-6,site.name);
    }
    if (i===toptaniIndex) for (const rail of toptaniRails) {
      const stop = march.contact(at(rail,0,.75),at(rail,0,-.75));
      assert.ok(meters(stop,at(rail,0,.44))<1e-6);
    }
  }
});

test('two actual rallies settle each district once and preserve Career jobs, contacts and leagues on reload', () => {
  const city = normalizeCity({
    version:1, xp:75, trophies:2, job:{from:'piramida', to:'racing'}, contacts:{piramida:{met:true,trust:2}},
    news:['A delivery is ready'], leagues:{daily:{period:1,jobs:2,xp:75}}
  });
  const saved = structuredClone(city);
  for (const site of sites) {
    const {march,motion,advance,session} = visit(site);
    assert.ok(march.join(march.target(),motion.yaw,0));
    const first = march.target();
    for (let round=1;round<=2;round++) {
      advance(1,march.target()); // retarget after the previous objective
      const target = march.target();
      if (round===2) assert.ok(meters(target,first)>1);
      advance(1,target);
      assert.ok(session.near);
      march.input('action',true);
      march.input('action',false);
      for (let n=0;n<210 && session.rounds<round;n++) advance(1,target);
      assert.equal(session.rounds,round);
      assert.equal(march.owner,round===2 ? 'marchers' : '');
    }
    march.leave();
    assert.equal(march.join(march.target(),motion.yaw,0),false);
    const result = {...site,owner:march.owner};
    assert.ok(resolveEvent(city,result));
    assert.equal(resolveEvent(city,result),false);
    const restored = normalizeCity(JSON.parse(JSON.stringify(city)));
    const phase = cityEvents(site.until-minute,restored.last).find(e=>e.serial===site.serial).phase;
    assert.equal(phase,'recovery');
    assert.equal(restored.last.owner,'marchers');
    assert.ok(restored.news[0].includes(site.name));
    // Each of the seven results now survives alongside the previous ones.
    // Everything outside results, news and last must still match the save.
    saved.results[site.district] = {serial:site.serial,district:site.district,owner:'marchers'};
    assert.deepEqual(restored.last, saved.results[site.district]);
    assert.deepEqual({...restored,last:null,news:saved.news},saved);
  }
  assert.equal(city.news.length,sites.length+1);
});

test('a district strike reaches a real host surface once and never retains the host',()=>{
  for (const site of sites) {
    const {march,state,position,motion,player}=visit(site);
    const hits=[];
    const host={player:position,state:{cars:[],npcs:[]},cars:()=>[],
      combat:{streetImpact:(hit,kind,dir)=>hits.push({hit,kind,dir})},
      world:{cast(from,dir,length){
        const distance=length*.5;
        return {kind:'wall',objectId:'shelter:test',distance,
          normal:{x:-dir.x,y:-dir.y,z:-dir.z},
          point:{x:from.x+dir.x*distance,y:from.y+dir.y*distance,z:from.z+dir.z*distance}};
      }}};
    const step=()=>march.play(dt,position,motion,true,host);
    assert.ok(march.join(position,motion.yaw,0));
    step();
    assert.ok(march.select('staff'));
    step();
    assert.equal(player.selected,'staff');
    march.input('fire',true);
    step();
    march.input('fire',false);
    for(let i=0;i<65;i++) step();
    assert.equal(hits.length,1);
    assert.equal(hits[0].kind,'staff');
    assert.equal(hits[0].hit.objectId,'shelter:test');
    assert.ok(Math.hypot(hits[0].hit.point.x-position.x,hits[0].hit.point.z-position.z)<.6);
    assert.equal(state.duel.hostSweep,undefined);
    assert.equal(march.host,undefined);
    assert.equal(state.duel.last.cityContact,undefined);
    assert.equal(player.ammo.staff,1);
  }
});
