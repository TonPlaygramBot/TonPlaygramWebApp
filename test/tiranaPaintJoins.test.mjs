import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {CITY_SOURCE} from '../webapp/src/games/tirana-city-source/sourceData.mjs';
import {mappedCycling,cyclingDecals} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {buildRoadDetails} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {trimPaint} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';
import {paintDepth,cycleBends} from '../webapp/src/games/tirana-street-detail/paintJoins.mjs';

function corners(p,front){
  const sign=front?1:-1,slope=front?p.endSlope:p.startSlope;
  return [-p.w/2,p.w/2].map(x=>{
    const z=sign*p.d/2+x*(slope||0);
    return [p.x+x*Math.cos(p.yaw)+z*Math.sin(p.yaw),p.z-x*Math.sin(p.yaw)+z*Math.cos(p.yaw)];
  });
}
function seam(a,b){
  const end=corners(a,true),start=corners(b,false);
  for(let i=0;i<2;i++)assert.ok(Math.hypot(end[i][0]-start[i][0],end[i][1]-start[i][1])<1e-6);
}

const r={name:'Road',w:6.2};
const roads=[{...r,a:[0,0],b:[20,0]},{...r,a:[20,0],b:[40,9]},{...r,a:[40,9],b:[60,9]}];
test('white stripes follow both asphalt corners and retain their original outer endpoints',()=>{
  const before=structuredClone(roads);
  const {decals,paintStats}=buildRoadDetails({roads});
  assert.equal(paintStats.joins,4);
  assert.ok(paintStats.combined>0);
  const edges=decals.filter(p=>p.kind==='edge');
  for(let i=0;i<2;i++){
    const side=edges.filter((_,j)=>j%2===i);
    assert.ok(Math.abs(corners(side[0],false)[0][0]-1)<1e-6);
    assert.ok(Math.abs(corners(side.at(-1),true)[0][0]-59)<1e-6);
    for(let j=1;j<side.length;j++)seam(side[j-1],side[j]);
  }
  assert.deepEqual(roads,before);
});

test('white stripes do not span missing samples, separate streets or an actual side arm',()=>{
  const [a,b]=roads;
  for(const list of [[a,{...b,name:'Other'}],[a,{...b,bridge:true}],[a,{...b,tags:{lane_markings:'no'}}],
    [a,b,{...r,a:b.a,b:[20,-50]}]]){
    assert.equal(buildRoadDetails({roads:list}).paintStats.joins,0);
  }
  const cut=buildRoadDetails({roads:[a,b]},{exclude:(x,z)=>x>15&&x<20&&z<0});
  assert.equal(cut.paintStats.joins,1);
  const stop=buildRoadDetails({roads:[a,b]},{signals:[{x:20,z:0,width:7,yaw:0}]});
  assert.equal(stop.paintStats.joins,0);
});

test('local edge paint meets at a verified bend and keeps gaps at driveways and unmarked sections',()=>{
  const [a,b]=roads.map((r,i)=>({...r,way:'123',highway:'residential',nodeA:i+1,nodeB:i+2}));
  const {paintStats,decals}=buildRoadDetails({roads:[a,b]});
  assert.equal(paintStats.joins,2);
  const ends=decals.filter(p=>p.endSlope!=null),starts=decals.filter(p=>p.startSlope!=null);
  for(let i=0;i<2;i++)seam(ends[i],starts[i]);
  const drive={way:'456',highway:'service',w:4,a:b.a,b:[20,-12],nodeA:b.nodeA};
  for(const list of [[a,b,drive],[a,{...b,tags:{lane_markings:'no'}}],[a,{...b,nodeA:5}]]){
    assert.equal(buildRoadDetails({roads:list}).paintStats.joins,0);
  }
});

test('Luigj Gurakuqi lane and both borders follow the same bends without reshaping the recorded route',()=>{
  const rows=mappedCycling(WORLD,CITY_SOURCE).segments.filter(s=>s.way==='way/174414678').slice(0,7);
  assert.equal(rows.length,7);
  const old=structuredClone(rows);
  const decals=cyclingDecals(rows,{buildings:[]});
  const beds=decals.filter(p=>p.kind==='cycle-bed'),bars=decals.filter(p=>p.kind==='cycle-edge');
  assert.equal(bars.length,beds.length*2);
  for(const strip of [beds,bars.filter((_,i)=>i%2===0),bars.filter((_,i)=>i%2===1)]){
    for(let i=1;i<strip.length;i++)seam(strip[i-1],strip[i]);
  }
  assert.deepEqual(rows,old);
  const [a,b]=rows;
  const split={...b,nodes:['another',b.nodes[1]]};
  assert.equal(cycleBends([a,split]).get(a).end,0);
  const w=12.4;
  const road={a:a.sourceA,b:a.sourceB,w};
  // Same source road in either direction. Keep the opposite edge.
  for(const row of [road,{...road,a:road.b,b:road.a}]){
    const {paintStats}=buildRoadDetails({roads:[row]},{priority:{fixtures:[],arrows:[],cycles:[a]}});
    assert.equal(paintStats.cycleOwned*2,paintStats.samples);
    assert.ok(paintStats.cycleOwned>0);
  }
});

test('oblique caps enter race clearance, crossing cuts get square ends and tiny slivers cannot fold',()=>{
  const p={kind:'cycle-bed',w:1.5,d:3,x:0,z:0,yaw:0,startSlope:.4,endSlope:.4};
  assert.ok(paintDepth(p)>3.5);
  const parts=trimPaint(p,[{x:0,z:0,dx:1,dz:0,length:2,half:.45}]);
  assert.equal(parts.length,2);
  assert.equal(parts[0].endSlope,0);
  assert.equal(parts[1].startSlope,0);
  for(const q of parts)assert.ok(q.d>q.w*Math.abs(q.endSlope-q.startSlope)/2);
});
