import {Bone,Quaternion,Vector3} from 'three';
import {expect,test} from 'vitest';
import {TuriMomentum} from './turiMomentum';

function fixture() {
  const bones = new Map<string,Bone>();
  const hips = new Bone();
  bones.set('hips',hips);
  hips.rotation.y = 1.2;
  let joint = hips;
  const rest: Quaternion[] = [];
  for (const key of ['spine','spine1','spine2','neck']) {
    const next = new Bone();
    joint.add(next);
    next.rotation.set(.12,-.16,.21);
    rest.push(next.quaternion.clone());
    bones.set(key,next);
    joint = next;
  }
  const momentum = new TuriMomentum(bones);
  const orientation = (key: string) => bones.get(key)!.getWorldQuaternion(new Quaternion());
  const chest = orientation('spine2').invert(), neck = orientation('neck').invert();
  const sample = (x: number,z: number,dt: number,enabled = true) => {
    let i=0;
    for (const bone of bones.values()) if (bone!==hips) bone.quaternion.copy(rest[i++]);
    momentum.update(enabled,x,z,dt);
    const up = (key: string,inverse: Quaternion) =>
      new Vector3(0,1,0).applyQuaternion(orientation(key).multiply(inverse));
    return {chest:up('spine2',chest),neck:up('neck',neck)};
  };
  sample(0,0,0);
  return sample;
}

test('momentum follows acceleration in world space, counterbalances the head and settles',()=>{
  const frame = fixture();
  const start = frame(0,-7,.1);
  expect(start.chest.z).toBeLessThan(-.07);
  expect(start.chest.x).toBeCloseTo(0,6);
  expect(start.neck.z).toBeCloseTo(start.chest.z*.28,3);
  for(let i=0;i<24;i++)frame(0,-7,.1);
  expect(frame(0,-7,.1).chest.z).toBeCloseTo(0,6);
  const corner = frame(7,0,.1);
  expect(corner.chest.x).toBeGreaterThan(.06);
  expect(corner.chest.z).toBeCloseTo(corner.chest.x,5);
  for(let i=0;i<24;i++)frame(7,0,.1);
  expect(frame(0,0,.1).chest.x).toBeLessThan(-.07);
});

test('lean is bounded, frame-rate independent and does not carry across a cut or teleport',()=>{
  const outputs = [30,60,120].map(rate=>{
    const frame = fixture();
    for(let i=0;i<rate/10;i++)frame(11,0,1/rate);
    const paused = frame(0,0,0).chest.x;
    expect(paused).toBeGreaterThan(.08);
    expect(paused).toBeLessThan(.14);
    expect(frame(-11,0,0).chest.x).toBeCloseTo(paused,6);
    expect(frame(0,0,1/rate,false).chest.x).toBeCloseTo(0,6);
    expect(frame(11,0,1/rate).chest.x).toBeCloseTo(0,6);
    expect(frame(110,0,1/rate).chest.x).toBeCloseTo(0,6);
    expect(frame(0,0,1/rate).chest.x).toBeCloseTo(0,6);
    return paused;
  });
  outputs.forEach(output=>expect(output).toBeCloseTo(outputs[0],6));
});
