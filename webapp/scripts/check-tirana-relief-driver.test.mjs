import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {supportNormalAt} from '../src/games/tirana-east/vehicleSupport.mjs';
import {urbanReliefHeight} from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import {isRoadReliefCandidate} from '../src/games/tirana-east/urbanRoadRelief.mjs';
import * as legacy from '../src/games/tiranastreets/shared/driverView.mjs';
import * as november from '../src/games/tiranastreets-november/shared/driverView.mjs';

const close=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const car={model:'generic',x:0,z:0,heading:0};

test('below-datum and datum-crossing poses stay orthogonal and keep their tilt',()=>{
 for(const v of [legacy,november])for(const h of [-350,-.001,0,.001,80]){
  const sample=(x,z)=>h+.08*x-.15*z,n=supportNormalAt(0,0,sample),up=v.driverUp(car,sample),direction=v.driverDirection(car,0,0,sample);
  close(dot(n,up),1);close(dot(up,direction),0);close(dot(direction,direction),1);
  assert.ok(direction.y>.1);
  const reverse=v.driverDirection(car,Math.PI,0,sample);close(reverse.y,-direction.y);
  const eye=v.driverEye(car,sample),wheel=v.driverPoint(car,v.driverWheel(car),sample);
  const es=v.driverSocket(car),ws=v.driverWheel(car);
  close(Math.hypot(eye.x-wheel.x,eye.y-wheel.y,eye.z-wheel.z),Math.hypot(es.x-ws.x,es.y-ws.y,es.z-ws.z));
 }
});
test('default flat city pose and explicit constant replacement remain level',()=>{
 for(const v of [legacy,november]){
  assert.deepEqual(v.driverUp(car),{x:0,y:1,z:0});
  assert.deepEqual(v.driverUp(car,()=>-60),{x:0,y:1,z:0});
 }
 assert.equal(supportNormalAt(Infinity,0),null);
 assert.equal(supportNormalAt(0,0,()=>NaN),null);
});
test('both camera adapters keep identical cockpit poses on actual roads across the city',()=>{
 let samples=0,slopesBelowDatum=0;
 for(const r of WORLD.roads){
  if(!isRoadReliefCandidate(r))continue;
  const driver={...car,x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2,heading:Math.atan2(r.a[0]-r.b[0],r.a[1]-r.b[1])};
  const a=legacy.driverUp(driver,urbanReliefHeight),b=november.driverUp(driver,urbanReliefHeight);
  assert.deepEqual(a,b);close(dot(a,a),1);
  if(urbanReliefHeight(driver.x,driver.z)<0&&Math.hypot(a.x,a.z)>.01)slopesBelowDatum++;
  samples++;
 }
 assert.ok(samples>60_000&&slopesBelowDatum>10_000);
 console.log(JSON.stringify({samples,slopesBelowDatum}));
});
