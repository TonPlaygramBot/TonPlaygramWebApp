import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { RaceEffects } from './raceEffects';
import { KartGround, fittedAxles } from './KartGround';
import type { Racer } from './simulation.mjs';
import type { KartMotion } from './KartMotion';

const state = (extra:Partial<Racer> = {}) => ({
  id:'local',kartId:'starter',x:0,z:0,yaw:0,velocityYaw:0,speed:17,
  bodyWidth:1.48,bodyLength:2,groundY:2,jumpHeight:0,acceleration:0,
  drifting:false,driftCharge:0,boosting:false,turbo:0,throttle:1,health:100,
  ...extra
} as Racer);
const visuals=new Map<string,T.Group>();

describe('Racing rear-wheel contact presentation',()=>{
  it('keeps normal rolling, all drift tiers and boost free from floating wheel beads',()=>{
    const fx=new RaceEffects(new T.PerspectiveCamera());
    try {
      const debris=fx.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
      const haze=fx.group.children.find(o=>o instanceof T.Points) as T.Points;
      const opacity=haze.geometry.getAttribute('opacity');
      for(const r of [
        state(),state({drifting:true,velocityYaw:.5}),state({drifting:true,velocityYaw:.55,driftCharge:10}),
        state({boosting:true}),state({kartId:'photon',boosting:true})
      ]){
        fx.clear();
        for(let tick=0;tick<10;tick++)fx.update(1/60,[r],visuals,r.id,false);
        expect(debris.count).toBe(0);
        expect(Array.from(opacity.array).some(value=>value>0)).toBe(r.drifting||r.boosting);
      }
    } finally {fx.dispose();}
  });

  it('keeps real bumper impacts as short contact-localized fragments instead of a rolling trail',()=>{
    const fx=new RaceEffects(new T.PerspectiveCamera());
    try {
      const r=state({impact:.7,impactNx:1,impactNz:0,impactMaterial:'concrete'});
      const debris=fx.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
      fx.crash(r);
      fx.update(.05,[r],visuals,r.id,false);
      expect(debris.count).toBe(8);
      const transform=new T.Matrix4();
      debris.getMatrixAt(0,transform);
      expect(new T.Vector3().setFromMatrixPosition(transform).x).toBeGreaterThan(r.x+.7);
      fx.update(.51,[r],visuals,r.id,false);
      expect(debris.count).toBe(0);
    } finally {fx.dispose();}
  });

  it('draws neutral planted shadows, two dark rear traces on slip, and no rubber on boost alone',()=>{
    const ground=new KartGround(),visual=new T.Group(),axles=fittedAxles([]);
    try {
      for(const mesh of [ground.shade,ground.rubber]){
        const color=(mesh.material as T.MeshBasicMaterial).color;
        expect(color.r).toBe(color.g);
        expect(color.g).toBe(color.b);
      }
      const motion={lift:0,tumble:0,wheelTravel:[0,0,0,0],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
      const frame=(z:number,changes:Partial<Racer>)=>{
        visual.position.set(0,2.13,z);ground.begin();
        ground.add(state(changes),visual,axles,motion,true,false); ground.end();
      };
      frame(0,{boosting:true});frame(1,{boosting:true});
      expect(ground.shade.count).toBe(5);
      expect(ground.rubber.count).toBe(0);
      frame(1,{drifting:true});frame(2,{drifting:true});
      expect(ground.rubber.count).toBe(2);
      frame(3,{drifting:true,airborne:true});
      expect(ground.rubber.count).toBe(2);
    } finally {
      (ground.shade.material as T.MeshBasicMaterial).map?.dispose();
      for(const mesh of [ground.shade,ground.rubber]){
        mesh.geometry.dispose();(mesh.material as T.Material).dispose();mesh.dispose();
      }
    }
  });
});
