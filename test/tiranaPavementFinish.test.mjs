import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute} from '../webapp/node_modules/three/build/three.module.js';
import {pavementFrame,alignPavement} from '../webapp/src/games/tirana-environment/pavementFinish.mjs';
import {streetProjection,streetSurfaceStyle} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {generatedPavingRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const road={name:'Rruga Todi Shkurti',highway:'residential',w:6.2,a:[200,0],b:[310,0],tags:{surface:'asphalt',sidewalk:'both'}};
const frame=(r,points)=>{
 const positions=new BufferAttribute(new Float32Array(points.flatMap(([x,z])=>[x,.075,z])),3);
 const uv=new BufferAttribute(new Float32Array(points.length*2),2);
 const id=streetSurfaceStyle(r,true);
 const styles=new Uint8Array(points.flatMap(()=>[id,9]));
 alignPavement(pavementFrame(r),streetProjection(r,id),positions,uv,styles,3);
 return {styles,uv:uv.array};
};

test('the same physical point has the same joint across a cell seam or a reversed way',()=>{
 const a=frame(road,[[239,4],[240,4]]),b=frame({...road,a:road.b,b:road.a},[[240,4],[242,4]]);
 assert.deepEqual([...a.styles],[40,9,40,9]);
 assert.deepEqual(a.uv.slice(2),b.uv.slice(0,2));
 assert.ok(Math.abs((b.uv[2]-a.uv[0])-1)<.00001,'three metres per texture repeat');
});

test('side restrictions follow the original way even when the texture axes are flipped',()=>{
 const right={...road,tags:{...road.tags,sidewalk:'right'}};
 assert.equal(frame(right,[[240,4]]).styles[0],40);
 assert.equal(frame(right,[[240,-4]]).styles[0],8);
 const back={...right,a:right.b,b:right.a};
 assert.equal(frame(back,[[240,4]]).styles[0],8);
 assert.equal(frame(back,[[240,-4]]).styles[0],40);
 const blocked={...road,tags:{...road.tags,'sidewalk:right':'separate','sidewalk:left':'no'}};
 assert.equal(pavementFrame(blocked),undefined);
});

test('road edges stay off paths, service and bridge decks, loose surfaces and restricted approaches',()=>{
 for(const extra of [{walk:true},{bridge:true},{cycle:true},{tunnel:true},{access:'private'},{layer:-1},
   {highway:'service'},{tags:{surface:'asphalt',sidewalk:'no'}},{tags:{surface:'gravel'}},{tags:{}}]){
  assert.equal(pavementFrame({...road,...extra}),undefined);
 }
});

test('a tactile band starts at the uphill end on tagged flights only',()=>{
 const steps={...road,walk:true,name:'',highway:'steps',tags:{incline:'up',tactile_paving:'yes'},a:[23,0],b:[23,8]};
 assert.equal(pavementFrame({...steps,tags:{...steps.tags,tactile_paving:'no'}}),undefined);
 const up=frame(steps,[[23,8],[23,7.7]]);
 const down=frame({...steps,tags:{...steps.tags,incline:'down'}},[[23,0],[23,.3]]);
 assert.equal(up.styles[0],64+22);
 assert.ok(Math.abs(up.uv[0])<.00001&&Math.abs(up.uv[2]-.1)<.00001);
 assert.ok(Math.abs(down.uv[0])<.00001&&Math.abs(down.uv[2]-.1)<.00001);
});

test('real shared map has central and outer sidewalks and three explicitly tagged tactile flights',async()=>{
 const {WORLD}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
 const records=WORLD.roads.filter(r=>pavementFrame(r)&&generatedPavingRing(r));
 assert.ok(records.some(r=>r.name==='Bulevardi Dëshmorët e Kombit'));
 assert.ok(records.some(r=>r.name==='Rruga Todi Shkurti'));
 assert.ok(records.filter(r=>Math.hypot(...r.a)>3000).length>10000);
 assert.deepEqual(records.filter(r=>r.walk).map(r=>r.way).sort(),['1528849554','1528849555','1528849556']);
});
