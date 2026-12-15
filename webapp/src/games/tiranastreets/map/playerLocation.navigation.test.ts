// @vitest-environment node
import {expect,it} from 'vitest';
import {compassHeading,nearbyStreet,STREET_RANGE} from './playerLocation.mjs';

it('matches the north-up in-game arrow across octants and wrapped headings',()=>{
  const values=['N','NE','E','SE','S','SW','W','NW'];
  for(let i=0;i<8;i++){
    expect(compassHeading(-i*Math.PI/4)).toBe(values[i]);
    expect(compassHeading(2*Math.PI-i*Math.PI/4)).toBe(values[i]);
  }
  expect(compassHeading(NaN)).toBeUndefined();
});

it('reports distance to actual road segments, retaining a gap between disconnected pieces',()=>{
  const segment={name:'Main',a:[0,0],b:[20,0],w:4,walk:false};
  const next={...segment,a:[100,0],b:[120,0]};
  const other={...segment,name:'Side',a:[55,20],b:[65,20]};
  expect(nearbyStreet([segment,next,other],{x:60,z:1})).toEqual({name:'Side',distance:19});
  expect(nearbyStreet([segment],{x:23,z:4})?.distance).toBe(5);
  expect(nearbyStreet([segment],{x:10,z:STREET_RANGE+1})).toBeUndefined();
  expect(nearbyStreet([{...segment,b:[0,0]}],{x:0,z:0})).toBeUndefined();
});
