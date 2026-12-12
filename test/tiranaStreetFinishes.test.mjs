import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STREET_FINISH as id,streetProjection,streetSurfaceStyle as style} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
const road={a:[2,10],b:[8,18],w:8};
test('mapped surface tags override generic use, without changing adjacent aprons or authored finishes',()=>{
 for(const [surface,finish] of [['concrete',id.concrete],['paving_stones',id.paving],['compacted',id.compacted],['gravel',id.compacted]]){
  const r={...road,highway:'residential',tags:{surface}};
  assert.equal(style(r),finish);assert.equal(style(r,true),0);
  assert.equal(style({...r,walk:true},true),finish);
  assert.equal(style({...r,name:'Rruga e Kavajës'}),3);
  assert.equal(style({...r,bridge:true}),0);
  assert.equal(style({...r,tunnel:true}),0);
 }
 assert.equal(style({...road,highway:'residential'}),id.residential);
 assert.equal(style({...road,highway:'service',tags:{service:'parking_aisle'}}),id.parking);
 assert.equal(style({...road,highway:'service',tags:{service:'driveway'}}),id.driveway);
 assert.equal(style({...road,walk:true}),0);
});
test('tread direction follows the segment while shoulder position remains perpendicular',()=>{
 const steps={...road,walk:true,highway:'steps',tags:{surface:'concrete'}};
 assert.equal(style(steps),id.steps);assert.equal(style(steps,true),id.steps);
 const along=streetProjection(steps,id.steps),across=streetProjection(road,0);
 const at=(p,x,z)=>Math.round(127*(1+x*p.x+z*p.z+p.bias));
 assert.equal(at(along,...road.a),0);
 assert.equal(at(along,...road.b),31);
 assert.equal(at(across,...road.a),127);
 assert.equal(at(across,...road.b),127);
 assert.equal(at(across,2-3.2,10+2.4),254);
 assert.equal(streetProjection({...road,b:road.a},0),undefined);
});
