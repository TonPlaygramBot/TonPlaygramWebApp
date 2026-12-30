// @vitest-environment node
import {expect,it} from 'vitest';
import {nearbyIndex} from './StreetDetailLayer';

it('keeps visible signs and markings in exact distance and source order across repeated pans',()=>{
  const points=[{x:1,z:0},{x:-1,z:0},{x:0,z:-1},{x:0,z:1},{x:-64,z:-64}];
  const rows=[...points,points[1],...Array.from({length:3500},(_,i)=>({
    x:i%120-60,z:Math.floor(i/120)-20
  }))];
  const near=nearbyIndex(rows);
  const first=near({x:0,z:0},1.01,3);
  for(const [x,z,r,limit] of [[0,0,1,40],[0,0,1.01,6],[-64,-64,100,400],
    [10,-8,220,1200],[2,7,220,0],[1024,1024,100,12],[0,0,64,24]]){
    const d=(p:typeof points[number])=>(p.x-x)**2+(p.z-z)**2;
    const expected=rows.filter(p=>d(p)<r*r).sort((a,b)=>d(a)-d(b)).slice(0,limit);
    const actual=near({x,z},r,limit);
    expect(actual.length).toBe(expected.length);
    expect(actual.every((p,i)=>p===expected[i])).toBe(true);
  }
  // The generated grid includes the origin itself, ahead of the three tied rows.
  expect(first).toEqual([{x:0,z:0},points[0],points[1]]);
});
