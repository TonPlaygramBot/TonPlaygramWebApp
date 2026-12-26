import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Exercise the exact production external-table shell visibility callback.
const source=await readFile(new URL('../src/pages/Games/PoolRoyale.jsx',import.meta.url),'utf8');
const start=source.indexOf('  const setGeneratedVisualsVisible = (visible) => {');
const end=source.indexOf('  const externalTableModelForMount =',start);
assert.ok(start>=0&&end>start);
const block=source.slice(start,end);
const flags=[
  ...Array.from({length:5},(_,chalkIndex)=>({isChalk:true,chalkIndex})),
  {externalTableBrandPlateKeepVisible:true},
  {externalTableRailMarkerKeepVisible:true},
  {externalTableKeepVisible:true},
  {externalTablePocketDropHardware:true},
  {externalTableAlwaysKeepVisible:true},
  {externalTableAlwaysKeepVisible:true,externalTableProceduralBase:true},
  {externalTableReplaceableSurface:true},
  {externalTableHideWhenMounted:true},
  {isChromePlate:true},
  {}
];
function simulate(model,keepHardware,mountVisible,baseline=false) {
  const objects=flags.map(userData=>({userData:{...userData},visible:true}));
  const code=baseline?block.replace('          object.userData?.isChalk ||\n',''):block;
  const apply=new Function('generatedVisualObjects','externalTableModelForMount','externalTableKeepsGeneratedPocketHardware',code+'\nreturn setGeneratedVisualsVisible;')(objects,model,keepHardware);
  apply(mountVisible);return objects.map(o=>o.visible);
}
test('external original-layout mount retains only authored chalk while every other object keeps previous policy',()=>{
  assert.equal(block.split('          object.userData?.isChalk ||\n').length,2);
  const model={useOriginalLayoutSurfaces:true,keepGeneratedBrandPlates:true,keepGeneratedRailMarkersOnExternal:true};
  const before=simulate(model,true,false,true),after=simulate(model,true,false);
  assert.deepEqual(before.slice(0,5),[false,false,false,false,false]);
  assert.deepEqual(after.slice(0,5),[true,true,true,true,true]);
  assert.deepEqual(before.slice(5),after.slice(5));
});
test('generated-shell and restoration paths do not change any object',()=>{
  for(const model of [
    {useOriginalLayoutSurfaces:true,keepGeneratedShell:true},
    {useOriginalLayoutSurfaces:false,keepGeneratedShell:true},
    {useOriginalLayoutSurfaces:true,keepGeneratedBrandPlates:true,forceGeneratedChromePlates:true},
    {useOriginalLayoutSurfaces:false,keepGeneratedRailMarkersOnExternal:true}
  ]){
    for(const keepHardware of [true,false]){
      assert.deepEqual(simulate(model,keepHardware,true,true),simulate(model,keepHardware,true));
      const before=simulate(model,keepHardware,false,true),after=simulate(model,keepHardware,false);
      assert.deepEqual(before.slice(5),after.slice(5));
      assert.deepEqual(after.slice(0,5),[true,true,true,true,true]);
    }
  }
});
