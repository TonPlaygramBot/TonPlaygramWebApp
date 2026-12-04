import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveNativeLandmarks} from '../webapp/src/games/tirana-landmarks/nativeLocations.mjs';
import {PYRAMID_SOUTH_STAIR,pyramidSouthStairHeight,pyramidStairTread,canEnterPyramidHall} from '../webapp/src/games/tirana-landmarks/pyramidPublicStair.mjs';

for(const game of ['tiranastreets','tiranastreets-november']) {
 test(`${game}: player ascends the public run, lands, and can descend to ground`, async ()=>{
  const {WORLD}=await import(`../webapp/src/games/${game}/shared/world.mjs`);
  const {StreetWorld}=await import(`../webapp/src/games/${game}/street-career/spatialCore.mjs`);
  const world=new StreetWorld();
  const a=resolveNativeLandmarks(WORLD).landmarks.find(item=>item.id==='pyramid');
  const local=(u,v,y=.08)=>({x:a.x+Math.cos(a.yaw)*u+Math.sin(a.yaw)*v,
    z:a.z-Math.sin(a.yaw)*u+Math.cos(a.yaw)*v,y});
  const follow=(p,v)=>{
   const q=local(0,v),y=p.y;
   world.move(p,q.x-p.x,q.z-p.z,1.78);
   assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.06,`blocked at ${v}`);
   assert.ok(Math.abs(p.y-y)<=.281,`abrupt step at ${v}`);
  };
  const visitor={...local(0,36),health:100},body={grounded:true,y:.08};
  assert.ok(canEnterPyramidHall(a,visitor,body));
  for(const flags of [{carId:'car'},{aircraftId:'air'},{arrest:{}},{health:0},{x:a.x+90}])
    assert.equal(canEnterPyramidHall(a,{...visitor,...flags},body),false);
  assert.equal(canEnterPyramidHall(a,visitor,{...body,y:18.92}),false);
  const p=local(0,59.2);
  for(let i=0;i<790;i++) follow(p,59.15-i*.07);
  assert.equal(world.surface(p.x,p.z),a.groundY+PYRAMID_SOUTH_STAIR.high);
  assert.ok(p.y>18.8&&world.clearance(p,1.78));
  for(let i=0;i<790;i++) follow(p,3.99+i*.07);
  assert.ok(Math.abs(p.y-.08)<.001);
  const middle=local(4,20);
  assert.equal(pyramidSouthStairHeight(a,middle.x,middle.z),undefined);
  assert.equal(world.clearance(middle,1.78),false);
  const tread=local(0,pyramidStairTread(33).z);
  assert.ok(pyramidSouthStairHeight(a,tread.x,tread.z)>5);
  assert.equal(world.clearance(tread,1.78),false,'stairs cannot bypass the shell from below');
 });
}
