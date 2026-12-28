import * as T from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { commandArcade, startArcade, kits, gripPoint, novaPulses, type Action, type Effect, type Shot } from './arcade.mjs';
import type { CrowdAgent } from './crowdSim.mjs';
import { begin, step } from './campaign.mjs';
import { tick } from './fixedClock.mjs';
import { preset } from './session.mjs';
import { createSurgeFX } from './surgeFX';
import { novaFrame } from './arcadeGrip.mjs';
import { starStart, starSpacing, starCount } from './festivalStick';
import { pulseInterval } from './streetStatus.mjs';
import { novaFlight, novaColour } from './nova.mjs';

const start = () => ({
  elapsed: 1.4,
  player: { x: 3.7, z: -5.4 },
  duel: startArcade(null, { officers: [], support: [], followers: [] })
});

function action(kind: 'nova' | 'flare'): Action {
  return {
    ...kits[kind], kind, author: -1, id: 3, age: .51, phase: 'active', charge: 0,
    time: 0, spent: true, pulses: 2, resolved: false, targets: [], hand: null
  };
}

function shot(kind: 'nova' | 'flare'): Shot {
  return {
    kind, action: action(kind), age: .2, life: 2.4, resting: false,
    x: 2, y: 1.7, z: -9, vx: .3, vy: .2, vz: -16, gravity: kind === 'nova' ? 0 : 12
  };
}

function effect(kind: 'nova' | 'flare'): Effect {
  return {
    kind, id: 3, author: -1, x: 2, y: .86, z: -10, age: .21, result: 'hit',
    material: 'wall', dx: 0, dz: -1, target: null, time: 0, points: 0
  };
}

const zone = { kind: 'flare' as const, id: 3, author: -1, x: 2, y: .015, z: -10, age: .6, radius: 1.8, life: 3.2 };
let fx: ReturnType<typeof createSurgeFX>;
let s: ReturnType<typeof start>;
const pool = (name: string) => fx.group.getObjectByName('Festival · ' + name) as T.InstancedMesh;
const data = (mesh: T.InstancedMesh) => mesh.instanceMatrix.array.slice(0, mesh.count * 16);
const origin = (mesh: T.InstancedMesh) => new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(data(mesh)));

beforeEach(() => { fx = createSurgeFX(); s = start(); });
afterEach(() => fx.dispose());

it('skips non-surge arcade items and zones without allocating a draw pool', () => {
  s.duel.player.selected = 'bloom';
  s.duel.zones.push({ ...zone, kind: undefined });
  s.duel.shots.push({ ...shot('nova'), kind: 'ink' });
  s.duel.effects.push({ ...effect('flare'), kind: 'pad' });
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
  expect(fx.group.children).toHaveLength(0);
});

it('uses the shared hand position, keeps Nova through its pulses and hides the spent flask', () => {
  const p = s.duel.player;
  p.facing = 1.18;
  p.selected = 'nova';
  p.action = action('nova');
  p.ammo.nova = 0;
  fx.update(s, false);
  const hand = gripPoint(s.player, p);
  expect(origin(pool('Nova')).distanceTo(new T.Vector3(hand.x, hand.y, hand.z))).toBeLessThan(1e-5);
  p.selected = 'flare';
  p.action = action('flare');
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
  p.action = null;
  fx.update(s, false);
  expect(pool('Flare trim').count).toBe(1);
  expect(data(pool('Flare trim'))).toEqual(data(pool('Flare crystal')));
  p.ammo.flare = 0;
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
});

it('moves the light stick with the hand during a swap while the projectile stays on course',()=>{
  s.duel.player.selected='nova';
  s.duel.player.facing=.74;
  s.duel.shots.push(shot('flare'));
  fx.update(s,false);
  const stick=origin(pool('Nova')), flask=origin(pool('Flare crystal'));
  const offset=new T.Vector3(.17,-.12,.23);
  fx.update(s,false,offset);
  expect(origin(pool('Nova')).distanceTo(stick.add(offset))).toBeLessThan(1e-5);
  expect(origin(pool('Flare crystal')).distanceTo(flask)).toBeLessThan(1e-5);
});

