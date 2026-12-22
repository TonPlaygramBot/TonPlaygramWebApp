import {expect,test} from 'vitest';
import {resolveAirHockeyRails} from './collisions';

const rink={w:40,h:80,goalW:12},r=1;
function before(position:{x:number;z:number},velocity:{x:number;z:number}){
 const side=rink.w/2-r,end=rink.h/2-r;let bounced=false;
 if(Math.abs(position.x)>side){const direction=Math.sign(position.x);position.x=direction*side;velocity.x=-direction*Math.abs(velocity.x);bounced=true;}
 if(Math.abs(position.z)>end){
  if(Math.abs(position.x)<=rink.goalW/2-r)return position.z<0?'north-goal':'south-goal';
  const direction=Math.sign(position.z);position.z=direction*end;velocity.z=-direction*Math.abs(velocity.z);bounced=true;
 }
 return bounced?'rail':null;
}
test('only existing goal-mouth shoulder bounces emit the post cue, mirrored on both ends',()=>{
 for(const side of [-1,1])for(const end of [-1,1]){
  for(const x of [5,5.01,6,6.99,7,7.01,12,20]){
   const p={x:side*x,z:end*39.01},v={x:side,z:end};
   const actual=resolveAirHockeyRails(p,v,rink,r);
   expect(actual).toBe(x<=5?(end<0?'north-goal':'south-goal'):x<7?'post':'rail');
   if(x>5){expect(p.z).toBe(end*39);expect(v.z).toBe(-end);}
  }
 }
 expect(resolveAirHockeyRails({x:19.1,z:0},{x:1,z:1},rink,r)).toBe('rail');
 expect(resolveAirHockeyRails({x:6,z:39},{x:1,z:1},rink,r)).toBeNull();
});
test('post labels preserve the old rail physics and scoring in 20000 matched contacts',()=>{
 let seed=123;const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
 let post=0;
 for(let i=0;i<20000;i++){
  const a={x:(random()-.5)*50,z:(random()-.5)*90},b={...a},u={x:random()-.5,z:random()-.5},v={...u};
  const old=before(a,u),actual=resolveAirHockeyRails(b,v,rink,r);
  if(actual==='post')post++;
  expect(actual==='post'?'rail':actual).toBe(old);expect(b).toEqual(a);expect(v).toEqual(u);
 }
 expect(post).toBeGreaterThan(0);
});
