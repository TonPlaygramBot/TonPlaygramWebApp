import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lampBuildingTest} from '../webapp/scripts/tirana/fitLampBases.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {compileStreetClearance,output} from '../webapp/scripts/tirana/compileStreetClearance.mjs';
import {resolveLampOwners,streetFixtureClearance} from '../webapp/scripts/tirana/streetFixtureClearance.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {CANOPY_CANDIDATES,CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {keepInferredTree,keepStreetObject,siteKey} from '../webapp/src/games/tirana-environment/fixturePlacement.mjs';
import {LAMPS,LAMP_CANDIDATES,LIT_LAMP_IDS,keepStaticFixture} from '../webapp/src/games/tirana-environment/urbanLampRegistry.mjs';
import {streetPropCandidates,STREET_SOLIDS,STREET_PROPS} from '../webapp/src/games/tiranastreets/shared/streetDressing.mjs';
import {PUBLIC_RACK_NODES} from '../webapp/scripts/tirana/publicRackNodes.mjs';
import {walkingClearance} from '../webapp/scripts/tirana/publicRackClearance.mjs';
import {rackFootprint,KAVAJA_RACK_POINTS} from '../webapp/src/games/tirana-environment/kavajaRacks.mjs';
import {TRANSIT_SITES} from '../webapp/src/games/tirana-street-life/transitSites.ts';
import {drivingWorldData} from '../webapp/src/games/kartroyale/roamObstacles.mjs';

const detail={
  cycles:[{a:[-10,12],b:[20,12],width:1.5}],
  crossingZones:[{x:31,z:31,dx:.6,dz:.8,length:4,half:1.4}],
  junctionNames:[],streetNames:[],urbanSigns:[],guideSigns:[]
};

test('full hardware, capped paths, nearby grid cells and rotated crossing lips are reserved only at grade',()=>{
  const line={a:[0,0],b:[31.9,0],walk:true,w:2};
  const check=streetFixtureClearance([line,{...line,bridge:true,a:[-5,4],b:[10,4]},
    {...line,layer:-1,a:[-5,7],b:[10,7]}],detail,[],[],[{x:48,z:12,shelter:true}],[]);
  assert.equal(check({x:32.1,z:1.1},.2),'path');
  assert.equal(check({x:32.1,z:1.3},.2),undefined);
  assert.equal(check({x:2,z:4},.2),undefined);
  assert.equal(check({x:2,z:7},.2),undefined);
  assert.equal(check({x:1,z:12.92},.2),'path');
  assert.equal(check({x:34.3,z:35.4},.2),'crossing');
  assert.equal(check({x:36.7,z:33.6},.2),undefined);
  assert.equal(check({x:50,z:12},.2),'fixture');
});

test('the light and static kits cannot own the same source post, and estimates yield to static poles',()=>{
  const live={sourceNodeId:7,x:0,z:0},far={x:38,z:0};
  const fixtures=[7,8,9].map((n,i)=>({kind:'street_lamp',x:i*20,z:0,id:'node/'+n}));
  const result=resolveLampOwners([live,{x:26,z:0},far],fixtures,p=>p.id==='node/9');
  assert.deepEqual(result.lamps,[live,far]);
  assert.deepEqual([...result.litIds],['node/7']);
  assert.deepEqual([...result.decorativeIds],['node/8']);
});

