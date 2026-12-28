import assert from 'node:assert/strict';
import test,{describe} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CROSSINGS} from './pedestrianCrossingData.mjs';
import {crossingWaypoint} from './pedestrianCrossing.mjs';
import {pedestrianIntent} from './pedestrianBehavior.mjs';
import {steerNPC} from './npcNavigation.mjs';
import {SIGNALS,onCarriageway,pedestrianGreen,segmentDistance} from './streetLayout.mjs';
import {sweptVehicleConflict} from './trafficAwareness.mjs';
import {WORLD} from './world.mjs';

const atlas=JSON.parse(readFileSync(new URL('../../../../scripts/tirana/pedestrianCrossing.tiles.json',import.meta.url)));
assert.equal(CROSSINGS.length,2);
for(const CROSSING of CROSSINGS)describe(CROSSING.signal,()=>{
  const tiles=atlas.find(t=>t.mapVersion===CROSSING.mapVersion);
  const signal=SIGNALS.find(s=>s.id===CROSSING.signal);
  const nodes=CROSSING.nodes.map(([x,z])=>({x,z}));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const edge=p=>Math.abs((p.x-signal.x)*Math.cos(signal.yaw)-(p.z-signal.z)*Math.sin(signal.yaw))-signal.width/2;
  // Isolate the four connected ways so a walker cannot choose a different
  // exit from the test site. Keep the game's route choice, rest and clock.
  const ids=tiles.ids;
  const world={roads:ids.map(id=>WORLD.roads.find(r=>r.id===id))};
  const {from,to,edge:inner}=tiles.barrier;
  const a=nodes[3],b=nodes[4],ux=(b.x-a.x)/distance(a,b),uz=(b.z-a.z)/distance(a,b);
  const center=(inner-world.roads[3].w/2)/2;
  const barrier={x:a.x+ux*(from+to)/2-uz*center,z:a.z+uz*(from+to)/2+ux*center,
    heading:Math.atan2(ux,uz),speed:0};
  const clearBarrier=(p,q)=>!sweptVehicleConflict(barrier,p,{x:q.x-p.x,z:q.z-p.z},
    inner-center+.4,(to-from)/2+.4,1);

  test('data match the real pedestrian light and ground-level paths',()=>{
    const roads=world.roads.map(({id,w,a,b})=>({id,w,a,b}));
    const version=createHash('sha256').update(JSON.stringify({signal,roads})).digest('hex');
    assert.equal(version,CROSSING.mapVersion);
    assert.equal(tiles.mapVersion,CROSSING.mapVersion);
    assert.ok(tiles.meshes.every(m=>m.tiles>1));
    assert.equal(signal.version,CROSSING.revision);
    assert.equal(signal.crossing,true);
    for(const r of world.roads){
      assert.ok(r.walk&&!r.bridge&&!r.layer&&!r.tunnel);
      for(const p of [r.a,r.b])assert.ok(nodes.some(n=>n.x===p[0]&&n.z===p[1]));
    }
    assert.ok(!clearBarrier(a,b));
  });

  for(const blocked of [false,true])test('20 timed crossings, barrier='+blocked,()=>{
    const clear=blocked?clearBarrier:()=>true;
    let arrived=0,red=0,entries=0,detours=0,waited=0;
    for(let i=0;i<20;i++){
      const path=i%2?nodes.slice().reverse():nodes;
      const [start,next]=path,t=.016*Math.floor(i/2);
      const n={id:'walk-'+i,x:start.x+(next.x-start.x)*t,z:start.z+(next.z-start.z)*t,
        kind:'civilian',motion:'walk',health:100,path:[start,next],pathIndex:1,panicUntil:0};
      const state={mode:'solo',elapsed:1.6*i,players:{}};
      let detour=false;
      const guide=goal=>{
        const p=crossingWaypoint(n,goal,state.elapsed,clear);
        if(p&&p!==goal)detour=true;
        return p;
      };
      const steer=goal=>steerNPC(n,goal,clear,state.elapsed);
      const dt=i%4<2?.05:.4;
      for(let frame=0;frame<80/dt;frame++,state.elapsed+=dt){
        const {goal,speed,glance,scan}=pedestrianIntent(n,state,[],[],world,[],[],clear,undefined,
          p=>!onCarriageway(p.x,p.z,.4),steer,guide);
        if(n.behavior==='wait'){
          waited++;
          assert.equal(speed,0);
          assert.equal(glance,Math.atan2(n.x-nodes[2].x,n.z-nodes[2].z));
          assert.ok(Math.abs(scan)<=.43);
        }
        const d=distance(n,goal);
        if(d<.02||!speed)continue;
        const step=Math.min(1,speed*dt/d);
        const p={x:n.x+(goal.x-n.x)*step,z:n.z+(goal.z-n.z)*step};
        assert.ok(clear(n,p),'walked through barrier');
        assert.ok(world.roads.some(r=>segmentDistance(p.x,p.z,r.a,r.b)<=r.w/2),'left walking surfaces');
        if(!onCarriageway(n.x,n.z)&&onCarriageway(p.x,p.z)){
          entries++;
          if(!pedestrianGreen(signal,state.elapsed))red++;
        }
        Object.assign(n,p);
        if(distance(n,path.at(-1))<.55){arrived++;break;}
      }
      if(detour)detours++;
    }
    assert.ok(waited>0);
    assert.deepEqual({arrived,stuck:20-arrived,entries,red,detours},
      {arrived:20,stuck:0,entries:20,red:0,detours:blocked?20:0});
  });

  test('unrelated routes, cycling and drivers keep their existing goals',()=>{
    const goal=nodes[2];
    const elapsed=32-(signal.junction*1.7)%32+1;
    const n={...nodes[1],kind:'civilian',motion:'walk',path:[nodes[1],goal],pathIndex:1};
    const k=(edge(n)-.55)/distance(n,goal);
    n.x+=(goal.x-n.x)*k;n.z+=(goal.z-n.z)*k;
    assert.equal(crossingWaypoint(n,goal,elapsed,()=>true),null);
    for(const motion of ['cycle','drive'])assert.equal(crossingWaypoint({...n,motion},goal,elapsed,()=>true),goal);
    assert.equal(crossingWaypoint({...n,path:[nodes[0],goal]},goal,elapsed,()=>true),goal);
    assert.equal(crossingWaypoint({...n,...goal},goal,elapsed,()=>true),goal);
  });

  test('a green pedestrian phase still yields to a stopped driver and the existing clear interval',()=>{
    const state={mode:'solo',players:{},elapsed:32-(signal.junction*1.7)%32+26};
    assert.ok(pedestrianGreen(signal,state.elapsed));
    const n={...nodes[1],id:'yield',kind:'civilian',motion:'walk',path:[nodes[1],nodes[2]],
      pathIndex:1,panicUntil:0,health:100};
    const k=(edge(n)-.55)/distance(n,nodes[2]);
    n.x+=(nodes[2].x-n.x)*k;n.z+=(nodes[2].z-n.z)*k;
    const clear=()=>true;
    const intent=cars=>pedestrianIntent(n,state,cars,[],world,[],[],clear,undefined,undefined,
      goal=>steerNPC(n,goal,clear,state.elapsed),goal=>crossingWaypoint(n,goal,state.elapsed,clear));
    const car={x:n.x,z:n.z,heading:signal.yaw,speed:0,npcDriver:true};
    assert.equal(intent([car]).speed,0);
    assert.equal(n.behavior,'yield');
    state.elapsed+=.1;
    assert.equal(intent([]).speed,0);
    state.elapsed+=.2;
    assert.ok(intent([]).speed>0);
  });
});
