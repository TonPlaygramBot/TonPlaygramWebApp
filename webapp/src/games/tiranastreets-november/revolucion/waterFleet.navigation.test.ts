import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createTrucks, flowSeconds, moveTrucks, previewBreakdown, previewTrucks, serviceRestSeconds, supplyWave, suspendTruck } from './waterCycle.mjs';
import { begin, effects } from './campaign.mjs';
import { createHazardView } from './groundMarkers';
import { scheduleWater } from './waveCue.mjs';
import { createWaterFleet } from './waterFleet';
import { monitorReach } from './waterMonitor';
import { createSupportFleet } from './supportFleet';
import { createDistrictFleet, districtParking } from './districtFleet';
import { districts, toLocal, toWorld } from './cityWalk.mjs';
import { toptaniRails } from './toptani.mjs';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillText: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
    transform: vi.fn(), fill: vi.fn(), createLinearGradient: () => ({addColorStop: vi.fn()})
  } as unknown as CanvasRenderingContext2D);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial());
  shadow.position.set(5, .035, -17);
  shadow.rotation.y = Math.PI;
  shadow.visible = false;
  const fleet = createWaterFleet(shadow);
  const street = new THREE.Group();
  street.add(fleet.white, fleet.black, fleet.reserve);
  return {fleet, street, shadow};
}

function meshes(group: THREE.Object3D) {
  const result: THREE.Mesh[] = [];
  group.traverse(n => { if (n instanceof THREE.Mesh) result.push(n); });
  return result;
}

it('keeps three water looks in sync from the roof jet to the splash across refills and reduced motion', () => {
  const {fleet, shadow, street} = fixture();
  const patch = createHazardView(street);
  const ground = street.children.at(-1)!.children[0].children[0] as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  const s = begin(0);
  try {
    const colors = new Set<number>();
    for (const tank of [...s.trucks].reverse()) {
      const jet = fleet[tank.model].getObjectByName('Windblown water') as typeof ground;
      const material = jet.material;
      const original = tank.model === 'black' ? 0x006c98 : 0xc5d7de;
      for (let cycle = 0; cycle < 4; cycle++) {
        scheduleWater(s, tank, false, {x: 1, z: -3});
        const wave = s.hazards[0];
        const dye = wave.waterDye!;
        for (const [age, reduced] of [[.1, true], [1.3, false], [2.9, true]] as const) {
          wave.age = age;
          expect(supplyWave(tank, age, age - tank.flowAge)).toBe(true);
          fleet.update(age, reduced, false, s.trucks, 0, true, undefined, s.hazards);
          patch.update(wave, age, reduced, true);
          expect(jet.visible).toBe(true);
          expect(jet.material).toBe(material);
          expect(material.uniforms.tint.value.getHex()).toBe(dye || original);
          expect(ground.material.uniforms.tint.value.getHex()).toBe(dye || effects.water.color);
          expect(ground.material.uniforms.dyed.value).toBe(Boolean(dye));
        }
        colors.add(dye);
        expect(supplyWave(tank, flowSeconds, .1)).toBe(false);
        s.hazards.length = 0;
        for (const dt of [4, 9, 4]) moveTrucks([tank], dt);
      }
      expect(colors).toEqual(new Set([0, 0xba895b, 0x018c84]));
      colors.clear();
    }
  } finally {
    patch.dispose();
    fleet.dispose();
    shadow.geometry.dispose(); shadow.material.dispose();
  }
});

it('keeps the police lettering and reflectors without side flags or red cab drapes on either truck',()=>{
  const {fleet,shadow}=fixture();
  try {
    for (const {body,decals} of Object.values(fleet.roadParts)) {
      const uv=decals.geometry.getAttribute('uv');
      let text=false,tape=false;
      for (let i=0;i<uv.count;i++) {
        if (uv.getY(i)>.83) text=true;
        if (uv.getY(i)>=.125) continue;
        if (uv.getX(i)>.625) throw Error('Truck still samples the flag panel');
        tape=true;
      }
      expect(text && tape).toBe(true);
      const paint=body.geometry.getAttribute('color'), drape=new THREE.Color(0xc4162a);
      for (let i=0;i<paint.count;i++) {
        if (Math.abs(paint.getX(i)-drape.r)<1e-5 && Math.abs(paint.getY(i)-drape.g)<1e-5 &&
            Math.abs(paint.getZ(i)-drape.b)<1e-5) throw Error('Red cab drape still attached');
      }
    }
  } finally {
    fleet.dispose();
    shadow.geometry.dispose(); shadow.material.dispose();
  }
});

