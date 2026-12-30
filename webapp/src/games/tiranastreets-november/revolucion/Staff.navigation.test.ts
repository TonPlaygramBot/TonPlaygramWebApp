import {expect,it} from 'vitest';
import {InstancedMesh,Matrix4,Vector3} from 'three';
import {careerKits,gripPoint,startArcade} from './arcade.mjs';
import {staffReach,batReach,staffTip} from './arcadeGrip.mjs';
import {createArcadeEffects} from './arcadeEffects';
import {marchHands} from '../street-career/city/marchHands.mjs';

it.each(['staff','bat'] as const)('keeps both grips on the %s throughout a turn',kind=>{
  const name=kind==='staff' ? 'Career · Bisht lopate':'Career · Shkop bejsbolli';
  const fx=createArcadeEffects(),actor={x:-1.7,z:5.4},offset=new Vector3(0,3.7,0);
  expect(fx.group.getObjectByName(name)).toBeUndefined();
  const p=startArcade(null,{officers:[],support:[],followers:[]}).player;
  p.selected=kind;
  p.ammo[kind]=1;
  fx.carry(actor,p,true,false,offset);
  const mesh=fx.group.getObjectByName(name) as InstancedMesh;
  const mat=new Matrix4();
  let disposed=0;
  mesh.geometry.addEventListener('dispose',()=>disposed++);
  for (const calm of [true,false]) for (let i=0;i<58;i++) {
    p.facing=i*.11;
    p.pitch=.48*Math.cos(i*.4);
    const age=i/60;
    Object.assign(p,{action:{kind,age,spent:age>=.26,...careerKits[kind]}});
    fx.carry(actor,p,true,calm,offset);
    expect(mesh.visible).toBe(true);
    expect(mesh.count).toBe(1);
    mesh.getMatrixAt(0,mat);
    const hand=gripPoint(actor,p),tip=staffTip(hand,p);
    const pose=marchHands(p,calm);
    expect(pose.open).toBe(false);
    const {right,height,forward}=pose.left!;
    const c=Math.cos(p.facing),s=Math.sin(p.facing);
    const support={x:actor.x+c*right+s*forward,y:height,z:actor.z+s*right-c*forward};
    for (const [k,point] of [[0,hand],[.18,support],[kind==='staff'?staffReach:batReach,tip]] as const) {
      const transformed=new Vector3(0,k,0).applyMatrix4(mat).sub(offset);
      expect(transformed.distanceTo(new Vector3(point.x,point.y,point.z))).toBeLessThan(.00001);
    }
  }
  p.action=p.selected=null;
  fx.carry(actor,p,true,false);
  expect(mesh.visible).toBe(false);
  fx.dispose();
  expect(disposed).toBe(1);
});
