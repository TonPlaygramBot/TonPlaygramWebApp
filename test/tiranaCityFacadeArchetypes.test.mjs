import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityFacadeCharacter,districtFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {wallWindowProjection,windowBayDimensions} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';

test('explicit height, original district arts and protected landmarks never get replaced',()=>{
 const b={id:'test',h:11,p:[[0,0],[12,0],[12,9],[0,9]],tags:{building:'yes'}};
 for(const update of [{name:'Pyramid'},{special:true},{part:true},{h:4},{h:NaN},{tags:{building:'construction'}},{tags:{'building:colour':'blue'}},{tags:{building:'commercial',historic:'yes'}},{tags:{building:'apartments',amenity:'school'}}]){
  assert.equal(cityFacadeCharacter({...b,...update}),null,JSON.stringify(update));
 }
 const known=WORLD.buildings.filter(x=>districtFacadeCharacter(x));
 assert.ok(known.length>=50);
 assert.ok(known.every(x=>cityFacadeCharacter(x)===districtFacadeCharacter(x)));
});

test('regional bands use the same modest archetype window pitch without inventing floors',()=>{
 const counts=new Map();
 for(const b of WORLD.buildings){
  const style=cityFacadeCharacter(b);
  if(!style?.id.startsWith('city-'))continue;
  counts.set(style.id,(counts.get(style.id)||0)+1);
  const a=windowBayDimensions(18,style);
  assert.ok(a.columns<=6&&a.glassWidth<18/a.columns);
  assert.ok(Object.isFrozen(style));
  if(b.tags?.building){
   const projection=wallWindowProjection(b,[{y:4,height:1.3}],18);
   assert.equal(projection.columns,a.columns);
   assert.equal(projection.max,1);
  }
 }
 assert.ok([...counts.values()].reduce((a,b)=>a+b,0)>1000);
 assert.ok(counts.size>=3);
});

// The same Blender export remains available when the late glTF request cannot run.
test('checked-in Blender GLB has the facade parts required by the baked fallback',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {COMPLETION_MESHES}=await import('../webapp/src/games/tirana-city-completion/meshData.mjs');
 const glb=await readFile(new URL('../webapp/public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
 assert.equal(glb.readUInt32LE(0),0x46546c67);
 const gltf=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
 for(const name of ['window_bay','entrance_bay','air_conditioner','balcony_bay']){
  const parts=gltf.nodes.filter(p=>p.name?.startsWith(name+'__'));
  assert.equal(parts.length,COMPLETION_MESHES.models[name].length,name);
  const triangles=parts.reduce((n,node)=>n+gltf.meshes[node.mesh].primitives.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0),0);
  const bakedTriangles=COMPLETION_MESHES.models[name].reduce((n,p)=>n+p.position.length/9,0);
  assert.equal(triangles,bakedTriangles,name);
 }
});