it('follows every pulse of a full charge and clears after a kit change', () => {
  const state = begin(0, false, { ...preset('sandbox'), practice: 'panel', count: 30 });
  commandArcade(state, { type: 'select', kind: 'nova' });
  commandArcade(state, { type: 'down' });
  commandArcade(state, { type: 'up' });
  const seen = new Set<number>();
  const launched = new Map<number,number>();
  const duration = kits.nova.wind + kits.nova.active + kits.nova.follow + kits.nova.recovery;
  for (let i = 0; i < Math.ceil((duration+.2)/tick); i++) {
    step(state, { x: 0, y: 0, action: false, sprint: false }, tick);
    fx.update(state, false);
    for (const b of state.duel.shots) {
      if (b.kind!=='nova' || launched.has(b.action.id)) continue;
      const beat=launched.size;
      expect(b.action.novaBeat).toBe(beat);
      expect(b.action.time).toBeCloseTo(kits.nova.wind+beat*pulseInterval,2);
      expect(b.gravity).toBe(2*novaFlight(beat).lift);
      launched.set(b.action.id,beat);
    }
    for (const impact of state.duel.effects) {
      if (impact.kind !== 'nova' || seen.has(impact.id)) continue;
      expect(impact.novaBeat).toBe(launched.get(impact.id));
      expect(pool('Stardust').count).toBeGreaterThan(0);
      expect(pool('Nova').count).toBe(1);
      seen.add(impact.id);
    }
  }
  expect(seen.size).toBe(novaPulses);
  expect(launched.size).toBe(24);
  commandArcade(state, { type: 'select', kind: 'ink' });
  step(state, { x: 0, y: 0, action: false, sprint: false }, tick);
  fx.update(state, false);
  expect(fx.group.visible).toBe(false);
  expect(fx.group.children.every(m => (m as T.InstancedMesh).count === 0)).toBe(true);
});

it('opens a skyward shot on its flight clock without creating a contact, zone or point',()=>{
  const state=begin(0,false,{...preset('sandbox'),count:30});
  commandArcade(state,{type:'select',kind:'nova'});
  commandArcade(state,{type:'aim',x:0,y:.73});
  commandArcade(state,{type:'down'});
  commandArcade(state,{type:'up'});
  const advance=()=>step(state,{x:0,y:0,action:false,sprint:false},tick);
  for(let i=0;i<18;i++) advance();
  const b=state.duel.shots.find(item=>item.action.novaBeat===0)!;
  expect(b.life).toBeLessThan(1.3);
  const time=b.life-b.age;
  const end=new T.Vector3(b.x+b.vx*time,b.y+(b.vy-b.gravity*time/2)*time,b.z+b.vz*time);
  commandArcade(state,{type:'cancel'});
  for(let i=0;i<Math.ceil(time/tick);i++) advance();
  const result=state.duel.effects.find(e=>e.id===b.action.id)!;
  expect(result).toMatchObject({airburst:true,result:'miss',material:'',target:null,points:0});
  expect(end.distanceTo(new T.Vector3(result.x,result.y,result.z))).toBeLessThan(.0001);
  expect(state.duel.zones).toHaveLength(0);
  expect(state.duel.score).toBe(0);
  fx.update(state,false);
  expect(pool('Stardust').count).toBeGreaterThan(0);
});

it('renders the flight, first impact, circle and final expiry from simulation time only', () => {
  s.duel.shots.push(shot('nova'), shot('flare'));
  fx.update(s, false);
  expect(pool('Flare crystal').count).toBe(1);
  expect(pool('Firelight').count).toBeGreaterThan(6);
  s.duel.shots.length = 0;
  s.duel.effects.push(effect('flare'));
  s.duel.zones.push({ ...zone });
  fx.update(s, false);
  expect(pool('Flare crystal').count).toBe(0);
  expect(pool('Stardust').count).toBeGreaterThan(20);
  expect(pool('Sun circles').count).toBe(1);
  expect(data(pool('Sun circles'))[0]).toBeCloseTo(zone.radius);
  const held = data(pool('Firelight'));
  fx.update(s, false);
  expect(data(pool('Firelight'))).toEqual(held);
  s.duel.zones[0].age += .2;
  fx.update(s, false);
  expect(data(pool('Firelight'))).not.toEqual(held);
  s.duel.effects[0].age = .7;
  s.duel.zones[0].age = zone.life;
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
});

