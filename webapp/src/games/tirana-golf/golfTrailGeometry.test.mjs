import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {buildGolfTrailGeometry} from './golfTrailGeometry.mjs';

test('scenery mesh drapes on both halves of each actual terrain cell',()=>{
 const terrain=new T.PlaneGeometry(24,24,8,8).rotateX(-Math.PI/2);
 const p=terrain.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,Math.sin(p.getX(i)*.23)*Math.cos(p.getZ(i)*.29)*5+(i%3)*.6);
 const paths=[[[-22,-14],[22,12],2.6,true],[[-10,11],[9,-2],6,false]];
 const road=buildGolfTrailGeometry(terrain,paths),positions=road.attributes.position;
 assert.ok(positions.count>12);
 const land=new T.Mesh(terrain),ray=new T.Raycaster(),up=new T.Vector3(0,-1,0);
 for(let i=0;i<positions.count;i+=3){
  const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(positions,i+j));
  const normal=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
  assert.ok(normal.y>0);
  for(const bary of [[.3,.3,.4],[.80,.1,.1],[.1,.80,.1],[.1,.1,.8]]){
   const mid=new T.Vector3().addScaledVector(v[0],bary[0]).addScaledVector(v[1],bary[1]).addScaledVector(v[2],bary[2]);
   ray.set(new T.Vector3(mid.x,40,mid.z),up);
   const support=ray.intersectObject(land)[0];
   assert.ok(support);
   assert.ok(Math.abs(mid.y-support.point.y-.022)<.00001);
  }
 }
 terrain.dispose();road.dispose();land.material.dispose();
});

test('zero-length, outside, and empty trails create no geometry',()=>{
 const land=new T.PlaneGeometry(4,4,1,1).rotateX(-Math.PI/2);
 for(const paths of [[],[[[0,0],[0,0],1,true]],[[[5,5],[8,8],1,true]]]){
  const road=buildGolfTrailGeometry(land,paths);
  assert.equal(road.attributes.position.count,0);road.dispose();
 }
 land.dispose();
});
