import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {createMurlanStyleTable,TABLE_SHAPE_OPTIONS} from '../webapp/src/utils/murlanTable.js';
import {MURLAN_TABLE_FINISH_OPTIONS,MURLAN_COLLECTOR_FINISH_ID,MURLAN_ROYALE_DEFAULT_UNLOCKS,MURLAN_ROYALE_STORE_ITEMS} from '../webapp/src/config/murlanInventoryConfig.js';
import {BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS} from '../webapp/src/config/battleRoyaleSharedInventory.js';
const radius=3.4*.75*.83, modelScale=.75, seatThickness=.09*modelScale*1.5*1.3*1.3*1.14;
const height=.94*modelScale-.1*seatThickness+.05*modelScale;
test('new free Murlan finish preserves every shared finish index and price',()=>{
 assert.deepEqual(MURLAN_TABLE_FINISH_OPTIONS.slice(0,-1),BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS);
 assert.equal(MURLAN_TABLE_FINISH_OPTIONS.at(-1).id,MURLAN_COLLECTOR_FINISH_ID);
 assert.equal(MURLAN_TABLE_FINISH_OPTIONS.at(-1).price,0);
 assert.deepEqual(MURLAN_ROYALE_DEFAULT_UNLOCKS.tableFinish,[MURLAN_COLLECTOR_FINISH_ID,'peelingPaintWeathered']);
 assert.deepEqual(MURLAN_ROYALE_STORE_ITEMS.filter(i=>i.type==='tableFinish').map(i=>[i.optionId,i.price]),BATTLE_ROYALE_SHARED_TABLE_FINISH_OPTIONS.map((i,n)=>[i.id,i.price??980+n*40]));
});
test('slim Snake reference profile preserves exact Murlan playing surface, direction radius, ground and all card support rays',()=>{
 let rays=0,trisBefore=0,trisAfter=0;
 for(const shapeOption of TABLE_SHAPE_OPTIONS){
  const arena=new THREE.Group();
  const options={arena,tableRadius:radius,tableHeight:height,shapeOption,flushPlayingSurface:true,pedestalHeightScale:.76,textures:false};
  const before=createMurlanStyleTable({...options,topThicknessScale:1}),after=createMurlanStyleTable({...options,topThicknessScale:.58});
  const feltB=before.group.children.find(o=>o.material===before.materials.surfaceMat),feltA=after.group.children.find(o=>o.material===after.materials.surfaceMat);
  assert.ok(Math.abs(before.surfaceY-after.surfaceY)<1e-12);assert.ok(Math.abs(after.surfaceY-height)<1e-12);
  assert.equal(before.radius,after.radius);
  before.group.updateMatrixWorld(true);after.group.updateMatrixWorld(true);
  const bb=new THREE.Box3().setFromObject(before.group,true),ab=new THREE.Box3().setFromObject(after.group,true);
  assert.ok(Math.abs(bb.min.y)<1e-7&&Math.abs(ab.min.y)<1e-7);
  const count=t=>t.group.children.reduce((n,m)=>n+(m.geometry?.index?.count??m.geometry?.attributes.position.count??0)/3,0);
  trisBefore+=count(before);trisAfter+=count(after);
  assert.equal(count(before),count(after));
  const ray=new THREE.Raycaster(),d=new THREE.Vector3(0,-1,0);
  for(let i=0;i<72;i++){
   const a=i*Math.PI/36;
   const v=new THREE.Vector3(Math.sin(a),0,Math.cos(a));
   for(let j=0;j<=8;j++){
     const p=v.clone().multiplyScalar(radius*.95*j/8).setY(height+1);ray.set(p,d);
     const b=ray.intersectObject(feltB,false)[0],a=ray.intersectObject(feltA,false)[0];
     assert.equal(Boolean(b),Boolean(a));
     if(b)assert.ok(Math.abs(b.point.y-a.point.y)<1e-8);
     rays++;
   }
  }
  before.dispose();after.dispose();assert.equal(arena.children.length,0);
 }
 console.log({rays,trisBefore,trisAfter});
});