it('keeps the readable ring and flask with reduced motion, suppressing spin, sparks and smoke', () => {
  s.duel.zones.push({ ...zone });
  s.duel.shots.push(shot('flare'));
  s.duel.effects.push(effect('nova'));
  fx.update(s, false);
  const count = pool('Firelight').count;
  fx.update(s, true);
  expect(pool('Stardust').count).toBe(0);
  expect(pool('Sun circles').count).toBe(1);
  expect(pool('Firelight').count).toBeLessThan(count);
  const glass = data(pool('Flare crystal'));
  const lights = data(pool('Firelight'));
  s.duel.zones[0].age += .43;
  s.duel.shots[0].age += .19;
  s.elapsed += .46;
  fx.update(s, true);
  expect(data(pool('Flare crystal'))).toEqual(glass);
  expect(data(pool('Firelight'))).toEqual(lights);
});

it('leaves fire visible without a red or yellow pavement decal in Free Protest', () => {
  s.duel.zones.push({...zone});
  for (const calm of [true,false]) {
    fx.update({...s,session:{mode:'free'}},calm);
    expect(pool('Sun circles').count).toBe(0);
    expect(pool('Firelight').count).toBeGreaterThan(0);
    expect(s.duel.zones[0]).toEqual(zone);
    fx.update(s,calm);
    expect(pool('Sun circles').count).toBe(1);
  }
});

it('follows a burning officer after the projectile expires and clears the uniform at extinction',()=>{
  const frame=begin(0,false,preset('free'));
  const officer=frame.duel.actors[0], v=officer.duel;
  v.flareCue=4;
  v.flareSources=[1];
  fx.update(frame,false);
  const lights=pool('Firelight'), first=origin(lights), count=lights.count;
  expect(first.y).toBeGreaterThan(.55);
  expect(count).toBeGreaterThan(0);
  officer.x+=2;
  v.flareSources.push(2);
  fx.update(frame,false);
  expect(lights.count).toBeGreaterThan(count);
  expect(origin(lights).x-first.x).toBeCloseTo(2);
  expect(pool('Sun circles').count).toBe(0);
  v.flareCue=0;
  fx.update(frame,false);
  expect(fx.group.visible).toBe(false);
});

it('keeps attached effects on their moving props, without a second floor circle', () => {
  const truck = { ...zone, attached:'vehicle' as const, yaw:.65, owner:'black', life:6 };
  const bin = { ...zone, attached:'bin' as const, owner:'bin-2', life:6, x:-4 };
  s.duel.zones.push(truck, bin);
  fx.update(s, false);
  const glow = pool('Firelight');
  expect(pool('Sun circles').count).toBe(0);
  expect(pool('Stardust').count).toBeGreaterThan(0);
  const lights = data(glow);
  fx.update(s, false);
  expect(data(glow)).toEqual(lights);
  truck.x += 1;
  fx.update(s, false);
  expect(origin(glow).x).toBeCloseTo(lights[12] + 1);
  expect(data(glow).at(-4)).toBe(lights.at(-4));
  fx.update(s, true);
  expect(glow.count).toBeGreaterThan(0);
  expect(pool('Stardust').count).toBe(0);
  truck.age = bin.age = 6;
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
});

