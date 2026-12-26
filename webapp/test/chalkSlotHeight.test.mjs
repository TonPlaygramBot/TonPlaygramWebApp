import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';

// Exercise the real production chalk-slot construction and rail-nudge blocks,
// using actual Three box geometry and the game's relative dimension ratios.
const cases = [
  {file:'PoolRoyale.jsx',ballRadius:1.4207716057614546,width:54.2510920224,length:108.5021840448,pool:true},
  {file:'SnookerRoyal.jsx',ballRadius:1.233800722371678,width:87.05149541177951,length:174.73947532319522,pool:false}
];

function makeTable(source,config,legacy=false) {
  const start=source.indexOf('  const chalkBaseY =');
  const meta=source.indexOf('  table.userData.chalkMeta = {',start);
  const end=source.indexOf('\n  };',meta)+5;
  assert.ok(start>=0&&meta>start&&end>meta);
  let construction=source.slice(start,end);
  assert.equal(construction.split('    slot.basePosition.y = chalkRestY;').length,2);
  if(legacy)construction=construction.replace('    slot.basePosition.y = chalkRestY;','');
  const BALL_R=config.ballRadius, chalkSize=BALL_R*1.92*.5, chalkHeight=BALL_R*1.35*.5;
  const input={THREE,railsTopY:5.73,CHALK_RAIL_SURFACE_LIFT:BALL_R*.42,chalkSize,chalkHeight,
    PLAY_W:config.width,PLAY_H:config.length,longRailW:5.5,endRailW:5.5,BALL_R,
    table:new THREE.Group(),chalkGroup:new THREE.Group(),
    chalkGeometry:new THREE.BoxGeometry(chalkSize,chalkHeight,chalkSize),
    createChalkMaterials:()=>new THREE.MeshBasicMaterial()};
  const table=new Function(...Object.keys(input),construction+'\nreturn table;')(...Object.values(input));
  table.updateMatrixWorld(true);
  return table;
}
function nudge(source,table,index,butt) {
  const start=source.indexOf('          const chalkSlotsData = table.userData?.chalkSlots;');
  const end=source.indexOf('          updateChalkVisibility(',start);
  assert.ok(start>0&&end>start);
  const input={table,visibleChalkIndex:index,chalkMeta:table.userData.chalkMeta,
    TMP_VEC3_CHALK:new THREE.Vector3(),TMP_VEC3_CHALK_DELTA:new THREE.Vector3(),
    TMP_VEC3_BUTT:butt,clamp:THREE.MathUtils.clamp};
  new Function(...Object.keys(input),source.slice(start,end))(...Object.values(input));
  table.updateMatrixWorld(true);
}

for(const config of cases) {
  test(config.file+' preserves rotated chalk height through both nudge directions and return',async()=>{
    const source=await readFile(new URL('../src/pages/Games/'+config.file,import.meta.url),'utf8');
    const old=makeTable(source,config,true),fixed=makeTable(source,config);
    for(let slotIndex=0;slotIndex<5;slotIndex++){
      const a=old.userData.chalkSlots[slotIndex],b=fixed.userData.chalkSlots[slotIndex];
      const oldMesh=old.userData.chalks[slotIndex],mesh=fixed.userData.chalks[slotIndex];
      const original=mesh.position.clone(),rotation=mesh.quaternion.clone();
      const originalBottom=new THREE.Box3().setFromObject(mesh).min.y;
      assert.ok(oldMesh.position.distanceTo(original)<1e-10);
      for(const sign of [-1,1]){
        const p=a.basePosition.clone().addScaledVector(a.tangent,a.defaultOffset+sign*old.userData.chalkMeta.overlapThreshold*.25);
        nudge(source,old,slotIndex,p);nudge(source,fixed,slotIndex,p);
        assert.equal(oldMesh.position.x,mesh.position.x);
        assert.equal(oldMesh.position.z,mesh.position.z);
        assert.ok(mesh.quaternion.angleTo(rotation)<1e-8);
        assert.ok(oldMesh.quaternion.angleTo(rotation)<1e-8);
        const historicalDrop=(slotIndex===0||slotIndex===3)?config.ballRadius*.1425:0;
        assert.ok(Math.abs(original.y-oldMesh.position.y-historicalDrop)<1e-10);
        assert.ok(Math.abs(mesh.position.y-original.y)<1e-10);
        assert.ok(Math.abs(new THREE.Box3().setFromObject(mesh).min.y-originalBottom)<1e-10);
        assert.ok(b.position.distanceTo(mesh.position)<1e-10);
        nudge(source,old,null,p);nudge(source,fixed,null,p);
        assert.ok(mesh.position.distanceTo(original)<1e-10);
        assert.ok(b.position.distanceTo(mesh.position)<1e-10);
      }
    }
  });
}
