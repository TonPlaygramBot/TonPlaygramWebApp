import assert from 'node:assert/strict';
import test from 'node:test';
import {cameraDistance, collide, lineOfSight, SPAWN, WORLD} from './engine.mjs';
import {citySites, shopObstacles} from './cityPopulation.mjs';

function checkRay(x,z,yaw,length,clear,distance,y=1.5) {
  const a={x,z},b={x:x+Math.sin(yaw)*length,z:z+Math.cos(yaw)*length};
  assert.equal(lineOfSight(a,b),clear);
  assert.equal(lineOfSight(b,a),clear);
  const camera=cameraDistance(x,z,y,yaw,length,0);
  assert.ok(Math.abs(camera-distance)<1e-7,`(${x}, ${z}) camera ${camera}, expected ${distance}`);
}

test('sight and camera distance retain courtyard holes, height and cell boundaries',()=>{
  // Inside the courtyard of relation/2347338, then beyond its inner wall.
  const x=-932.225,z=-220.49666666666667;
  checkRay(x,z,0,3,true,2.5);
  checkRay(x,z,0,40,false,6.411587802313349);
  checkRay(x,z,0,12,false,11.5,12);
  // An edge on the negative X axis, a crossing into the cell to its east,
  // and a ray starting exactly at a positive Z boundary.
  checkRay(-100,99.9,0,50,false,49.35637931034481);
  checkRay(-100.05,-99,1.5,50,true,49.5);
  checkRay(1,100,0,50,false,39.647058823529406);
});

test('placing the 24 stores after the first query updates local and crossing rays',()=>{
  assert.equal(shopObstacles().length,0);
  checkRay(5,197,Math.PI/2,9,true,8.5);
  const {shops}=citySites({world:WORLD,spawn:SPAWN,collide});
  assert.equal(shops.length,24);
  // At the midpoint of each store the inner side and rear walls are
  // 6.29 m away. The camera leaves another half metre of clearance.
  for(const {x,z} of shops){
    checkRay(x,z-4,Math.PI/2,9,false,5.79);
    checkRay(x,z-4,-Math.PI/2,9,false,5.79);
    checkRay(x,z-4,Math.PI,9,false,5.79);
    checkRay(x,z-4,Math.PI/2,9,false,8.5,12);
    checkRay(x,z-4,0,8,true,7.5);
  }
});