it('uses the contact point for the burst, including blocked hits, and varies Nova colours', () => {
  const contact = effect('flare');
  contact.material = 'shield';
  contact.result = 'blocked';
  s.duel.effects.push(contact);
  fx.update(s, false);
  const glow = pool('Firelight');
  expect(origin(glow).distanceTo(new T.Vector3(contact.x,contact.y,contact.z))).toBeLessThan(1e-5);
  expect(pool('Stardust').count).toBeGreaterThan(0);
  const radius = data(glow)[0];
  contact.material = 'metal';
  contact.result = 'hit';
  fx.update(s, false);
  expect(data(glow)[0]).toBeGreaterThan(radius);
  contact.result = 'interrupted';
  fx.update(s, false);
  expect(fx.group.visible).toBe(false);
  const pulse = effect('nova');
  s.duel.effects.push(pulse);
  fx.update(s, false);
  const tint = () => glow.instanceColor!.array.slice(0,3);
  const first = tint();
  pulse.id++;
  fx.update(s, false);
  expect(tint()).not.toEqual(first);
});

it('caps all batches under load, reuses the meshes and frees every resource once', () => {
  s.duel.player.selected = 'flare';
  for (let i = 0; i < 14; i++) s.duel.shots.push(shot('nova'));
  for (let i = 0; i < 16; i++) s.duel.effects.push(effect('nova'));
  for (let i = 0; i < 6; i++) s.duel.zones.push({ ...zone });
  fx.update(s, false);
  const meshes = [...fx.group.children] as T.InstancedMesh<T.BufferGeometry, T.Material>[];
  expect(meshes.length).toBeLessThanOrEqual(6);
  const release = meshes.flatMap(m => [vi.spyOn(m,'dispose'), vi.spyOn(m.geometry,'dispose'), vi.spyOn(m.material,'dispose')]);
  const firelight = pool('Firelight').material as T.ShaderMaterial;
  const grain: T.DataTexture = firelight.uniforms.grain.value;
  expect(grain.image.data).toHaveLength(128*128);
  release.push(vi.spyOn(grain,'dispose'));
  fx.update(s, false);
  for (const m of meshes) {
    expect(fx.group.children).toContain(m);
    expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
    expect(data(m).every(Number.isFinite)).toBe(true);
  }
  fx.dispose();
  fx.dispose();
  fx.update(s, false);
  expect(fx.group.children).toHaveLength(0);
  for (const spy of release) expect(spy).toHaveBeenCalledTimes(1);
});

it('animates a spherical bloom, delayed twin rings and a falling crown at the same contact', () => {
  const pulse = { ...effect('nova'), y: 3 };
  s.duel.effects.push(pulse);
  const sample = (id: number, age: number) => {
    Object.assign(pulse, { id, age });
    const before = { ...pulse };
    fx.update(s, false);
    expect(pulse).toEqual(before);
    expect(origin(pool('Firelight')).toArray()).toEqual([pulse.x,pulse.y,pulse.z]);
    const chips = pool('Stardust');
    const dots = Array.from({length:chips.count}, (_, i) => {
      const p = new T.Matrix4();
      chips.getMatrixAt(i,p);
      return new T.Vector3().setFromMatrixPosition(p).sub(pulse);
    });
    const meanY = dots.reduce((sum,p) => sum+p.y,0)/dots.length;
    return {dots,meanY};
  };
  const sphere = sample(3,.23);
  const radii = sphere.dots.map(p => p.clone().sub(new T.Vector3(0,sphere.meanY,0)).length());
  expect(Math.max(...radii)-Math.min(...radii)).toBeLessThan(.001);
  expect(sample(4,.08).dots).toHaveLength(12);
  const rings = sample(4,.23);
  expect(rings.dots).toHaveLength(24);
  expect(rings.dots[0].length()).toBeGreaterThan(rings.dots[1].length());
  expect(sample(5,.23).meanY).toBeGreaterThan(sphere.meanY+.25);
  const ribbons = pool('Firelight');
  const strip = data(ribbons);
  let curves = 0;
  for (let i = 0; i < strip.length; i += 16) {
    if (strip[i+6] === 4 && strip[i+4] > 0) curves++;
  }
  expect(curves).toBe(24);
  expect(ribbons.geometry.attributes.position.count).toBeGreaterThan(4);
  expect(sample(5,.54).meanY).toBeLessThan(sphere.meanY-.25);
  expect(sample(4,.23)).toEqual(rings);
  fx.update(s,true);
  expect(pool('Stardust').count).toBe(0);
  expect(pool('Firelight').count).toBe(2);
});

