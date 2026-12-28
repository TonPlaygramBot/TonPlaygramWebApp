import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { RaceEffects } from './raceEffects';
import { RaceCombatEffects } from './RaceCombatEffects';
import { createRaceCombat } from './raceCombat.mjs';
import type { Racer, Track } from './simulation.mjs';

const kart = {
  id:'local', slot:0, kartId:'starter', x:0, z:0, yaw:0, velocityYaw:0, speed:17,
  bodyWidth:1.48, bodyLength:2, groundY:0, jumpHeight:0, health:100,
  impact:.8, impactNx:1, impactNz:0, impactMaterial:'metal'
} as Racer;

describe('Racing idle effects', () => {
  it.each([30,60,120])('sleeps after expiry and wakes on contact at %i Hz', hz => {
    const fx = new RaceEffects(new T.PerspectiveCamera());
    const smoke = fx.group.children.find(o => o instanceof T.Points) as T.Points;
    const debris = fx.group.children.find(o => o instanceof T.InstancedMesh) as T.InstancedMesh;
    const visuals = new Map<string,T.Group>();
    const frame = (r = kart) => fx.update(1/hz,[r],visuals,r.id,false);
    const versions = () => [
      ...Object.values(smoke.geometry.attributes).map(a => (a as T.BufferAttribute).version),
      debris.instanceMatrix.version,debris.instanceColor?.version
    ];
    const checkIdle = () => {
      const idle = versions();
      for(let i=0;i<hz;i++) frame();
      expect(versions()).toEqual(idle);
      expect(smoke.visible || debris.visible).toBe(false);
      expect(smoke.geometry.drawRange.count).toBe(0);
      expect(debris.count).toBe(0);
    };
    try {
      checkIdle();
      frame({...kart,airborne:true});
      frame({...kart,airborne:false,landingImpact:.7});
      expect(smoke.visible).toBe(true);
      expect(smoke.geometry.drawRange.count).toBe(6);
      fx.crash(kart);
      frame();
      expect(debris.visible).toBe(true);
      expect(debris.count).toBeGreaterThan(0);
      for(let i=0;i<hz;i++) frame();
      checkIdle();
      // Each boost tick alone is below one particle. Credit must accumulate while hidden.
      for(let i=0;i<Math.ceil(hz/18);i++) frame({...kart,boosting:true});
      expect(smoke.geometry.drawRange.count).toBe(1);
      fx.clear();
      checkIdle();
      fx.update(1/hz,[kart],visuals,kart.id,false,x => x<0?1:0);
      expect(smoke.visible).toBe(true);
      expect(smoke.geometry.drawRange.count).toBeGreaterThan(0);
    } finally { fx.dispose(); }
  });

  it('contains every live particle when the slot cursor wraps, retaining submission order', () => {
    const fx = new RaceEffects(new T.PerspectiveCamera());
    const mesh = fx.group.children.find(o => o instanceof T.Points) as T.Points;
    const { opacity } = mesh.geometry.attributes;
    const racers = Array.from({length:5},(_,i) => ({...kart,id:String(i),boosting:true}));
    const visuals = new Map<string,T.Group>();
    let wrapped = false;
    try {
      for(let i=0;i<36;i++){
        fx.update(.1,racers,visuals,kart.id,false);
        const first = opacity.array.findIndex(v => v>0);
        let last = opacity.count-1;
        while(last>=0 && opacity.getX(last)===0) last--;
        expect(mesh.geometry.drawRange).toEqual({start:first,count:last-first+1});
        if(first===0 && last===opacity.count-1) wrapped = true;
      }
      expect(wrapped).toBe(true);
    } finally { fx.dispose(); }
  });

  it('only publishes populated combat batches and wakes them again after clear', () => {
    const fx = new RaceCombatEffects();
    const track = {width:4,length:96,points:[{x:0,z:0},{x:0,z:24},{x:24,z:24},{x:24,z:0}]} as Track;
    const racers = [{...kart}];
    const state = createRaceCombat(track,racers,kart.id);
    const batches = fx.group.children as T.InstancedMesh[];
    const active = () => batches.filter(b => b.visible);
    try {
      for(const p of state.pickups) p.cooldown = 1;
      fx.update(state,racers,track);
      expect(active()).toHaveLength(0);
      expect(batches.every(b => b.instanceMatrix.version===0)).toBe(true);
      state.player.shieldActive = true;
      fx.update(state,racers,track);
      expect(active()).toHaveLength(1);
      const [shield] = active();
      const versions = () => [shield.instanceMatrix.version,shield.instanceColor?.version];
      const before = versions();
      fx.clear();
      expect(active()).toHaveLength(0);
      state.player.shieldActive = false;
      fx.update(state,racers,track);
      expect(versions()).toEqual(before);
      state.player.shieldActive = true;
      fx.update(state,racers,track);
      expect(versions()).toEqual(before.map(v => v!+1));
      expect(shield.visible).toBe(true);
      expect(shield.count).toBe(1);
    } finally { fx.dispose(); }
  });
});
