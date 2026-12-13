import test from 'node:test';
import assert from 'node:assert/strict';
import { asphaltFinish,streetWearBands } from '../webapp/src/games/tirana-environment/asphaltWear.mjs';
import { pavementFinish,pavementFrame } from '../webapp/src/games/tirana-environment/pavementFinish.mjs';
import { streetProjection } from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import { auditSurfaces } from '../scripts/tirana-surface-audit.mjs';

const strip={a:[12,45],b:[16,48],w:6.2,highway:'secondary',tags:{
  surface:'asphalt',smoothness:'excellent',sidewalk:'right','sidewalk:right:surface':'paving_stones'
}};

test('asphalt appearance retains lane bits, named routes and exclusions',()=>{
  for (const [i,smoothness] of ['excellent','good','bad'].entries()) {
    const road={...strip,tags:{...strip.tags,smoothness}};
    for (const base of [0,23]) {
      const id=asphaltFinish(road,base);
      assert.equal(id, (base === 0 ? 26 : 29)+i);
      const packed=new Uint8Array([id+32*streetWearBands(road,base)]);
      assert.equal(packed[0]&31,id);
      assert.equal(packed[0]>>5,2);
    }
  }
  for (const base of [1,4,8,12,17,19,21,24,25]) assert.equal(asphaltFinish(strip,base),base);
  for (const extra of [{bridge:true},{tunnel:true},{cycle:true},{walk:true},{layer:-1},
    {tags:{smoothness:'good'}},{tags:{surface:'asphalt'}},{tags:{surface:'concrete',smoothness:'bad'}}]) {
    assert.equal(asphaltFinish({...strip,...extra},0),0);
  }
});

test('paving and an untiled verge follow the source direction after road clipping',()=>{
  function surfaceAt(road,x,z) {
    const p=streetProjection(road,0);
    return pavementFinish(road,0,p.x*x+p.z*z+p.bias>0);
  }
  assert.equal(surfaceAt(strip,11,50.5),28);
  assert.equal(surfaceAt(strip,17,42.5),29);
  const reversed={...strip,a:strip.b,b:strip.a};
  assert.equal(surfaceAt(reversed,11,50.5),29);
  assert.equal(surfaceAt(reversed,17,42.5),28);
  const both={...strip,tags:{surface:'asphalt','sidewalk:both':'yes','sidewalk:both:surface':'sett',
    'sidewalk:left:surface':'concrete'}};
  assert.equal(pavementFinish(both,0,true),27);
  assert.equal(pavementFinish(both,0,false),19);
  const separate={...strip,tags:{...both.tags,'sidewalk:both':'separate'}};
  assert.equal(pavementFrame(separate),undefined);
  assert.equal(pavementFinish(separate,0,true),0);
  assert.equal(pavementFinish(both,8,false),8);
  assert.equal(pavementFinish({...strip,bridge:true},0,true),0);
  assert.equal(pavementFinish({...strip,tags:{sidewalk:'no'}},0,true),0);
});

test('explicit footways use their own surface and keep crossings, cycles and stairs',()=>{
  const path={...strip,walk:true,highway:'footway',tags:{surface:'asphalt',highway:'footway',sidewalk:'no'}};
  assert.equal(pavementFinish(path,0),26);
  assert.equal(pavementFinish(path,0,false),26);
  assert.equal(pavementFinish({...path,tags:{surface:'pebblestone'}},0),30);
  assert.equal(pavementFinish({...path,tags:{...path.tags,footway:'crossing'}},0),0);
  assert.equal(pavementFinish({...path,cycle:true},0),0);
  assert.equal(pavementFinish(path,22),22);
});

test('every archived road is included in the shared city surface audit',async()=>{
  const {WORLD}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const {WORLD:november}=await import('../webapp/src/games/tiranastreets-november/shared/world.mjs');
  const report=auditSurfaces(WORLD);
  assert.equal(report.inventory.inputRows,WORLD.roads.length);
  assert.ok(report.affected.uniqueSegments>21000);
  assert.ok(report.affected.cells>200);
  assert.ok(report.genericBaseSurfaces.before-report.genericBaseSurfaces.after>10000);
  assert.deepEqual(auditSurfaces(november),report);
});