it('carries the player beat through six trajectories and eight colours despite interleaved contact IDs',()=>{
  const hues=new Set<string>(), shapes=new Set<string>(), wakes=new Set<number>();
  for (let beat=0;beat<novaPulses;beat++) {
    const item=shot('nova'), profile=novaFlight(beat);
    Object.assign(item.action,{id:4+beat*12,novaBeat:beat});
    item.gravity=profile.lift*2;
    s.duel.shots=[item];
    s.duel.effects=[];
    fx.update(s,false);
    const lights=pool('Firelight'), trail=data(lights);
    const tint=()=>lights.instanceColor!.array.slice(0,3);
    const head=tint();
    expect(head).toEqual(new Float32Array(new T.Color(novaColour(beat)).toArray()));
    expect(trail[6]).toBe(4);
    expect(trail[2]).toBeCloseTo(item.z-profile.wake*item.vz,5);
    expect(trail[1]).toBeCloseTo(item.y-profile.wake*item.vy-profile.lift*profile.wake**2,5);
    wakes.add(trail[2]);
    hues.add(head.join());
    const e={...effect('nova'),id:item.action.id,novaBeat:beat,age:.17,nx:.6,nz:-.8};
    s.duel.effects=[e];
    s.duel.shots=[];
    fx.update(s,false);
    expect(tint()).toEqual(head);
    const sparks=data(pool('Stardust'));
    // An unrelated actor's action must not change the outcome on replay.
    e.id++;
    fx.update(s,false);
    expect(data(pool('Stardust'))).toEqual(sparks);
    const ys=[];
    for(let j=0;j<sparks.length;j+=16){
      expect((sparks[j+12]-e.x)*e.nx+(sparks[j+14]-e.z)*e.nz).toBeLessThan(1e-5);
      ys.push(sparks[j+13].toFixed(2));
    }
    if (beat<6) shapes.add(ys.join());
    fx.update(s,true);
    expect(pool('Stardust').count).toBe(0);
    expect(lights.count).toBe(2);
  }
  expect(hues.size).toBe(8);
  expect(wakes.size).toBe(6);
  expect(shapes.size).toBe(6);
});

it('animates rising ember trails on the zone clock and drops them in reduced motion', () => {
  s.duel.zones.push({ ...zone });
  const trails = (calm = false) => {
    fx.update(s,calm);
    const lights = data(pool('Firelight'));
    // Streaks store their tail in column one and their head in column four.
    const ys = [];
    for (let i=0;i<lights.length;i+=16) {
      if (lights[i+6] !== 4) continue;
      expect(lights[i+13]).toBeGreaterThan(lights[i+1]);
      ys.push(lights[i+13]);
    }
    return ys;
  };
  const first = trails();
  expect(first).toHaveLength(6);
  s.elapsed += .1;
  expect(trails()).toEqual(first);
  s.duel.zones[0].age += .1;
  expect(trails()).not.toEqual(first);
  expect(trails(true)).toEqual([]);
});

