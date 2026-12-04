import test from 'node:test';
import assert from 'node:assert/strict';
import {ALI_DEMI_ASTIR_NORTH as race} from '../webapp/src/games/kartroyale/destinationRaceRoutes.mjs';
import {OFFLINE_DESTINATION_GATES as gates,startOfflineDestination as start,advanceOfflineDestination as step}
  from '../webapp/src/games/kartroyale/destinationRaceProgress.mjs';

function follow(state,points) {
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2));
    let prev=a;
    for(let j=1;j<=n;j++){
      const next=j===n?b:a.map((x,k)=>x+(b[k]-x)*j/n);
      state=step(state,prev,next);prev=next;
    }
  }
  return state;
}
function indexAt(route,x,z) {
  const index=route.points.findIndex(p=>p[0]===x&&p[1]===z);
  assert.ok(index>=0);return index;
}
const [a,b]=race.routes;
for(const [correct,wrong] of [[a,b],[b,a]]) {
  test(correct.id+' finishes with both ordered leg gates on the exact route',()=>{
    const result=follow(start(correct.id),correct.points);
    assert.deepEqual(result,{routeId:correct.id,nextGate:3,finished:true});
    assert.equal(step(result,correct.points.at(-2),correct.points.at(-1)),result);
  });
  test(correct.id+' cannot finish after taking the wrong first leg or wrong second leg',()=>{
    const a1=indexAt(correct,1210.92,197.75),b1=indexAt(wrong,1210.92,197.75);
    const a2=indexAt(correct,71.08,388.04),b2=indexAt(wrong,71.08,388.04);
    const wrongFirst=[...wrong.points.slice(0,b1),...correct.points.slice(a1)];
    const wrongSecond=[...correct.points.slice(0,a2),...wrong.points.slice(b2)];
    assert.equal(follow(start(correct.id),wrongFirst).nextGate,0);
    assert.equal(follow(start(correct.id),wrongSecond).nextGate,1);
  });
  test(correct.id+' retains first-gate state after reset on common road',()=>{
    const initial=follow(start(correct.id),correct.points.slice(0,indexAt(correct,1210.92,197.75)+1));
    assert.equal(initial.nextGate,1);
    const rejoin=indexAt(correct,71.08,388.04);
    const reset=step(initial,null,correct.points[rejoin]);
    assert.equal(reset,initial);
    assert.equal(follow(reset,correct.points.slice(rejoin)).finished,true);
  });
}
test('rejects reverse crossings, lateral misses, teleport and invalid route IDs',()=>{
  const state=start(a.id), {center,forward,halfWidth}=gates[a.id][0];
  const point=(d,l=0)=>[center[0]+d*forward[0]-l*forward[1],center[1]+d*forward[1]+l*forward[0]];
  assert.equal(step(state,point(1),point(-1)),state);
  assert.equal(step(state,point(-1,halfWidth+1),point(1,halfWidth+1)),state);
  assert.equal(step(state,point(-10),point(10)),state);
  assert.equal(step(state,point(0),point(1)),state);
  assert.equal(step(state,point(-1),point(1)).nextGate,1);
  assert.throws(()=>start('tirana-prokop-mima'),/Unknown destination route/);
});

test('both leg gates remain isolated from the opposite centerline',()=>{
  for(const [correct,other] of [[a,b],[b,a]]) {
    for(const gate of gates[correct.id].slice(0,2)) {
      let nearest=Infinity;
      for(let i=1;i<other.points.length;i++){
        const p=other.points[i-1],q=other.points[i],dx=q[0]-p[0],dz=q[1]-p[1];
        const t=Math.max(0,Math.min(1,((gate.center[0]-p[0])*dx+(gate.center[1]-p[1])*dz)/(dx*dx+dz*dz)));
        nearest=Math.min(nearest,Math.hypot(gate.center[0]-p[0]-t*dx,gate.center[1]-p[1]-t*dz));
      }
      assert.ok(nearest>40,correct.id+' '+gate.checkpoint+' is only '+nearest+' m from the wrong route');
    }
  }
});
