// @vitest-environment node
import * as T from 'three';
import {expect,test} from 'vitest';
import {AgedHousingLayer} from '../../tirana-city-source/AgedHousingLayer';
import {AGED_HOUSING} from '../../tirana-city-source/housingRegistry.mjs';
import {KIT} from '../../tirana-regional-detail/kitData';
import {RooftopLeaks} from './RooftopLeaks';
import {StreetWorld} from './spatialCore.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {STARTER_WEAPON} from '../shared/weapons.mjs';
import {createState,FREE_ROAM,type State} from '../shared/engine.mjs';
import {traceShot,tankBetween} from './shotCore.mjs';

const forward={x:0,y:0,z:-1};
const blank=()=>({group:new T.Group()});

test('a real Career shot opens only the visible apartment tank side and cannot refill it',()=>{
  const b=AGED_HOUSING.find(b=>String(b.id)==='449528535');
  const apartments=new AgedHousingLayer([b],false);
  apartments.update(0,b);
  const scene=new T.Scene(),jets=new RooftopLeaks(scene,apartments,blank(),blank());
  const state=createState([{id:'local',name:'Player'}],FREE_ROAM.id,'solo');
  state.npcs=[];state.cars=[];state.traffic=[];state.units=[];
  const sim=new StreetSimulation(state,new StreetWorld([],false),{streetKitOnly:true,civicWalk:false});
  sim.player.weapon=STARTER_WEAPON;
  sim.player.inventory[STARTER_WEAPON]={ammo:3,reserve:0};
  const tank=b.tanks.reduce((m:{z:number},t:{z:number})=>t.z>m.z?t:m);
  const y=b.h+.22+tank.height*.49;
  Object.assign(sim.player,{x:tank.x+.02,z:tank.z+3,nextShot:0,reloadAt:0});
  Object.assign(sim.body,{y:y-sim.body.eye,yaw:0,pitch:0,aim:true,action:null});
  jets.update(sim);
  const shot=()=>traceShot(sim.world,sim.eye(),forward,10,[],[]).hit;
  expect(shot().kind).toBe('roof-tank');
  const rays=new T.Raycaster(new T.Vector3(sim.eye().x,y,sim.eye().z),new T.Vector3(0,0,-1));
  apartments.group.updateMatrixWorld(true);
  const face=rays.intersectObject(apartments.group,true)[0];
  expect(face.distance).toBeCloseTo(shot().distance,4);
  expect(scene.children).toHaveLength(0);
  (sim as StreetSimulation & {fire():void}).fire();
  expect(state.effects.map(e=>e.hitKind??e.kind)).toContain('roof-tank');
  const hit=state.effects.find(e=>e.hitKind==='roof-tank')!;
  expect(hit.objectId).toBe(shot().objectId);
  state.elapsed+=.6;jets.update(sim);
  const mesh=scene.children[0] as T.InstancedMesh;
  expect(mesh.count).toBe(25);
  const m=new T.Matrix4();
  mesh.getMatrixAt(0,m);
  expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(new T.Vector3(hit.x,hit.y!,hit.z))).toBeLessThan(.1);
  expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
  state.elapsed+=1;jets.update(sim,true);
  expect(mesh.count).toBe(13);
  apartments.group.visible=false;
  jets.update(sim);
  expect(mesh.visible).toBe(false);
  expect(shot().kind).toBe('air');
  apartments.group.visible=true;
  state.elapsed+=16;jets.update(sim);
  expect(mesh.visible).toBe(false);
  state.effects.push({...hit,id:++state.effectSeq,at:state.elapsed});
  state.elapsed+=.6;jets.update(sim);
  expect(mesh.visible).toBe(false);
  // Water below the first breach remains available at a lower puncture.
  const lower={...sim.eye(),y:y-.35};
  sim.combat.streetImpact(traceShot(sim.world,lower,forward,10,[],[]).hit,'ink',forward);
  state.elapsed+=.2;jets.update(sim);
  expect(mesh.visible).toBe(true);
  jets.dispose();
  expect(shot().kind).toBe('air');
  expect(scene.children).toHaveLength(0);
  apartments.dispose();
},30000);

test('matches the regional Blender shell and quarter instances without piercing intervening cover or changing other modes',()=>{
  const roof=20;
  const make=(geometry:T.BufferGeometry,matrix:T.Matrix4)=>{
    const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),1);
    mesh.setMatrixAt(0,matrix);mesh.instanceMatrix.needsUpdate=true;
    return {...blank(),roofTankBatch:mesh};
  };
  const reg=make(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(KIT.tank.positions,3)),
    new T.Matrix4().makeTranslation(0,roof+.04,0));
  const quarter=make(new T.CylinderGeometry(.5,.5,1,10),
    new T.Matrix4().makeTranslation(4,roof+.54,0).scale(new T.Vector3(.82,1.02,.82)));
  const state={mode:'solo',effectSeq:0,elapsed:0,effects:[]} as unknown as State;
  const sim={state,world:new StreetWorld([],false)};
  const layer=new RooftopLeaks(new T.Scene(),blank(),reg,quarter);
  const from={x:.06,y:roof+.66,z:3};
  layer.update(sim);
  for(const model of [reg,quarter]){
    const expected=new T.Raycaster(new T.Vector3(from.x,from.y,from.z),new T.Vector3(0,0,-1))
      .intersectObject(model.roofTankBatch)[0];
    const hit=traceShot(sim.world,from,forward,4,[],[]).hit;
    expect(hit.kind).toBe('roof-tank');
    expect(hit.distance).toBeCloseTo(expected.distance,4);
    expect(tankBetween(sim.world,from,{...from,z:1})).toBeUndefined();
    expect(tankBetween(sim.world,from,{...from,z:0})?.kind).toBe('roof-tank');
    from.x+=4;
  }
  from.x=0;
  const covered={state,world:new StreetWorld([{id:'cover',p:[[-1,1],[1,1],[1,2],[-1,2]],h:25}],false)};
  layer.update(covered);
  expect(traceShot(covered.world,from,forward,5,[],[]).hit.objectId).toBe('cover');
  expect(traceShot(sim.world,from,forward,5,[],[]).hit.kind).toBe('air');
  state.mode='royale-local-3d';
  layer.update(sim);
  expect(traceShot(sim.world,from,forward,5,[],[]).hit.kind).toBe('air');
  layer.dispose();
});
