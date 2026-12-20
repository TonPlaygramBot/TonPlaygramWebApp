import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from '../webapp/node_modules/typescript/lib/typescript.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {STEP,makeTrack,createRacer,stepRace} from '../webapp/src/games/kartroyale/simulation.mjs';
import {sampleCircuitDistance} from '../webapp/src/games/kartroyale/circuitMetrics.mjs';
import {raceItemPickups,RACE_ITEM_RULES} from '../webapp/src/games/kartroyale/raceItems.mjs';
let code=ts.transpileModule(readFileSync(new URL('../webapp/src/games/kartroyale/RaceItemEffects.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
for(const [from,to] of [['three','../webapp/node_modules/three/build/three.module.js'],['./raceItems.mjs','../webapp/src/games/kartroyale/raceItems.mjs'],['./racingSurface.mjs','../webapp/src/games/kartroyale/racingSurface.mjs']])code=code.replace(`'${from}'`,JSON.stringify(new URL(to,import.meta.url).href));
const {RaceItemEffects}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function batch(effects,name){
 const mesh=effects.group.getObjectByName(name);
 assert.ok(mesh?.isInstancedMesh,'Missing batch: '+name);
 return mesh;
}
test('bounded item visuals match cooldown, shield and authoritative rocket heading',()=>{
 const track=makeTrack('skanderbeg'),me=createRacer(track,'you','You',0),effects=new RaceItemEffects();
 effects.update([me],me,track,2,true);
 const boxes=batch(effects,'Race pickup boxes'),rings=batch(effects,'Race pickup rings');
 const rockets=batch(effects,'Arcade rocket shell'),flames=batch(effects,'Arcade rocket exhaust');
 const shields=batch(effects,'Race item shields'),traps=batch(effects,'Tire trap arcade markers');
 const count=raceItemPickups(track).length;
 assert.equal(boxes.count,count);assert.equal(rings.count,count);
 me.itemCooldowns={[raceItemPickups(track)[0].id]:10};me.itemShield=2;
 me.itemRocket={id:1,x:0,y:3,z:0,vx:52,vz:0,life:1};
 effects.update([me],me,track,3,true);
 assert.equal(traps.count,0);assert.equal(rings.count,count-1);
 assert.equal(boxes.count,count-1);assert.equal(shields.count,1);assert.equal(rockets.count,1);assert.equal(flames.count,1);
 const matrix=new T.Matrix4();rockets.getMatrixAt(0,matrix);
 const forward=new T.Vector3(0,1,0).transformDirection(matrix);
 assert.ok(forward.x>.999);assert.ok(Math.abs(forward.z)<1e-5);
 assert.equal(new T.Vector3().setFromMatrixPosition(matrix).y,3);
 const before=effects.group.children.length;
 for(let i=0;i<100;i++)effects.update([me],me,track,4+i/60,false);
 assert.equal(effects.group.children.length,before);
 effects.dispose();
});

test('a live pickup, one tap and a kart impact drive the matching Three.js instances',t=>{
 const track=makeTrack('tirana-prokop-mima');
 const pickup=raceItemPickups(track).find(p=>p.kind==='rocket'&&
   Math.cos(sampleCircuitDistance(track,p.distance+10).yaw-p.yaw)>.999);
 assert.ok(pickup,'the circuit needs a rocket on an open straight');
 const me=createRacer(track,'you','You',0,false,pickup);
 const rival=createRacer(track,'rival','Rival',1,false,sampleCircuitDistance(track,pickup.distance+10));
 me.speed=12;
 let hits=0;
 const effects=new RaceItemEffects(()=>({spawn(){hits++;},update(){},reset(){},dispose(){}}));
 t.after(()=>effects.dispose());
 const field=[me,rival],rocket=batch(effects,'Arcade rocket shell');
 const plume=batch(effects,'Arcade rocket exhaust'),trail=batch(effects,'Arcade rocket trail');
 let time=2;
 function tick(){
  time+=STEP;
  stepRace(field,track,STEP,time,'pro',{localTrackRivals:true,localSteeringPolish:true});
  effects.update(field,me,track,time);
 }
 tick();
 assert.equal(me.raceItem,'rocket');
 assert.equal(rocket.count,0);
 me.input.useItem=true;
 tick();
 assert.equal(me.raceItem,null);
 assert.equal(rocket.count,1);
 assert.equal(plume.count,1);
 assert.equal(trail.count,1);
 const matrix=new T.Matrix4();
 rocket.getMatrixAt(0,matrix);
 const p=me.itemRocket;
 const forward=new T.Vector3(0,1,0).transformDirection(matrix);
 assert.ok(forward.distanceTo(new T.Vector3(p.vx,0,p.vz).normalize())<1e-5);
 assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(new T.Vector3(p.x,p.y,p.z))<.001);
 me.input.useItem=false;
 for(let i=0;i<30&&me.itemRocket;i++)tick();
 assert.equal(me.itemRocket,null);
 assert.equal(rival.health,100-RACE_ITEM_RULES.hitDamage);
 assert.equal(hits,1);
 assert.equal(rocket.count,0);
 assert.equal(plume.count,0);
 assert.ok(trail.count>0);
 for(let i=0;i<20;i++)tick();
 assert.equal(hits,1);
 assert.equal(trail.count,0);
});
