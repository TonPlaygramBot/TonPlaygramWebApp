import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearPath, sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { clearDistrictView, leavesLane, toLocal, toWorld, walkCity } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { stepDistricts } from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { updateObstacles } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstacles.mjs';
import { toptaniIndex, toptaniRails } from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

const play=()=>begin(0,false,{...preset('free'),district:toptaniIndex});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const offset=({x,z,yaw},across,along,y=1)=>({
  x:x+across*Math.sin(yaw)+along*Math.cos(yaw),
  z:z+across*Math.cos(yaw)-along*Math.sin(yaw),y
});

test('both approaches stop a long foot or kart step and retain tangent travel in another district frame',()=>{
  const fromBashkia=p=>toLocal(toptaniIndex,toWorld(5,p));
  const toBashkia=p=>toLocal(5,toWorld(toptaniIndex,p));
  for (const rail of toptaniRails) for (const foot of [true,false]) for (const side of [1,-1]) {
    const start=toBashkia(offset(rail,side*2,0)), end=toBashkia(offset(rail,-side*2,.4));
    const stopped=fromBashkia(walkCity(5,start,end,true,foot));
    const expected=offset(rail,side*(foot ? .44 : .88),.4);
    close(stopped.x,expected.x);
    close(stopped.z,expected.z);
    assert.equal(clearDistrictView(5,start,end,.05,true),false);
  }
});

test('both compass lines, the outside ends and the Kalaja kerb remain open',()=>{
  const [left,,a,b]=toptaniRails;
  const promenade={x:(a.x+b.x)/2,z:(a.z+b.z)/2,yaw:a.yaw};
  for (const through of [{...left,x:0},{...left,x:-8},{...left,x:8},promenade]) {
    const start=offset(through,-2,0), end=offset(through,2,0);
    const moved=walkCity(toptaniIndex,start,end,true,false);
    close(moved.x,end.x);
    close(moved.z,end.z);
  }
  for (const z of [-51.1,-52.95]) assert.ok(leavesLane(toptaniIndex,{x:8.8,z},true));
  for (const z of [left.z-.44,left.z+.44]) {
    close(walkCity(toptaniIndex,{x:-6,z},{x:6,z},true).x,6);
  }
  const end=offset(left,-2,0);
  close(walkCity(toptaniIndex,offset(left,2,0),end,false).z,end.z);
});

test('metal intercepts low throws and contact probes, leaving the top and opening clear only where intended',()=>{
  const s={session:{mode:'free'},tour:{district:toptaniIndex}};
  const rail=toptaniRails[0], from=offset(rail,3,0), to=offset(rail,-3,0);
  const hit=sweep(s,from,to,.09);
  assert.equal(hit.material,'metal');
  assert.equal(hit.target,null);
  assert.equal(hit.vehicle,undefined);
  close(hit.z,rail.z+.19);
  close(hit.nz,-1);
  assert.equal(clearPath(s,to,from),false);
  assert.equal(sweep(s,{...from,y:1.2},{...to,y:1.2},.09),null);
  assert.equal(sweep(s,{...from,x:0},{...to,x:0},.09),null);
  assert.equal(sweep(s,{...from,y:2},{...to,y:.9},.09),null);
  s.session.mode='sandbox';
  assert.equal(sweep(s,from,to,.09),null);
  s.session.mode='free';
  s.tour.district=0;
  assert.equal(sweep(s,from,to,.09),null);
});

test('crowd separation cannot push Turi or a marcher across a rail, including on the remote clock',()=>{
  const s=play();
  const agents=s.session.crowd.agents;
  for (const a of agents) a.z=-14;
  const [behind,marcher,other]=agents.filter(a=>a.side>0).slice(-3);
  Object.assign(s.player,{x:-3.5,z:-44.2,vz:-4});
  Object.assign(behind,{x:-3.5,z:-43.84});
  Object.assign(marcher,{x:4.4,z:-44.2,vz:-3.5});
  Object.assign(other,{x:4.4,z:-43.84});
  step(s,{x:0,y:1},tick);
  close(s.player.z,-44.21);
  close(marcher.z,-44.21);
  assert.ok(walkOut(s,5));
  Object.assign(marcher,{x:4,z:-44.12,vz:-30});
  stepDistricts(s,.1);
  close(marcher.z,-44.21);
});

test('the Kalaja opening admits a throw to the cab and the bin warning uses a clear alternate site',()=>{
  const s=play();
  const from={x:7,z:-53,y:1};
  assert.equal(sweep(s,from,s.trucks[1],.09).vehicle,1);
  assert.equal(sweep(s,{x:7,z:-47},{x:13,z:-47},.09).material,'wall');
  updateObstacles(s,3.1);
  assert.ok(s.duel.obstacles.length);
  for (const bin of s.duel.obstacles) assert.ok(Math.abs(bin.z-toptaniRails[0].z)>1.4);
});