it('keeps the flame rooted on the moving cap and the curved trail on the released arc',()=>{
  const item = {...shot('flare'),age:.041,vx:10,vy:2,vz:-7,gravity:6};
  s.duel.shots.push(item);
  fx.update(s,false);
  const lights=data(pool('Firelight')), prop=new T.Matrix4().fromArray(data(pool('Flare crystal')));
  const tip=new T.Vector3(0,.205,0).applyMatrix4(prop);
  const end=lights.length-16;
  expect(lights[end+6]).toBe(1);
  expect(lights[end+12]).toBeCloseTo(tip.x,5);
  expect(lights[end+13]).toBeCloseTo(tip.y+.052,5);
  expect(lights[end+14]).toBeCloseTo(tip.z,5);
  expect(lights[end+8]*item.vx+lights[end+9]*item.vz).toBeLessThan(0);
  expect(lights[6]).toBe(4);
  expect(lights[0]).toBeCloseTo(item.x-item.vx*item.age,5);
  expect(lights[1]).toBeCloseTo(item.y-item.vy*item.age-.5*item.gravity*item.age**2,5);
  expect(lights[2]).toBeCloseTo(item.z-item.vz*item.age,5);
  expect(lights[4]).toBeCloseTo(item.gravity*item.age**2/8,6);
  fx.update(s,true);
  const quiet=data(pool('Firelight'));
  expect(quiet).toHaveLength(32);
  expect(Math.hypot(quiet[16+8],quiet[16+9])).toBe(0);
});

it('confines sparks, smoke and ribbon tails to the arrival side of an oblique contact',()=>{
  for(const kind of ['flare','nova'] as const) {
    const e={...effect(kind),material:'metal',dx:0,dz:-1,nx:.8,nz:-.6};
    s.duel.effects=[e];
    const depth=(x:number,z:number)=>(x-e.x)*e.nx+(z-e.z)*e.nz;
    for (const age of [.035,.19,.43]) {
      e.age=age;
      fx.update(s,false);
      for(const mesh of [pool('Stardust'),pool('Firelight')]) {
        const values=data(mesh);
        expect(values.length).toBeGreaterThan(0);
        for(let i=0;i<values.length;i+=16) {
          expect(depth(values[i+12],values[i+14])).toBeLessThan(1e-5);
          if(mesh===pool('Firelight') && values[i+6]===4)
            expect(depth(values[i],values[i+2])).toBeLessThan(1e-5);
        }
      }
    }
  }
});

it('propagates the ignition outwards while keeping the playable ring at its fixed radius',()=>{
  const z={...zone};
  s.duel.zones.push(z);
  const radius=(age:number,calm=false)=>{
    z.age=age;
    fx.update(s,calm);
    const v=data(pool('Firelight'));
    expect(data(pool('Sun circles'))[0]).toBeCloseTo(z.radius);
    let r=0;
    for(let i=0;i<v.length;i+=16) if(v[i+6]===1)
      r=Math.max(r,Math.hypot(v[i+12]-z.x,v[i+14]-z.z));
    return r;
  };
  expect(radius(.02)).toBeLessThan(.2);
  expect(radius(.35)).toBeGreaterThan(1.1);
  expect(radius(.02,true)).toBe(radius(.35,true));
});

it('starts on crowd grips without Turi selecting an item, then shows one copy in flight', () => {
  const state = begin(0,false,preset('free'));
  const crowd = state.session!.crowd.agents.filter((a): a is CrowdAgent & {duel: NonNullable<CrowdAgent['duel']>} =>
    a.faction==='marcher' && !!a.duel);
  const first = crowd.find(a=>a.duel.ammo.nova>0)!;
  const second = crowd.find(a=>a!==first && a.duel.ammo.flare>0)!;
  state.duel.engaged = true;
  first.duel.action = {...action('nova'),author:first.id,group:true};
  second.duel.action = {...action('flare'),author:second.id,group:true,spent:false};
  expect(state.duel.player.selected).toBeNull();
  fx.update(state,false);
  for (const [name,actor] of [['Nova',first],['Flare trim',second]] as const) {
    const hand = gripPoint(actor,actor.duel);
    expect(pool(name).count).toBe(1);
    expect(origin(pool(name)).distanceTo(new T.Vector3(hand.x,hand.y,hand.z))).toBeLessThan(.00001);
  }
  second.duel.action.spent = true;
  state.duel.shots.push({...shot('flare'),action:second.duel.action});
  fx.update(state,true);
  expect(pool('Flare crystal').count).toBe(1);
  expect(origin(pool('Flare trim')).x).toBe(2);
  state.duel.shots.length=0;
  first.held=true;
  fx.update(state,false);
  expect(fx.group.visible).toBe(false);
});

