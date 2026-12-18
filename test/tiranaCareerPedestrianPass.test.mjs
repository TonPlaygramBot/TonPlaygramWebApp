import assert from 'node:assert/strict';
import test from 'node:test';
import {crowdNeighbors, crowdSteering} from '../webapp/src/games/tiranastreets-november/shared/crowdBehavior.mjs';
import {pedestrianIntent} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

const world={roads:[]};
const walker=(id,z,heading,target)=>({
  id,kind:'civilian',motion:'walk',health:100,panicUntil:0,x:0,z,heading,speed:1.29,
  path:[{x:0,z},{x:0,z:target}],pathIndex:1
});
const turn=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function encounter(mode,hz){
  const people=[walker('a',0,Math.PI,6),walker('f',2.5,0,-6)];
  const largeTurns=[0,0],steppedRight=new Set();
  let separation=Infinity,maxStep=0;
  for(let tick=0;tick<Math.round(hz*10/3);tick++){
    const time=tick/hz;
    const intents=people.map(n=>pedestrianIntent(n,{mode,elapsed:time,players:{}},[],people,world));
    for(let i=0;i<people.length;i++){
      const n=people[i],{goal,speed}=intents[i];
      const dx=goal.x-n.x,dz=goal.z-n.z,len=Math.hypot(dx,dz);
      assert.ok(speed>0&&len>0,'neither pedestrian stalls in a clear corridor');
      const heading=Math.atan2(-dx,-dz),step=Math.min(speed/hz,len);
      if(tick&&turn(heading,n.heading)>.15)largeTurns[i]++;
      n.x+=dx/len*step;n.z+=dz/len*step;n.heading=heading;n.speed=speed;
      if(n.x*(i?1:-1)>.15)steppedRight.add(n.id);
      maxStep=Math.max(maxStep,step);
    }
    const [a,b]=people;
    separation=Math.min(separation,Math.hypot(a.x-b.x,a.z-b.z));
  }
  return {largeTurns,separation,maxStep,passed:people[0].z-people[1].z,steppedRight:steppedRight.size};
}

test('ordinary Career walkers settle on their passing side instead of changing course repeatedly',()=>{
  for(const hz of [30,60]){
    const before=encounter(undefined,hz),after=encounter('solo',hz);
    console.log({hz,before,after});
    assert.ok(before.largeTurns[0]>3,'fixture reproduces abrupt steering changes');
    assert.ok(after.largeTurns[0]<=2&&after.largeTurns[1]<=2);
    assert.equal(after.steppedRight,2);
    assert.ok(after.separation>=.77&&after.separation>=before.separation);
    assert.ok(after.passed>4.9);
    assert.ok(after.maxStep<=1.3/hz+1e-8);
  }
});

test('settling is per actor, decays back to the original route and cannot survive rewind or a new goal',()=>{
  const a=walker('a',0,Math.PI,6),b=walker('f',.85,0,-6);
  const goal=a.path[1],near=crowdNeighbors(a,[b]),initial=Object.keys(a);
  const decide=(time,n=[],destination=goal)=>crowdSteering(a,destination,1.29,n,time);
  assert.ok(decide(1,near).goal.x<-.65);
  const first=decide(1.1),fading=decide(1.2);
  assert.ok(first.goal.x<fading.goal.x&&fading.goal.x<0);
  assert.ok(first.speed<fading.speed&&fading.speed<1.29);
  assert.equal(decide(1.29).goal,goal);
  assert.deepEqual(Object.keys(a),initial);

  decide(3,near);
  const other=walker('a',0,Math.PI,6); // same ID, new simulation instance
  assert.equal(crowdSteering(other,goal,1.29,[],3.01).goal,goal);
  assert.equal(decide(2).goal,goal);
  decide(4,near);
  const turnGoal={x:6,z:0};
  assert.equal(decide(4.001,[],turnGoal).goal,turnGoal);
});
