import test from 'node:test';
import assert from 'node:assert/strict';
import {cityFacadeCharacter,districtFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {regionalWindowBayDimensions,windowBayDimensions,regionalWindowHeight,wallWindowProjection} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';

test('work through named older districts while applying shared anonymous regional styles',()=>{
 const profiles=NEIGHBOURHOOD.buildings.reduce((p,b)=>{
  const old=districtFacadeCharacter(b),next=cityFacadeCharacter(b);
  if(old){assert.equal(next,old);p.old++;}
  else if(next){p.new++;p.styles.add(next.id);}
  return p;
 },{old:0,new:0,styles:new Set()});
 assert.ok(profiles.old>=50);
 assert.ok(profiles.new>=2000);
 assert.ok(profiles.styles.size>=3);
});

test('diagonal/long walls keep their default close primitive ceiling while matching the far shader plan',()=>{
 const b={id:'anonymous',p:[[2000,2000],[2010,2000],[2010,2010],[2000,2010]],h:10,tags:{building:'apartments'}};
 const style=cityFacadeCharacter(b),rows=[{y:4.7,height:1.65},{y:7.9,height:1.65}];
 assert.equal(style?.id,'city-apartment');
 for(let length=.5;length<=150;length+=.25){
  const close=regionalWindowBayDimensions(length,style),old=windowBayDimensions(length);
  assert.ok(close.columns<=old.columns);
  const far=wallWindowProjection(b,rows,length,style,true);if(!far){assert.equal(close.columns,0);continue;}
  assert.equal(far.columns,close.columns);
  assert.equal(far.max,rows.length);
  assert.equal(far.size%256,Math.round(255*regionalWindowHeight(1.65,style)/far.spacing));
 }
 assert.equal(regionalWindowHeight(1.65,null),1.65);
 assert.deepEqual(regionalWindowBayDimensions(40,null),windowBayDimensions(40));
});