it('lazily adds parked units without copying the primary water systems or inheriting a gallery pose', () => {
  const {fleet, shadow} = fixture();
  const gallery = previewTrucks(1);
  previewBreakdown(gallery, 9, false);
  fleet.update(9, false, false, gallery);
  expect(fleet.reserve.children).toHaveLength(0);
  const trucks = createTrucks(0, 0);
  fleet.update(9, false, false, trucks, 0, false);
  expect(fleet.reserve.visible).toBe(false);
  fleet.update(9, false, false, trucks);
  expect(fleet.reserve.children).toHaveLength(2);
  for (const tank of trucks.filter(t => t.reserveUnit)) {
    const root = fleet.reserve.getObjectByName(tank.id)!;
    const parked = meshes(root);
    const primary = meshes(fleet[tank.model]);
    const primaryBody = primary.find(m => m.material instanceof THREE.MeshStandardMaterial)!;
    expect(parked.some(m => m.geometry === primaryBody.geometry)).toBe(true);
    expect(parked.every(m => !(m.geometry instanceof THREE.InstancedBufferGeometry))).toBe(true);
    expect(root.getObjectByName('Street · wet paving')).toBeUndefined();
    expect(root.position.toArray()).toEqual([tank.x, 0, tank.z]);
    expect(root.rotation.y).toBe(tank.yaw);
    expect(parked.filter(m => m.position.y === .465)).toHaveLength(tank.model === 'white' ? 3 : 2);
    const shade = parked.find(m => m.geometry === shadow.geometry)!;
    expect(shade.visible).toBe(true);
    expect(shade.position.toArray()).toEqual([0, .035, 0]);
    expect(shade.rotation.y).toBe(0);
    // Transparent light halos extend below the vehicle. Check tyre contact
    // and cab height using only the solid, lit geometry.
    const box = new THREE.Box3();
    for (const part of parked) {
      if (part.material instanceof THREE.MeshStandardMaterial) box.expandByObject(part);
    }
    expect(box.min.y).toBeCloseTo(0, 4);
    expect(box.max.y).toBeGreaterThan(3);
  }
  const parked = [...fleet.reserve.children];
  const frame = vi.spyOn(parked[0],'updateMatrix');
  for (let i = 0; i < 60; i++) fleet.update(i/30, false, false, trucks);
  expect(frame).not.toHaveBeenCalled();
  const glow = meshes(parked[0]).find(m => m.material instanceof THREE.ShaderMaterial)!.material as THREE.ShaderMaterial;
  fleet.update(10, true, false, trucks);
  expect(glow.uniforms.pulse.value).toBe(0);
  fleet.update(12, false, true, previewTrucks(0));
  expect(fleet.reserve.visible).toBe(false);
  fleet.update(13, false, false, createTrucks(0,5).reverse());
  expect(fleet.reserve.children[0]).toBe(parked[0]);
  expect(parked[0].position.z).not.toBe(trucks[2].z);
  expect(fleet.reserve.children).toHaveLength(2);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('releases shared truck geometry and unique decals once and leaves the city shadow to its owner', () => {
  const {fleet, street, shadow} = fixture();
  const trucks = createTrucks(0,0);
  fleet.update(0,false,false,trucks);
  const disposable = new Set<THREE.Material | THREE.BufferGeometry>();
  for (const m of meshes(fleet.reserve)) {
    if (m.geometry === shadow.geometry) continue;
    disposable.add(m.geometry);
    for (const material of Array.isArray(m.material) ? m.material : [m.material]) disposable.add(material);
  }
  const release = [...disposable].map(item => vi.spyOn(item, 'dispose'));
  const shade = vi.spyOn(shadow.geometry, 'dispose');
  fleet.dispose(); fleet.dispose();
  fleet.update(1,false,false,trucks);
  expect(street.children).toHaveLength(0);
  expect(fleet.reserve.children).toHaveLength(0);
  expect(shade).not.toHaveBeenCalled();
  for (const call of release) expect(call).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('combines lasting ink and earned festival paint per vehicle in a single draw', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 5);
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const spare = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  primary.painted = true;
  fleet.update(0, false, false, trucks);
  const stamp = fleet.white.getObjectByName('Festival · colour') as THREE.Mesh;
  const range = stamp.geometry.drawRange;
  const ink = range.count;
  expect(ink).toBeGreaterThan(0);
  expect(range.start).toBe(0);
  const parked = fleet.reserve.getObjectByName(spare.id)!;
  expect(parked.getObjectByName('Festival · colour')).toBeUndefined();
  primary.colour = 2;
  fleet.update(1, true, false, trucks);
  const festival = range.count - ink;
  expect(festival).toBeGreaterThan(0);
  primary.painted = false;
  spare.painted = true;
  fleet.update(2, true, false, trucks);
  expect(range).toEqual({ start:ink, count:festival });
  const other = parked.getObjectByName('Festival · colour') as THREE.Mesh;
  expect(other.geometry.drawRange).toEqual({ start:0, count:ink });
  fleet.update(0, false, false, createTrucks(0,5));
  expect(stamp.visible).toBe(false);
  expect(other.visible).toBe(false);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('keeps three festival layers independent across identical models and clears the paint on restart', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 5);
  const painted = (root: THREE.Object3D) => root.getObjectByName('Festival · colour') as THREE.Mesh | undefined;
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const spare = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  const other = trucks.find(t => t.model === 'black' && t.reserveUnit)!;
  expect(trucks.every(t => t.colour === 0)).toBe(true);
  primary.colour = 1;
  fleet.update(0, true, false, [primary]);
  const mark = painted(fleet.white)!;
  const first = mark.geometry.drawRange.count;
  expect(first).toBeGreaterThan(0);
  fleet.update(1, true, false, trucks);
  const white = fleet.reserve.getObjectByName(spare.id)!;
  const black = fleet.reserve.getObjectByName(other.id)!;
  expect(painted(white)).toBeUndefined();
  primary.colour = 3;
  spare.colour = 2;
  other.colour = 1;
  fleet.update(2, true, false, trucks.reverse());
  expect(painted(fleet.white)).toBe(mark);
  expect(mark.geometry.drawRange.count).toBe(first * 3);
  expect(painted(white)!.geometry.drawRange.count).toBe(first * 2);
  expect(painted(black)!.geometry.drawRange.count).toBe(first);
  expect(painted(fleet.black)).toBeUndefined();
  expect(trucks.every(t => t.state === 'parked' && t.water === 1)).toBe(true);
  const drop = vi.spyOn(painted(white)!.geometry, 'dispose');
  fleet.update(0, false, true, previewTrucks(0));
  expect(mark.visible).toBe(false);
  fleet.update(0, false, false, createTrucks(0,0));
  expect(painted(white)!.visible).toBe(false);
  expect(painted(black)!.visible).toBe(false);
  fleet.dispose();
  expect(drop).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('reuses a single condition mesh per vehicle while preserving independent lamp and paint state', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 4);
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const twin = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  const mark = (root: THREE.Object3D) => root.getObjectByName('Free Protest · vehicle condition') as
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  primary.energy = 4;
  primary.flash = .3;
  fleet.update(0, false, false, [primary]);
  const stripe = mark(fleet.white)!;
  const first = stripe.geometry.drawRange.count;
  expect(first).toBeGreaterThan(0);
  expect(stripe.material.color.r).toBeGreaterThan(1);
  expect(stripe.parent!.rotation.z).not.toBe(0);
  primary.energy = 2;
  fleet.update(1, true, false, trucks);
  const root = fleet.reserve.getObjectByName(twin.id)!;
  expect(mark(root)).toBeUndefined();
  expect(stripe.geometry.drawRange.count).toBeGreaterThan(first);
  expect(stripe.parent!.rotation.z).toBe(0);
  expect(stripe.material.color.r).toBe(1);
  const lights = meshes(root).find(piece=>piece.material instanceof THREE.ShaderMaterial)!;
  twin.energy = 0;
  twin.state = 'offline';
  fleet.update(2, false, false, trucks);
  const alt = mark(root)!;
  expect(alt.geometry.drawRange.count).toBe(alt.geometry.attributes.position.count);
  expect(lights.visible).toBe(false);
  expect(stripe).toBe(mark(fleet.white));
  expect(stripe.geometry).not.toBe(alt.geometry);
  const release = [alt.geometry, stripe.geometry, alt.material, stripe.material].map(x=>vi.spyOn(x,'dispose'));
  primary.painted = true;
  fleet.update(3, false, false, trucks);
  expect(stripe.visible).toBe(false);
  expect(fleet.white.getObjectByName('Festival · colour')?.visible).toBe(true);
  fleet.update(4, false, false, createTrucks(0,4));
  expect(alt.visible).toBe(false);
  expect(lights.visible).toBe(true);
  fleet.dispose();
  fleet.dispose();
  for (const call of release) expect(call).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('shows each of six Flaka contacts on one mesh and clears all marks after service', () => {
  const {fleet,shadow}=fixture();
  const [tank]=createTrucks(0);
  let count=0;
  for (let shot=1;shot<=6;shot++) {
    tank.flareContacts.push(shot);
    if (shot===6) {
      tank.energy=0;
      suspendTruck(tank,[]);
    }
    fleet.update(shot,true,false,[tank]);
    const marks=meshes(fleet[tank.model]).filter(m=>m.name==='Free Protest · vehicle condition');
    expect(marks).toHaveLength(1);
    expect(marks[0].visible).toBe(true);
    expect(marks[0].geometry.drawRange.count).toBeGreaterThan(count);
    count=marks[0].geometry.drawRange.count;
  }
  moveTrucks([tank],tank.recovery);
  fleet.update(7,true,false,[tank]);
  expect(fleet[tank.model].getObjectByName('Free Protest · vehicle condition')!.visible).toBe(false);
  fleet.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

it('fades the remaining water splash and settles suspension before a service departure', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 0);
  const t = trucks.find(t => t.model === 'black' && !t.reserveUnit)!;
  const splash = meshes(fleet.black).find(m => m.material instanceof THREE.ShaderMaterial &&
    m.material.uniforms.spread && m.material.uniforms.strength)!;
  const water = splash.material as THREE.ShaderMaterial;
  const body = meshes(fleet.black).find(m => m.material instanceof THREE.MeshStandardMaterial)!.parent!;
  t.water = .49;
  t.energy = 0;
  suspendTruck(t,[]);
  moveTrucks([t],1);
  fleet.update(1, false, false, trucks);
  expect(splash.parent!.visible).toBe(true);
  expect(water.uniforms.strength.value).toBeGreaterThan(0);
  expect(water.uniforms.spread.value).toBeLessThan(.7);
  expect(body.position.y).toBeLessThan(0);
  fleet.update(1, true, false, trucks);
  expect(water.uniforms.phase.value).toBe(0);
  moveTrucks([t],serviceRestSeconds-1);
  fleet.update(serviceRestSeconds, false, false, trucks);
  expect(t.state).toBe('leaving');
  expect(t.reserve).toBe(0);
  expect(splash.parent!.visible).toBe(false);
  expect(body.position.y).toBeCloseTo(0,7);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('carries both fleets through a rotated district boundary using shared instanced bodies and shadows', () => {
  const {fleet, street, shadow} = fixture();
  const support = createSupportFleet(shadow);
  const supportUpdate = vi.spyOn(support,'update').mockImplementation(() => {});
  const road = createDistrictFleet(fleet,support,shadow);
  street.add(road.group);
  const first = {x:0,y:0,z:0,yaw:0,trucks:createTrucks(0,0)};
  const next = {x:163,y:.03,z:21,yaw:Math.PI/2,trucks:createTrucks(0,1)};
  const eye = new THREE.Vector3(153,1.68,18);
  const batch = (name:string) => road.group.getObjectByName(name) as THREE.InstancedMesh;
  const at = (mesh:THREE.InstancedMesh, index:number) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(index,matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };
  road.update([first,next],eye,0,false,true);
  expect(road.group.children).toHaveLength(8);
  expect(supportUpdate.mock.calls[0][2]!.toArray()).toEqual([
    expect.closeTo(3),expect.closeTo(1.65),expect.closeTo(-10)
  ]);
  expect(supportUpdate.mock.calls[0][3]).toBe(next);
  const shades = batch('Contact shadows');
  expect(shades.count).toBe(8);
  expect(shades.geometry).toBe(shadow.geometry);
  for (const [i,t] of [...first.trucks,...next.trucks].entries()) {
    const pos = at(shades,i);
    expect(pos.x).toBeCloseTo(i<4 ? t.x : next.x+t.z,4);
    expect(pos.y).toBeCloseTo(i<4 ? .035 : .065,4);
    expect(pos.z).toBeCloseTo(i<4 ? t.z : next.z-t.x,4);
  }
  for (const model of ['white','black'] as const) {
    const body = batch(model+' · body');
    expect(body.count).toBe(4);
    expect(body.geometry).toBe(fleet.roadParts[model].body.geometry);
    expect(body.material).toBe(fleet.roadParts[model].body.material);
    // Static trucks draw the stowed pipe in the same batch. The live
    // version borrows those buffers up to the separate rotating piece.
    const pos = body.geometry.attributes.position;
    const liveCab = meshes(fleet[model]).find(m => m.geometry.attributes.position === pos)!;
    const pipe = fleet[model].getObjectByName('Roof · water monitor') as THREE.Mesh;
    expect(liveCab.geometry.drawRange.count + pipe.geometry.attributes.position.count).toBe(pos.count);
    expect(batch(model+' · axles').count).toBe(4*fleet.roadParts[model].wheels.length);
    expect(body.castShadow).toBe(false);
  }
  const oldCenter = shades.boundingSphere!.center.clone();
  first.trucks[1].offStreet = true;
  first.trucks[2].state = 'refill';
  first.trucks[0].z -= 3;
  road.update([first],eye,1,true);
  expect(supportUpdate).toHaveBeenCalledOnce();
  expect(shades.count).toBe(2);
  expect(at(shades,0).z).toBeCloseTo(first.trucks[0].z,4);
  expect(oldCenter.distanceTo(shades.boundingSphere!.center)).toBeGreaterThan(20);
  road.update([],eye,2,true,true);
  expect(road.group.visible).toBe(false);
  expect(shades.count).toBe(0);
  expect(support.group.visible).toBe(false);
  const buffers = vi.spyOn(shades,'dispose');
  const asset = vi.spyOn(shades.geometry,'dispose');
  const source = vi.spyOn(fleet.roadParts.black.body.geometry,'dispose');
  road.dispose();
  road.dispose();
  expect(buffers).toHaveBeenCalledOnce();
  expect(asset).not.toHaveBeenCalled();
  expect(source).not.toHaveBeenCalled();
  expect(road.group.parent).toBeNull();
  support.dispose();
  fleet.dispose();
  expect(source).toHaveBeenCalledOnce();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

it('keeps the same cab and shadow transforms on approach and after entering each district', () => {
  const {fleet,street,shadow} = fixture();
  const support = createSupportFleet(shadow);
  vi.spyOn(support,'update').mockImplementation(()=>{});
  const road = createDistrictFleet(fleet,support,shadow);
  street.add(road.group);
  function frame(index:number) {
    const d = districts[index];
    street.position.set(d.x,d.y,d.z);
    street.rotation.y = d.yaw;
    street.updateMatrixWorld(true);
  }
  function approach(label:string,slot:number) {
    const batch = road.group.getObjectByName(label) as THREE.InstancedMesh;
    const pose = new THREE.Matrix4();
    batch.getMatrixAt(slot,pose);
    return pose.premultiply(batch.matrixWorld);
  }
  function samePose(object:THREE.Object3D, before:THREE.Matrix4) {
    // Instance matrices use float32 positions, including the street offset.
    const values = object.matrixWorld.elements;
    before.elements.forEach((v,i)=>expect(values[i]).toBeCloseTo(v,4));
  }
  try {
    for (const [index,d] of districts.entries()) {
      const from = (index+1)%districts.length;
      const trucks = createTrucks(0,index).filter(t=>!t.reserveUnit).reverse();
      const district = {index,...toLocal(from,d),yaw:d.yaw-districts[from].yaw,trucks};
      road.update([district],new THREE.Vector3(),1,true,true);
      frame(from);
      const before = trucks.map((t,j)=>({
        body:approach(t.model+' · body',0), shade:approach('Contact shadows',j)
      }));
      fleet.update(1,true,false,trucks,0,true,undefined,[]);
      frame(index);
      for (const [j,t] of trucks.entries()) {
        const mount = fleet[t.model];
        expect(mount.visible).toBe(true);
        expect(mount.position.toArray()).toEqual([t.x,0,t.z]);
        expect(mount.rotation.y).toBe(t.yaw);
        const parts = meshes(mount);
        const pos = fleet.roadParts[t.model].body.geometry.attributes.position;
        samePose(parts.find(m=>m.geometry.attributes.position===pos)!,before[j].body);
        samePose(parts.find(m=>m.geometry===shadow.geometry)!,before[j].shade);
      }
    }
  } finally {
    road.dispose(); support.dispose(); fleet.dispose();
    shadow.geometry.dispose(); shadow.material.dispose();
  }
});

it('rolls the wheels as the formation advances even when the truck is already at its moving stop', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0);
  for (const truck of trucks) {
    const front = truck.z;
    truck.z = truck.homeZ = front + 1.25;
    truck.formation = {front, rear:front-24, goal:truck.z, speed:1, holding:false};
    truck.state = 'parked';
    fleet.update(1,false,false,trucks);
    for (const wheel of fleet.roadParts[truck.model].wheels) {
      expect(wheel.rotation.x).toBeCloseTo(-1.25/.465, 6);
      expect(wheel.position.y).toBeCloseTo(.465,6);
    }
    fleet.update(1,true,false,trucks);
    for (const wheel of fleet.roadParts[truck.model].wheels) expect(wheel.rotation.x).toBe(0);
  }
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('attaches the live spray to the current patch in the rotated district, independent of camera and render time', () => {
  const {fleet, street, shadow}=fixture();
  street.position.set(-138,.35,721);
  street.rotation.y=-1.29;
  for (const tank of createTrucks(0)) {
    const mount=fleet[tank.model];
    // A gallery or previous gathering can leave an unrelated pose on this rig.
    mount.position.set(.5,0,-17);
    mount.rotation.y=.3;
    const jet=mount.getObjectByName('Windblown water') as THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
    const {start,end,bow,head,intensity,clock,live}=jet.material.uniforms;
    const monitor = mount.getObjectByName('Roof · water monitor')!;
    function expectConnection() {
      const outlet = monitor.localToWorld(new THREE.Vector3(0,0,-monitorReach));
      const axis = outlet.clone().sub(monitor.getWorldPosition(new THREE.Vector3())).normalize();
      const tangent = jet.localToWorld(end.value.clone().addScaledVector(bow.value,4)).sub(outlet).normalize();
      expect(jet.localToWorld(start.value.clone()).distanceTo(outlet)).toBeLessThan(1e-6);
      expect(tangent.distanceTo(axis)).toBeLessThan(1e-6);
    }
    const patch={type:'water',source:tank.model,x:-3,z:tank.z+1.3,age:.2};
    const show=(reduced=false)=>fleet.update(178,reduced,false,[tank],0,true,undefined,[patch]);
    show();
    expect(jet.visible).toBe(false);
    tank.state='flow';
    tank.flash=.059;
    tank.flowAge=.2;
    for (const invalid of [{...patch, age:-.1}, {...patch, source:'unrelated'}, {...patch, type:'mist'}]) {
      fleet.update(177,false,false,[tank],0,true,undefined,[invalid]);
      expect(jet.visible).toBe(false);
    }
    for(const [age,x] of [[.2,-3],[1.3,0],[2.4,3]]) {
      tank.x+=.16;
      tank.yaw-=.04;
      tank.z-=.22;
      patch.age=tank.flowAge=age;
      patch.x=x;
      patch.z=tank.z+6.5*age;
      show();
      expect(mount.position.toArray()).toEqual([tank.x,0,tank.z]);
      expect(mount.rotation.y).toBe(tank.yaw);
      expect(jet.visible).toBe(true);
      expect(head.value).toBe(1);
      expect(live.value).toBe(true);
      expect(clock.value).toBe(age);
      expect(start.value.y).toBeGreaterThan(3);
      expectConnection();
      const splash=street.localToWorld(new THREE.Vector3(x,.12,patch.z));
      expect(jet.localToWorld(end.value.clone()).distanceTo(splash)).toBeLessThan(1e-6);
      show(true);
      expectConnection();
      expect(clock.value).toBe(0);
      expect(jet.localToWorld(end.value.clone()).distanceTo(splash)).toBeLessThan(1e-6);
    }
    patch.age=tank.flowAge=2.96;
    show();
    expect(intensity.value).toBeLessThan(.1);
    fleet.update(180,false,false,[tank],0,true,undefined,[]);
    expect(jet.visible).toBe(false);
    expect(monitor.quaternion.w).toBe(1);
    tank.offStreet=true;
    show();
    expect(mount.visible).toBe(false);
    expect(jet.visible).toBe(false);
    tank.offStreet=false;
    mount.visible=true;
    mount.position.set(2.45,0,-17);
    mount.rotation.y=Math.PI+.27;
    fleet.update(180,false,true,[tank]);
    expect(mount.position.toArray()).toEqual([2.45,0,-17]);
    expect(mount.rotation.y).toBe(Math.PI+.27);
    expect(live.value).toBe(false);
    expect(jet.visible).toBe(true);
    expect(intensity.value).toBe(1);
    expect(end.value.y).toBeGreaterThan(3);
    expectConnection();
  }
  fleet.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

it('paves only the Kuvendi tanker strips, with one surface shared across the district boundary',()=>{
  const {fleet,shadow}=fixture();
  const support=createSupportFleet(shadow);
  vi.spyOn(support,'update').mockImplementation(()=>{});
  const road=createDistrictFleet(fleet,support,shadow);
  const eye=new THREE.Vector3();
  const bays=()=>road.group.getObjectByName('Kuvendi · paved tanker bays') as
    THREE.Mesh<THREE.BufferGeometry,THREE.MeshLambertMaterial>|undefined;
  try {
    road.update([],eye,0,false,false,0);
    expect(bays()).toBeUndefined();
    const trucks = createTrucks(0,4);
    const remote = {index:4,...toLocal(0,districts[4]),yaw:districts[4].yaw-districts[0].yaw,trucks};
    road.update([remote],eye,1,false,true);
    const surface=bays()!;
    expect(surface.visible).toBe(true);
    const [black,white,reserve]=trucks;
    const point=new THREE.Vector3(white.x,0,white.z);
    const before=toWorld(0,surface.localToWorld(point.clone()));
    road.update([],eye,2,false,false,4);
    expect(bays()).toBe(surface);
    const after=toWorld(4,surface.localToWorld(point.clone()));
    expect(before.x).toBeCloseTo(after.x,5);
    expect(before.y).toBeCloseTo(after.y,5);
    expect(before.z).toBeCloseTo(after.z,5);
    const down = new THREE.Vector3(0,-1,0);
    const ground = (x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,2,z),down)
      .intersectObject(surface,false)[0]?.point;
    // The white truck is parallel to the path. Its inner wheels sit on
    // the existing paving. Only the outer wheels need the new apron.
    const under=(tank:typeof white,across:number,along:number)=>{
      const c=Math.cos(tank.yaw),s=Math.sin(tank.yaw);
      return ground(tank.x+across*c+along*s,tank.z-across*s+along*c);
    };
    for (const along of [-3,0,3]) {
      expect(under(white,-1,along)).toBeUndefined();
      expect(under(white,2.15,along)).toBeUndefined();
      for (const across of [0,1.2]) {
        const contact=under(white,across,along)!;
        expect(contact.y).toBeGreaterThan(-.02);
        expect(contact.y).toBeLessThan(.035);
      }
      expect(under(black,1.28,along)).toBeDefined();
      expect(under(black,1,along)).toBeUndefined();
      for (const across of [-1.28,0,1.28]) expect(under(reserve,across,along)).toBeUndefined();
    }
    // Project every edge back onto the two mapped street segments. Keep
    // the asphalt, the entire pedestrian corridor and the old lawn clear.
    const pos=surface.geometry.getAttribute('position');
    const streets=[
      [394.92,37.90,402.03,42.30,3.1,.64],
      [393.21,42.97,385.94,64.43,1.5,2.45]
    ].map(([x,z,bx,bz,halfWidth,width])=>{
      const a=toLocal(4,{x,z}), b=toLocal(4,{x:bx,z:bz});
      return {a,dx:b.x-a.x,dz:b.z-a.z,halfWidth,width};
    });
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i),z=pos.getZ(i);
      const {a,dx,dz,halfWidth,width}=streets[x<0?0:1];
      const offset=((x-a.x)*dz-(z-a.z)*dx)/Math.hypot(dx,dz)-halfWidth;
      expect(offset).toBeGreaterThanOrEqual(-.001);
      expect(offset).toBeLessThan(width);
      expect(Math.hypot(x-(x<0?black:white).x,z-(x<0?black:white).z)).toBeLessThan(4.7);
    }
    for (const x of [-9,0,8]) expect(ground(x,-17)).toBeUndefined();
    road.update([],eye,3,false,false,1);
    expect(surface.visible).toBe(false);
    const release=[surface.geometry,surface.material,surface.material.map!].map(item=>vi.spyOn(item,'dispose'));
    road.dispose();
    for (const item of release) expect(item).toHaveBeenCalledOnce();
  } finally {
    road.dispose(); support.dispose(); fleet.dispose();
    shadow.geometry.dispose(); shadow.material.dispose();
  }
});

it('paves the Kalaja approach and both George Bush sidewalks without covering the road',()=>{
  const {fleet,shadow}=fixture();
  const support=createSupportFleet(shadow);
  vi.spyOn(support,'update').mockImplementation(()=>{});
  const road=createDistrictFleet(fleet,support,shadow);
  const eye=new THREE.Vector3();
  try {
    const remote={index:4,...toLocal(0,districts[4]),yaw:districts[4].yaw-districts[0].yaw,trucks:createTrucks(0,4)};
    road.update([remote],eye,0,false,true);
    const path=road.group.getObjectByName('Kalaja · Murat Toptani') as
      THREE.Mesh<THREE.BufferGeometry,THREE.MeshLambertMaterial>;
    const gate=toLocal(4,{x:344.04,z:78.1});
    const world=toWorld(0,path.localToWorld(new THREE.Vector3(gate.x,0,gate.z)));
    expect(world.x).toBeCloseTo(344.04,5);
    expect(world.z).toBeCloseTo(78.1,5);
    road.update([],eye,1,false,false,4);
    expect(road.group.getObjectByName(path.name)).toBe(path);
    path.updateWorldMatrix(true,false);
    const down=new THREE.Vector3(0,-1,0);
    const height=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,2,z),down)
      .intersectObject(path,false)[0]?.point.y;
    const route=[[393.21,42.97],[385.94,64.43],[379.36,65.96],[363.41,71.39],[344.04,78.1],[323,86.01]];
    for (let i=1;i<route.length;i++) for (let t=0;t<1;t+=.05) {
      const [x,z]=route[i], [a,b]=route[i-1];
      const p=toLocal(4,{x:a+t*(x-a),z:b+t*(z-b)});
      expect(height(p.x,p.z)).toBeCloseTo(.002,4);
    }
    for (const rail of toptaniRails.slice(2)) {
      const c=Math.cos(rail.yaw),s=Math.sin(rail.yaw);
      for (const x of [-rail.length/2,0,rail.length/2]) for (const z of [-.32,.32]) {
        expect(height(rail.x+x*c+z*s,rail.z-x*s+z*c)).toBeCloseTo(.002,4);
      }
    }
    for (const z of [-48.8,-44.65,-24.5]) {
      for (const x of [-6.6,-3.5,3.5,6.8]) expect(height(x,z)).toBeCloseTo(.002,4);
      for (const x of [-2.9,0,2.9]) expect(height(x,z)).toBeUndefined();
      if(z===-24.5)expect(height(-8,z)).toBeCloseTo(.002,4);
      else expect(height(-8,z)).toBeUndefined();
      expect(height(8,z)).toBeCloseTo(.002,4);
    }
    // The curved corner, gate recess and opposite shop thresholds now
    // meet the sidewalk. The planted verge stays open between crossings.
    for(const [x,z] of [[16,-50],[20,-50],[27,-51],[60,-17],[55,-23],[70,-13],
      [-11,-40],[-12,-27],[-8,-25],[-8,-46]]) expect(height(x,z)).toBeCloseTo(.002,4);
    for(const [x,z] of [[-7.75,-28.4],[-9.37,-48.18],[-9.10,-52.13]])
      expect(height(x,z)).toBeUndefined();
    // There must be no unpaved strip at the angled turn from Bush.
    for (const x of [3.4,4.9,6.85]) for (let z=-48.9;z>=-52;z-=.05)
      expect(height(x,z)).toBeCloseTo(.002,4);
    expect(path.geometry.getAttribute('position').count/3).toBeLessThan(320);
    const release=[path.geometry,path.material,path.material.map!].map(asset=>vi.spyOn(asset,'dispose'));
    road.update([],eye,2,false,false,1);
    expect(path.parent!.visible).toBe(false);
    road.dispose();
    for (const spy of release) expect(spy).toHaveBeenCalledOnce();
  } finally {
    road.dispose(); support.dispose(); fleet.dispose();
    shadow.geometry.dispose(); shadow.material.dispose();
  }
});

it('retains the extra scenery in both street frames without touching the simulation or rebuilding static batches',()=>{
  const {fleet, shadow}=fixture();
  const support=createSupportFleet(shadow);
  vi.spyOn(support,'update').mockImplementation(()=>{});
  const road=createDistrictFleet(fleet,support,shadow);
  try {
    const eye=new THREE.Vector3();
    const batch=(label:string)=>road.group.getObjectByName(label) as THREE.InstancedMesh;
    const shades=batch('Contact shadows');
    const matrix=new THREE.Matrix4();
    const read=(i:number)=>{
      shades.getMatrixAt(i,matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    };
    const districtsInView=districts.map((d,index)=>({
      index,...toLocal(0,d),yaw:d.yaw-districts[0].yaw,trucks:createTrucks(0,index)
    }));
    const saved=JSON.stringify(districtsInView);
    const extras=[...districtParking.values()].flat().length;
    road.update(districtsInView,eye,0,false,true);
    const batches = road.group.children.filter(obj=>obj instanceof THREE.InstancedMesh);
    expect(batches).toHaveLength(8);
    expect(road.group.children).toHaveLength(9);
    expect(shades.count).toBe(districtsInView.reduce((n,d)=>n+d.trucks.length,0)+extras);
    for (const mesh of batches) {
      expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
    }
    for(const [index,row] of districtParking) {
      const district=districtsInView[index];
      road.update([district],eye,1,false,true);
      const offset=district.trucks.length;
      expect(shades.count).toBe(offset+row.length);
      const approach=row.map((_,n)=>toWorld(0,read(offset+n)));
      road.update([],eye,2,false,false,index);
      expect(shades.count).toBe(row.length);
      for(const [n,p] of row.entries()) {
        const q=read(n);
        expect(q.x).toBeCloseTo(p.x);
        expect(q.z).toBeCloseTo(p.z);
        const world=toWorld(index,q);
        expect(world.y).toBeCloseTo(.115,5);
        expect(world.x).toBeCloseTo(approach[n].x,4);
        expect(world.y).toBeCloseTo(approach[n].y,4);
        expect(world.z).toBeCloseTo(approach[n].z,4);
        expect(batch(p.model+' · body').geometry).toBe(fleet.roadParts[p.model].body.geometry);
      }
      const version=shades.instanceMatrix.version;
      for(let frame=0;frame<120;frame++){
        road.group.visible=false;
        road.update([],eye,3+frame/60,frame>60,false,index);
        expect(road.group.visible).toBe(true);
      }
      expect(shades.instanceMatrix.version).toBe(version);
    }
    for(const index of [-1,0,2,3,6]) {
      road.update([],eye,4,true,false,index);
      expect(road.group.visible).toBe(false);
      expect(shades.count).toBe(0);
    }
    expect(JSON.stringify(districtsInView)).toBe(saved);
  } finally {
    road.dispose();support.dispose();fleet.dispose();
    shadow.geometry.dispose();shadow.material.dispose();
  }
});

it('aims a rescue stream at roof height and isolates scorched metal from the next street and twin',()=>{
  const {fleet,shadow}=fixture();
  const trucks=createTrucks(0,1,true,true);
  const [target,source]=trucks;
  const fire=target.fire={x:target.x,z:target.z,startX:target.x,startZ:target.z,yaw:target.yaw,age:4,suppression:.3};
  source.rescueJet={type:'rescue',x:fire.x,z:fire.z,y:2.85,age:.24,target:fire};
  fleet.update(4,false,false,trucks,0,true,undefined,[]);
  const jet=fleet[source.model].getObjectByName('Windblown water') as THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
  expect(jet.visible).toBe(true);
  expect(jet.material.uniforms.end.value.y).toBeCloseTo(2.85);
  expect(jet.material.uniforms.head.value).toBeCloseTo(.5);
  source.rescueJet=target.fire=null;
  Object.assign(target,{charred:true,state:'offline',energy:0});
  fleet.update(9,false,false,trucks,0,true,undefined,[]);
  expect(jet.visible).toBe(false);
  const burnt=(g:THREE.Group)=>meshes(g).filter(m=>(m.material as THREE.Material).name==='Revolucion · scorched metal');
  expect(burnt(fleet[target.model]).length).toBeGreaterThan(0);
  expect(burnt(fleet.reserve)).toHaveLength(0);
  fleet.update(0,false,false,createTrucks(0,0),0,true,undefined,[]);
  expect(burnt(fleet[target.model])).toHaveLength(0);
  fleet.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});
