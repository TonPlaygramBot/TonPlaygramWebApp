import { describe, expect, it } from 'vitest';
import type { Racer } from './simulation.mjs';
import { KartMotion, chassisImpactTravel, kartWheelRate } from './KartMotion';
import { TyreSmoke, kartSmokeCue } from './tyreSmoke';

const kart = (overrides: Partial<Racer>={}): Racer => ({
  id:'motion-fx-kart', kartId:'starter', slot:0, x:0, z:0, groundY:3, jumpHeight:0,
  speed:15, yaw:0, velocityYaw:0, yawRate:0, acceleration:0, health:100,
  rollTime:0, throttle:0, steering:0, boost:0, turbo:0, airborne:false,
  ...overrides
} as Racer);
describe('Racing kart contact animation', () => {
  it('rolls equally straight, splits inside/outside rates in turns and rolls backwards in reverse', () => {
    const straight=kart();
    expect(kartWheelRate(straight,0,0,.28)).toBe(kartWheelRate(straight,1,0,.28));
    const turning=kart({yawRate:1.5});
    expect(kartWheelRate(turning,2,0,.28)).toBeLessThan(kartWheelRate(turning,3,0,.28));
    expect(kartWheelRate(kart({speed:-7}),2,0,.28)).toBeLessThan(0);
  });
  it('visually slows a locking rear wheel more than its corresponding front', () => {
    const locking=kart({braking:true,acceleration:-24});
    expect(kartWheelRate(locking,2,0,.28)).toBeLessThan(kartWheelRate(locking,0,0,.28));
  });
  it('filters tyre markings at the individual wheel speed through braking, reverse and a stop',()=>{
    for(const fps of [30,60,120]){
      const motion=new KartMotion();
      const held=Object.freeze(kart({speed:18,braking:true,acceleration:-24}));
      motion.update(held,1/fps,.2);
      expect(motion.tyreBlur(0)).toBeGreaterThan(.85);
      expect(motion.tyreBlur(2)).toBeLessThan(.2);
      const rear=motion.tyreBlur(2);
      motion.update(held,0,.2);
      expect(motion.tyreBlur(2)).toBe(rear);
      motion.update(kart({speed:-7}),1/fps,.2);
      expect(motion.tyreBlur(2)).toBeCloseTo(.475,3);
      motion.update(kart({speed:0}),1/fps,.2);
      expect(motion.tyreBlur(2)).toBe(0);
    }
  });
  it('carries spin through flight at 30 and 120 FPS and supports reduced-motion pose', () => {
    for(const fps of [30,120]){
      const motion=new KartMotion();
      motion.update(kart(),1/fps);
      const before=motion.wheelAngles[0], flying=Object.freeze(kart({airborne:true,speed:0}));
      motion.update(flying,1/fps);
      expect(motion.wheelAngles[0]).toBeGreaterThan(before);
      expect(flying.speed).toBe(0);
    }
    const reduced=new KartMotion();
    reduced.update(kart({yawRate:2,steering:.4}),1/60,.28,true);
    expect(new Set(reduced.wheelAngles).size).toBe(1);
  });
  it('compresses briefly before rebounding without changing contact physics', () => {
    expect(chassisImpactTravel(.06)).toBeLessThan(0);
    expect(chassisImpactTravel(.24)).toBeGreaterThan(0);
    expect(chassisImpactTravel(.81)).toBe(0);
    expect(Math.abs(chassisImpactTravel(.07))).toBeLessThan(.074);
  });
});
describe('kart contact and engine smoke', () => {
  it('responds to contact, damage and power without smoke at idle or in flight', () => {
    expect(kartSmokeCue(kart({speed:0}))).toBeNull();
    expect(kartSmokeCue(kart({drifting:true,velocityYaw:.4}))?.kind).toBe(0);
    expect(kartSmokeCue(kart({braking:true,acceleration:-22}))?.kind).toBe(0);
    expect(kartSmokeCue(kart({airborne:true,drifting:true})) ).toBeNull();
    const damage=kart({health:12});
    expect(kartSmokeCue(damage)?.kind).toBe(2);
    expect(kartSmokeCue(damage,true)!.rate).toBeLessThan(kartSmokeCue(damage)!.rate);
    expect(kartSmokeCue(kart({turbo:1,throttle:1}))?.kind).toBe(1);
    expect(kartSmokeCue(kart({turbo:1,throttle:1,kartId:'photon'}))).toBeNull();
    expect(kartSmokeCue(kart({x:NaN,health:1}))).toBeNull();
  });
  it('reuses one 192-particle pool and places tyre cues just above the road', () => {
    const smoke=new TyreSmoke();
    smoke.update(.1,[kart({drifting:true,velocityYaw:.4})]);
    const alpha=smoke.mesh.geometry.getAttribute('opacity'), positions=smoke.mesh.geometry.getAttribute('position');
    expect(alpha.count).toBe(192);
    expect(alpha.getX(0)).toBeGreaterThan(0);
    expect(positions.getY(0)).toBeGreaterThan(3);
    expect(positions.getY(0)).toBeLessThan(3.2);
    smoke.clear();
    expect(Array.from(alpha.array).every(a=>a===0)).toBe(true);
    smoke.dispose();
  });
});
