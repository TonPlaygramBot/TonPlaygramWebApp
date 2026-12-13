import assert from 'node:assert/strict';
import test from 'node:test';
import {civilianBuildingType,hasCivilianWindowBays,wallWindowProjection,windowVertex} from './wallWindows.mjs';

const neutral={pitch:3.95,maxGlass:1.46,halfHeight:.67};
const rows=[{y:1.7,height:1.65},{y:4.9,height:1.65}];
const b=(tags,h=6.4)=>({tags,h});
const projection=(building,width,regional=true)=>wallWindowProjection(building,rows,width,neutral,regional);

test('mapped residential parts get the same projection as apartments',()=>{
 assert.deepEqual(projection(b({'building:part':'apartments'}),8),projection(b({building:'apartments'}),8));
 assert.equal(civilianBuildingType({'building:part':'yes','building:levels':'8'}),'yes');
 assert.equal(civilianBuildingType({'building:part':'yes'}),'');
});
test('authored and non-civilian metadata is not overridden',()=>{
 for(const tags of [
  {building:'construction','building:part':'apartments'},
  {building:'roof','building:part':'apartments'},
  {construction:'yes','building:part':'apartments'},
  {historic:'yes','building:part':'apartments'},
  {military:'yes','building:part':'apartments'},
  {amenity:'school','building:part':'apartments'},
 ]) assert.equal(hasCivilianWindowBays(tags),false);
 assert.equal(projection({...b({building:'apartments'}),special:true},8),null);
});
test('single fallback bay only fits ordinary residential short faces',()=>{
 assert.equal(projection(b({building:'apartments'}),2.59),null);
 assert.equal(projection(b({building:'apartments'}),2.6).columns,1);
 assert.equal(projection(b({building:'apartments'}),2.6,false),null);
 assert.equal(projection(b({building:'retail'}),2.9),null);
 assert.equal(projection(b({building:'yes'},3.2),2.9),null);
 assert.equal(projection(b({building:'yes'},6.4),2.9).columns,1);
});
test('normal bays, center and ends keep their existing packed coordinates',()=>{
 const standard=projection(b({building:'apartments'}),8);
 assert.equal(standard.columns,2);
 assert.equal(standard.first,1.7);
 const narrow=projection(b({building:'apartments'}),2.6);
 assert.equal(windowVertex(narrow,0,1.7)[0],0);
 assert.equal(windowVertex(narrow,1,1.7)[0],Math.round(65535/24));
 const center=windowVertex(narrow,.5,1.7);
 assert.ok(Math.abs(center[0]*24/65535-.5)<.0002);
 assert.ok(Math.abs(center[1]*128/65535-2.5)<.001);
});

test('narrow upper-only returns may be painted without adding close geometry',()=>{
 const shell=b({building:'apartments'},10);
 const upper=[{y:4.7,height:1.65},{y:7.9,height:1.65}];
 assert.equal(wallWindowProjection(shell,upper,3.1,neutral,true),null);
 const painted=wallWindowProjection(shell,upper,3.1,neutral,true,true);
 assert.equal(painted.columns,1);
 assert.equal(painted.max,2);
 assert.equal(painted.first,4.7);
 assert.equal(wallWindowProjection(shell,upper,2.59,neutral,true,true),null);
});