test('both city layers match the regenerated pedestrian masks, without displacing mapped nodes',t=>{
  const {code,summary,conflict,visible,racks,walking,original,moved,omitted}=compileStreetClearance();
  t.diagnostic(JSON.stringify(summary));
  assert.equal(code,readFileSync(output,'utf8'),'Run node webapp/scripts/tirana/compileStreetClearance.mjs');
  assert.ok(summary.duplicateNodes>700);
  const staticLights=CITY_COMPLETION.fixtures.filter(p=>p.kind==='street_lamp'&&keepStaticFixture(p));
  assert.deepEqual([...LAMPS,...staticLights],visible);
  assert.ok(LAMPS.length>12000&&staticLights.length>200&&LIT_LAMP_IDS.size>600);
  const ids=new Set(staticLights.map(p=>p.id));
  for (const id of LIT_LAMP_IDS) assert.ok(!ids.has(id),id);
  for (const lamp of visible) assert.equal(conflict(lamp,lamp.style==='lana-boulevard-crown'?.23:.19),undefined);
  // Compare the independently regenerated pre-fit inventory with every
  // illuminated pole visible in both worlds, including the racing collider.
  const hits=lampBuildingTest(WORLD.buildings);
  const blocking=original.filter(p=>p.style==='street-arm'&&hits(p));
  assert.ok(blocking.length>0);
  assert.deepEqual(new Set(blocking.map(siteKey)),new Set([...moved.keys(),...omitted]));
  assert.ok(blocking.every(p=>p.sourceNodeId==null));
  assert.ok(LAMPS.every(p=>p.style!=='street-arm'||!hits(p)));
  const current=new Map(LAMPS.map(p=>[siteKey(p),p]));
  for(const p of original){
    if(p.style!=='street-arm'||omitted.includes(siteKey(p)))continue;
    const movedPoint=moved.get(siteKey(p));
    if(!movedPoint){
      assert.deepEqual(current.get(siteKey(p)),p);
      continue;
    }
    const [x,z]=movedPoint,fit=current.get(siteKey({x,z}));
    assert.deepEqual(fit,{...p,x,z});
    assert.ok(Math.hypot(x-p.x,z-p.z)<=4.001);
    assert.ok(Math.abs((x-p.x)*Math.cos(p.yaw)-(z-p.z)*Math.sin(p.yaw))<.001);
    assert.ok(!hits(fit,.19));
    assert.ok(!walking.blocked({...fit,radius:.28,halfWidth:.19,halfDepth:.19}));
  }
  const old=LAMP_CANDIDATES.find(p=>Math.hypot(p.x-18.28,p.z-160.52)<.01);
  assert.equal(old.road,'Bulevardi Dëshmorët e Kombit');
  assert.equal(conflict(old,.19),'path');
  assert.ok(!LAMPS.includes(old));
  const residents=[...CANOPY_CANDIDATES,...CITY_COMPLETION.trees];
  assert.ok(residents.filter(p=>p.id.startsWith('node/')).every(keepInferredTree));
  const rejected=residents.filter(p=>!keepInferredTree(p));
  assert.ok(rejected.length>0);
  assert.ok(rejected.every(p=>['mapped-tree-row','estimated-area-canopy'].includes(p.zone)));
  assert.ok(CANOPY_TREES.every(keepInferredTree));
  assert.ok(STREET_PROPS.every(keepStreetObject));
  for(const p of streetPropCandidates().filter(keepStreetObject)){
    assert.equal(conflict(p,p.radius),undefined);
    assert.equal(walking.blocked(p),false);
  }
  const originals=new Map(PUBLIC_RACK_NODES.map(r=>[r[0],r]));
  const owners=new Set([6847572247,...KAVAJA_RACK_POINTS.map(r=>+r[0]),...TRANSIT_SITES.map(r=>r[0])]);
  assert.ok(racks.length>=40);
  for(const row of racks){
    const p=rackFootprint(row);
    assert.deepEqual(row.slice(0,5),originals.get(row[0]));
    assert.ok(!owners.has(row[0]));
    owners.add(row[0]);
    assert.equal(p.count,Math.ceil(p.capacity/(p.kind==='stands'?2:1)));
    assert.equal(walking.blocked(p),false);
    assert.equal(conflict(p,p.radius+.15),undefined);
    assert.ok(visible.every(lamp=>Math.hypot(p.x-lamp.x,p.z-lamp.z)>p.radius+.3));
  }
  const blocked=new Set(rejected.map(p=>p.id));
  for (const p of STREET_SOLIDS) assert.ok(!blocked.has(p.id));
  const statuses={};
  for(const p of LAMP_CANDIDATES) {
    const reason=conflict(p,p.style==='lana-boulevard-crown'?.23:.19);
    if(reason)statuses[reason]=(statuses[reason]||0)+1;
  }
  t.diagnostic('Candidate lamp conflicts '+JSON.stringify(statuses));
});

test('Racing keeps one physical volume per lit node and no rejected pole or inferred trunk',()=>{
  const data=drivingWorldData();
  const cylinders=data.obstacles.filter(p=>p.radius===.095&&p.material==='metal');
  const key=(x,z)=>x.toFixed(2)+','+z.toFixed(2);
  const active=new Set(cylinders.map(p=>key(p.x,p.z)));
  assert.equal(active.size,LAMPS.length);
  for(const p of data.obstacles) {
    if(!p.outer||p.material!=='metal')continue;
    const [[x,z],,[u,v]]=p.outer;
    assert.ok(!active.has(key((x+u)/2,(z+v)/2)));
  }
  assert.ok(data.trees.every(keepInferredTree));
  assert.ok(STREET_SOLIDS.filter(p=>p.name==='street_lamp').every(p=>LIT_LAMP_IDS.has(p.id)||keepStaticFixture(p)));
});


test('the 1.2 m path guard uses the rotated box and ignores elevated roads',()=>{
  const road={a:[-10,0],b:[10,0],w:6};
  const prop={x:0,z:4.72,halfWidth:1,halfDepth:.37,radius:1.08,yaw:0};
  const check=walkingClearance([road]).blocked;
  assert.equal(check(prop),false);
  assert.equal(check({...prop,yaw:Math.PI/2}),true);
  assert.equal(check({...prop,halfDepth:.62}),true);
  assert.equal(walkingClearance([{...road,bridge:true}]).blocked({...prop,halfDepth:.62}),false);
});

test('a post footprint respects courtyard voids, high floors, arm overhangs and cell seams',()=>{
  const wall={p:[[32,0],[42,0],[42,10],[32,10]],holes:[[[34,2],[40,2],[40,8],[34,8]]],h:9};
  const hits=lampBuildingTest([wall]);
  const p={x:31.94,z:5,height:6.4,yaw:Math.PI};
  assert.equal(hits(p),wall);
  assert.equal(hits({...p,x:31.80}),undefined);
  assert.equal(hits({...p,x:31,yaw:0}),wall);
  assert.equal(hits({...p,x:37}),undefined);
  assert.equal(hits({...p,x:34.1}),wall);
  assert.equal(lampBuildingTest([{...wall,minHeight:7}])(p),undefined);
  assert.equal(lampBuildingTest([{...wall,h:3.2}])({...p,x:31,yaw:0}),undefined);
});
