import {expect,it} from 'vitest';
import {InstancedMesh,Matrix4,Vector3} from 'three';
import {commandArcade,kits,cancelArcade} from './arcade.mjs';
import {arcadeGrip} from './arcadeGrip.mjs';
import {begin,step} from './campaign.mjs';
import {preset} from './session.mjs';
import {tick} from './fixedClock.mjs';
import {sparkAt,throwWindow,throwSeconds,lighterPose,advanceGesture,beginIgnition} from './festivalIgnition.mjs';
import {createSurgeFX} from './surgeFX';

function start(kind:'flare'|'nova',career=true,stock=6) {
  const state=begin(0,false,{...preset('sandbox'),practice:'panel',count:30});
  const p=state.duel.player;
  p.careerLighter=career;
  p.ammo.flare=stock;
  commandArcade(state,{type:'select',kind});
  commandArcade(state,{type:'down'});
  const run=(frames:number)=>{
    for(let i=0;i<frames;i++)step(state,{x:0,y:0,action:false,sprint:false},tick);
  };
  return {state,p,run};
}

it('holds only a Career flame for seven simulation seconds after the spark, then releases once',()=>{
  const {state,p,run}=start('flare');
  run(12);
  expect(throwSeconds(p.action)).toBe(7);
  run(180);
  expect(throwSeconds(p.action)).toBe(4);
  const last=Math.ceil((sparkAt+throwWindow)/tick);
  run(last-193);
  expect(p.ammo.flare).toBe(6);
  expect(throwSeconds(p.action)).toBe(1);
  run(1);
  expect(state.elapsed-sparkAt).toBeCloseTo(7,2);
  expect(throwSeconds(p.action)).toBeUndefined();
  expect(p.ammo.flare).toBe(5);
  run(100);
  expect(p.ammo.flare).toBe(5);
},30000);

it('releases early, cancels cleanly and retains original tap and game-mode timings',()=>{
  for (const kind of ['flare','nova'] as const) for (const career of [true,false]) {
    const {state,p,run}=start(kind,career);
    const stock=p.ammo[kind];
    if (career) commandArcade(state,{type:'up'});
    run(Math.ceil(kits[kind].wind/tick)-1);
    expect(p.ammo[kind]).toBe(stock);
    run(1);
    expect(p.ammo[kind]).toBe(stock-1);
  }
  const early=start('flare');
  early.run(70);
  commandArcade(early.state,{type:'up'});
  early.run(20);
  expect(early.p.ammo.flare).toBe(5);
  const stop=start('flare');
  stop.run(60);
  cancelArcade(stop.state);
  stop.run(40);
  expect(stop.p.ammo.flare).toBe(6);
  expect(stop.p.action).toBeNull();
});

it.each([30,60,120])('keeps the deadline and the stationary hold independent of step rate (%i Hz)',hz=>{
  const action={author:-1,kind:'flare',age:0,...kits.flare};
  beginIgnition({action,careerLighter:true,ammo:{flare:4}});
  let frames=0;
  while(action.age<action.wind && frames<8*hz) {
    advanceGesture(action,true,1/hz);
    frames++;
    if (frames===hz*3) expect(action.age).toBe(sparkAt);
  }
  expect(frames).toBe(Math.ceil((throwWindow+sparkAt)*hz));
});

it('anchors the flip-top to the same palm as IK, retains each skin in flight and disposes its batches',()=>{
  const fx=createSurgeFX(),offset=new Vector3(2,.6,-2);
  const mesh=(name:string)=>fx.group.getObjectByName('Festival · '+name) as InstancedMesh;
  const origin=(name:string)=>{
    const matrix=new Matrix4();
    mesh(name).getMatrixAt(0,matrix);
    return new Vector3().setFromMatrixPosition(matrix);
  };
  try {
    for (const [i,name] of ['Flare crystal','Violet comet','Ruby lantern','Nova'].entries()) {
      const {state,p,run}=start(i===3?'nova':'flare',true,6-i);
      run(9);
      fx.update(state,false,offset);
      expect(mesh(name).count).toBe(1);
      expect(mesh('Lighter lid').count).toBe(1);
      const right=arcadeGrip(p);
      if (i!==3) {
        const left=lighterPose(p.action,right,null)!;
        const dx=left.right-right.right,df=left.forward-right.forward;
        const actual=origin('Flip lighter').sub(origin(name));
        const expected=new Vector3(dx*Math.cos(p.facing)+df*Math.sin(p.facing),left.height-right.height,
          dx*Math.sin(p.facing)-df*Math.cos(p.facing));
        expect(actual.distanceTo(expected)).toBeLessThan(1e-5);
      }
      commandArcade(state,{type:'up'});
      run(17);
      fx.update(state,false,offset);
      expect(mesh('Flip lighter').count).toBe(0);
      expect(mesh(name).count).toBe(1);
      if (i<3) expect(state.duel.shots[0]?.action.skin).toBe(i);
    }
  } finally { fx.dispose(); }
  expect(fx.group.children).toHaveLength(0);
});
