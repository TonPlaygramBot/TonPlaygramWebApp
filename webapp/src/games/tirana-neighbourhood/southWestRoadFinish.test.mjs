import assert from 'node:assert/strict';
import test from 'node:test';
import {WORLD as racing} from '../tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../tiranastreets-november/shared/world.mjs';
import {baseCorridorRoadMaterialId as corridorRoadMaterialId} from './streetCorridorMaterial.mjs';
import {southWestRoadFinish} from './southWestRoadFinish.mjs';

const road={a:[-1900,440],b:[-1880,460],w:6.2,neighbourhood:true,way:'10',id:'10:0',
 highway:'residential',tags:{surface:'concrete'},walk:false,cycle:false,bridge:false,tunnel:false,layer:0};
test('only the two exact tagged ground materials opt into established shared palettes',()=>{
 assert.equal(southWestRoadFinish(road),12);
 assert.equal(southWestRoadFinish({...road,tags:{surface:'compacted'}}),17);
 for(const surface of [undefined,'asphalt','unsealed','unpaved','concrete:plates','cobblestone','gravel','paving_stones'])
  assert.equal(southWestRoadFinish({...road,tags:{surface}}),0);
 assert.equal(southWestRoadFinish({...road,tags:{surface:'concrete',access:'permissive'}}),12);
});
test('leaves sidewalks, cycling, bridges, tunnels, layers, fords and ambiguous access alone',()=>{
 assert.equal(southWestRoadFinish(road,true),0);
 for(const override of [{walk:true},{cycle:true},{bridge:true},{tunnel:true},{layer:-1},
   {tags:{surface:'concrete',layer:'1'}},{tags:{surface:'concrete',bridge:'yes'}},
   {tags:{surface:'concrete',covered:'yes'}},{tags:{surface:'concrete',ford:'yes'}},
   {access:'private'},{tags:{surface:'concrete',motor_vehicle:'destination'}},
   {motorVehicle:'no'},{highway:'motorway_link'},{w:Infinity},{w:0},{id:'local-10'}]){
   assert.equal(southWestRoadFinish({...road,...override}),0);
 }
});
test('the south-west queue owns only midpoint x<-1400 and z>=400',()=>{
 assert.equal(southWestRoadFinish({...road,a:[-1401,399],b:[-1400,401]}),12);
 assert.equal(southWestRoadFinish({...road,a:[-1401,399],b:[-1399,401]}),0);
 assert.equal(southWestRoadFinish({...road,a:[-1401,399],b:[-1402,399]}),0);
 assert.equal(southWestRoadFinish({...road,a:[NaN,399],b:[-1402,399]}),0);
});
function audit(world){
 const ids=new Set(), ways=new Set(), cells=new Set(), byId={12:0,17:0};
 let metres=0, namedOverride=0;
 for(const r of world.roads){
  const existing=corridorRoadMaterialId(r), candidate=southWestRoadFinish(r);
  const selected=existing||candidate;
  if(existing){
   if(candidate)namedOverride++;
   assert.equal(selected,existing);continue;
  }
  if(!candidate)continue;
  assert.equal(selected,candidate);
  assert.equal(southWestRoadFinish(r,true),0);
  assert(!ids.has(r.id));ids.add(r.id);ways.add(r.way);byId[candidate]++;
  const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
  cells.add(Math.floor(x/500)+':'+Math.floor(z/500));
  metres+=Math.hypot(r.a[0]-r.b[0],r.a[1]-r.b[1]);
 }
 return {ids:[...ids].sort(),ways:ways.size,cells:cells.size,metres:Math.round(metres),byId,namedOverride};
}
test('exact candidate set is equal in the two shared game worlds, with existing art precedence',()=>{
 const a=audit(racing), b=audit(streets);assert.deepEqual(a,b);
 assert(a.ids.length>=1500&&a.ways>=450&&a.cells>=25&&a.byId[12]>=750&&a.byId[17]>=650);
 console.log(JSON.stringify({segments:a.ids.length,ways:a.ways,cells:a.cells,metres:a.metres,
  palette:a.byId,skippedForExisting:a.namedOverride}));
});
