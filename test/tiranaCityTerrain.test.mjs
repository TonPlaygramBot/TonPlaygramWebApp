import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_GRID as g,cityAltitude,cityHeightField,streetGrade,gradeAcceleration } from '../webapp/src/games/tirana-east/cityTerrain.mjs';
import { streetToGeo,geoToStreet,urbanElevation } from '../webapp/src/games/tirana-east/urbanElevation.mjs';
import { driveVehicle } from '../webapp/src/games/tiranastreets-november/shared/vehicleDynamics.mjs';

test('city relief follows the source orientation and has no gaps across the playable city',()=>{
  const h=cityHeightField();
  assert.equal(h.length,g.nx*g.nz);
  assert.equal(h,cityHeightField());
  assert.ok(h.every(v=>v>40&&v<400));
  for(const [x,z] of [[0,0],[-5000,-3500],[3600,3100],[-5000,3100],[3600,-3500]]){
    const {latitude,longitude}=streetToGeo(x,z);
    const p=geoToStreet(latitude,longitude);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.0001);
    assert.ok(Math.abs(cityAltitude(x,z)-urbanElevation(x,z))<4);
  }
  assert.ok(Math.abs(cityAltitude(0,0)-109.5)<.5);
  assert.ok(cityAltitude(3380,2300)>cityAltitude(-4800,-3100)+50);
  assert.equal(cityAltitude(g.x-10,g.z-20),h[0]);
  assert.equal(cityAltitude(7000,7000),h.at(-1));
});

test('both halves of every rendered ground cell use the same diagonal as the CPU',()=>{
  const h=cityHeightField();
  for(let i=0;i<g.nx-1;i++)for(let j=0;j<g.nz-1;j++){
    const k=j*g.nx+i,x=g.x+i*g.step,z=g.z+j*g.step;
    const a=h[k],b=h[k+1],c=h[k+g.nx],d=h[k+g.nx+1];
    if(Math.abs(cityAltitude(x+3,z+6)-(.4*a+.2*b+.4*c))>1e-5||
       Math.abs(cityAltitude(x+9,z+12)-(.2*b+.4*c+.4*d))>1e-5||
       Math.abs(cityAltitude(x+7,z+8)-(7*b+8*c)/15)>1e-5)assert.fail('terrain seam at '+x+','+z);
  }
});

test('street vehicles coast slower uphill with no movement from parked spawns',()=>{
  let x,z;
  for(let i=200;i<3400;i+=30)if(streetGrade(i,1500,1,0)>.07){x=i;z=1500;break;}
  assert.ok(x);
  const up=gradeAcceleration(x,z,1,0,10);
  assert.ok(up<-.6);
  assert.equal(gradeAcceleration(x,z,-1,0,10),-up);
  assert.equal(gradeAcceleration(x,z,1,0,0),0);
  function coast(dir,speed=10,frames=1){
    const car={x,z,heading:-dir*Math.PI/2,speed,vx:speed*dir,vz:0};
    for(let i=0;i<frames;i++)driveVehicle(car,{x:0,y:0},.1/frames);
    return car;
  }
  assert.ok(coast(1).speed<coast(-1).speed);
  assert.ok(Math.abs(coast(1).speed-coast(1,10,6).speed)<1e-6);
  assert.equal(coast(-1,0).x,x);
  assert.equal(coast(1,0).speed,0);
});