it('keeps the group shield burst in front of the blocked contact with fewer sparks', () => {
  const hit={...effect('nova'),group:true,material:'shield',result:'blocked',dx:0,dz:-1};
  s.duel.effects.push(hit);
  fx.update(s,false);
  const chips=pool('Stardust'), count=chips.count;
  expect(count).toBeGreaterThan(0);
  for(let i=0;i<count;i++) expect(chips.instanceMatrix.array[i*16+14]).toBeGreaterThanOrEqual(hit.z);
  hit.group=false;
  fx.update(s,false);
  expect(chips.count).toBeGreaterThan(count);
  fx.update(s,true);
  expect(chips.count).toBe(0);
  expect(pool('Firelight').count).toBeGreaterThan(0);
});

it('binds each Nova glow to the same star face through pitch, turns and reduced motion', () => {
  const p = s.duel.player;
  p.selected = 'nova';
  p.action = action('nova');
  const axis = new T.Vector3(), matrix = new T.Matrix4();
  for (const calm of [false,true]) for (const pitch of [-.94,-.045,.72]) {
    p.pitch = pitch;
    p.facing = pitch*2.4;
    for (let beat=0;beat<novaPulses;beat++) {
      p.action.pulses = beat+1;
      p.action.age = p.action.wind + (beat+.28)*pulseInterval;
      fx.update(s,calm);
      const stick = pool('Nova');
      expect(stick.count).toBe(1);
      stick.getMatrixAt(0,matrix);
      const frame = novaFrame(p,calm);
      const expected = new T.Vector3(frame.right,frame.height,-frame.forward)
        .applyAxisAngle(new T.Vector3(0,1,0),-p.facing);
      axis.set(0,0,-1).transformDirection(matrix);
      expect(axis.distanceTo(expected)).toBeLessThan(1e-6);
      const led = origin(pool('Firelight')).applyMatrix4(matrix.invert());
      expect(Math.hypot(led.x,led.y)).toBeLessThan(1e-5);
      expect(-led.z).toBeCloseTo(starStart+(calm ? 0 : beat%starCount)*starSpacing,5);
    }
  }
});

it('uses the same Career sprite pool for the ballistic smoke, airburst and rising fire, motion-safe and reversible',()=>{
  const haze=()=>{
    const batch=pool('Firelight'), a=data(batch);
    return Array.from({length:batch.count},(_,i)=>a.slice(16*i,16*(i+1))).filter(p=>p[6]===0);
  };
  s.duel.shots.push(shot('nova'));
  s.duel.effects.push(effect('nova'),effect('flare'));
  s.duel.zones.push({...zone});
  fx.update(s,false);
  const old=haze().length;
  const batch=pool('Firelight');
  s.duel.player.careerLighter=true;
  fx.update(s,false);
  expect(pool('Firelight')).toBe(batch);
  expect(haze().length).toBeGreaterThan(old+10);
  expect(haze().some(p=>p[14]>-8 && p[13]>1.65)).toBe(true);
  const values=data(batch);
  fx.update(s,false);
  expect(data(batch)).toEqual(values);
  fx.update(s,true);
  expect(haze()).toHaveLength(0);
  s.duel.shots.length=s.duel.effects.length=s.duel.zones.length=0;
  fx.update(s,false);
  expect(fx.group.visible).toBe(false);
});


it('feathers the whole Career ground flame above street level throughout its burn',()=>{
  s.duel.player.careerLighter=true;
  const patch={...zone,y:0};
  s.duel.zones.push(patch);
  for (const age of [.12,.47,1.2]) {
    patch.age=age;
    fx.update(s,false);
    const sprites=data(pool('Firelight'));
    let flames=0;
    for(let i=0;i<sprites.length;i+=16) if(sprites[i+6]===1){
      flames++;
      expect(sprites[i+13]-sprites[i+5]).toBeGreaterThanOrEqual(0);
    }
    expect(flames).toBeGreaterThan(0);
  }
});
