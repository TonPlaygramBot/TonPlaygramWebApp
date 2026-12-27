// @vitest-environment node
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { prepareHumanMaterials } from '../tiranastreets-november/street-career/humanMaterials.mjs';
import { selectedPlayerUrl } from '../tiranastreets-november/playerCatalog.mjs';
import { prepareVehicleAsset } from './vehicleAssetAdapter';
import { TuriKartDriver } from './TuriKartDriver';
import { driverPose } from './driverPose.mjs';
import { humanoidPalmPoint } from '../tiranastreets/street-career/humanoidHands.mjs';

it.each([[false, 1], [true, 1], [false, 2 / 2.7], [true, 2 / 2.7]] as const)(
  'Turi keeps adult stature and moving control contacts (raised %s, fit %s)',
  async (raised, fitScale) => {
    const bytes = readFileSync(
      new URL(
        '../../../public/assets/tirana-streets/players/turi.glb',
        import.meta.url
      )
    );
    const loader = new GLTFLoader();
    loader.register(() => ({
      name: 'HEADLESS_TEXTURES',
      loadTexture: async () => new T.Texture()
    }));
    const source = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      ''
    );
    const driver = new TuriKartDriver(source.scene, '#ff0000', raised),
      hull = new T.Group();
    hull.add(driver.root);
    hull.scale.setScalar(fitScale);
    driver.update({ steering: 0, acceleration: 0, yawRate: 0, speed: 0, throttle: 0, braking: false } as any, 0, false, true);
    hull.updateMatrixWorld(true);
    expect(driver.root.getWorldScale(new T.Vector3()).y).toBeCloseTo(1, 6);
    const garagePose = driverPose(0, 0, 0, 0, 0, true);
    expect(
      driver.bones
        .get('leftfoot')!
        .getWorldPosition(new T.Vector3())
        .distanceTo(
          driver.root.localToWorld(new T.Vector3(...garagePose.legs.l.ankle).multiplyScalar(fitScale))
        )
    ).toBeLessThan(0.012);
    const materialNames = new Set<string>();
    driver.root.traverse((o) => {
      if (o instanceof T.Mesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          materialNames.add(m.name);
    });
    expect(materialNames.has('Turi multi-view head')).toBe(true);
    expect(materialNames.has('model')).toBe(true);
    for (const yaw of [0, 1.2, -2])
      for (const steer of [-1, 0, 1]) {
        hull.position.set(12, 2, -3);
        hull.rotation.set(0.1, yaw, 0.08);
        const racer = {
          steering: steer,
          acceleration: 8,
          yawRate: 1.2,
          speed: 30,
          throttle: 1,
          braking: false
        } as any;
        driver.update(racer, 3, false, false);
        hull.updateMatrixWorld(true);
        const pose = driverPose(steer, 8, 1.2, 30, 3, false, { throttle: 1 });
        for (const [side, key] of [
          ['left', 'l'],
          ['right', 'r']
        ] as const) {
          expect(
            humanoidPalmPoint(driver.bones, side).distanceTo(
              driver.root.localToWorld(new T.Vector3(...pose.arms[key].hand).multiplyScalar(fitScale))
            )
          ).toBeLessThan(0.012);
          expect(
            driver.bones
              .get(side + 'foot')!
              .getWorldPosition(new T.Vector3())
              .distanceTo(
                driver.root.localToWorld(new T.Vector3(...pose.legs[key].ankle).multiplyScalar(fitScale))
              )
          ).toBeLessThan(0.012);
        }
      }
    const geometryBefore = new Map<T.Mesh, T.BufferGeometry>();
    source.scene.traverse((o) => {
      if (o instanceof T.Mesh) geometryBefore.set(o, o.geometry);
    });
    const racer = {
      steering: 0,
      acceleration: 0,
      yawRate: 0,
      speed: 0,
      throttle: 0,
      braking: false
    } as any;
    driver.update(racer, 4, true, true);
    driver.update(racer, 4, false, true);
    for (const [mesh, geometry] of geometryBefore)
      expect(mesh.geometry).toBe(geometry);
    driver.dispose();
    driver.dispose();
  }
);

it('banks Turi through the spine while the hips, palms and shoes keep their contacts',async()=>{
  const bytes=readFileSync(new URL('../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const source=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const driver=new TuriKartDriver(source.scene,'#fff'),hull=new T.Group();
  hull.add(driver.root);hull.scale.setScalar(2/2.7);hull.rotation.set(.14,1.4,.18);
  hull.position.set(18,7,32);
  const point=(name:string)=>driver.root.worldToLocal(driver.bones.get(name)!.getWorldPosition(new T.Vector3()));
  const race={steering:0,acceleration:0,yawRate:0,speed:30,throttle:0,braking:false} as any;
  driver.update(race,0,false);
  const hip=point('hips'),head=point('head'),spine=driver.bones.get('spine')!.quaternion.clone();
  for(let tick=1;tick<=90;tick++){
    const sign=tick<=45?1:-1;
    const racer={...race,steering:-sign,yawRate:sign*1.5,braking:sign>0,throttle:sign<0?1:0,acceleration:-sign*23};
    driver.update(racer,tick/60,false);
    const pose=driverPose(racer.steering);
    expect(point('hips').distanceTo(hip)).toBeLessThan(.00001);
    for(const [side,key] of [['left','l'],['right','r']] as const){
      const palm=driver.root.worldToLocal(humanoidPalmPoint(driver.bones,side));
      expect(palm.distanceTo(new T.Vector3(...pose.arms[key].hand).multiplyScalar(2/2.7))).toBeLessThan(.012);
      const along=point(side+'handmiddle1').sub(point(side+'hand')).normalize();
      const across=point(side+'handindex1').sub(point(side+'handpinky1')).normalize();
      const tangent=new T.Vector3(-Math.sin(pose.wheelAngle),Math.cos(pose.wheelAngle),0);
      expect(along.z).toBeGreaterThan(.98);
      // Finger bases sit at different depths. Compare their projection
      // perpendicular to the palm, the same basis used by the grip solver.
      across.addScaledVector(along,-across.dot(along)).normalize();
      expect(across.dot(tangent)).toBeGreaterThan(.999);
      const toe=point(side+'toebase').sub(point(side+'foot')).normalize();
      expect(Math.abs(toe.x)).toBeLessThan(.01);
      expect(toe.z).toBeGreaterThan(.9);
    }
    if(tick===45||tick===90){
      expect((point('head').x-head.x)*sign).toBeGreaterThan(.025);
      expect(driver.bones.get('spine')!.quaternion.angleTo(spine)).toBeGreaterThan(.04);
    }
  }
  driver.update(race,2,true,true);
  expect(point('head').distanceTo(head)).toBeLessThan(.003);
  driver.dispose();
});


it('mounts Revolución Turi on each fitted seat and keeps both grips fixed to the actual rotating wheel', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({name:'EXT_texture_webp', loadTexture: async () => new T.Texture()}));
  const load = async (url:string) => {
    const data = readFileSync(new URL('../../../public' + url, import.meta.url));
    return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
  };
  const source = await load(selectedPlayerUrl());
  const releaseSurface = prepareHumanMaterials(source);
  for (const kart of ['apex', 'oopi']) {
    const model = prepareVehicleAsset(await load('/assets/kart-royale/karts/'+kart+'.glb'), kart);
    const body = model.getObjectByName('body')!, wheel = model.getObjectByName('steering_wheel')!;
    const driver = new TuriKartDriver(source,'#fff',kart === 'oopi');
    driver.mount(body,wheel);
    driver.root.traverse(o=>{
      if(o instanceof T.Mesh && o.material.name==='Turi multi-view head')
        expect(o.material.customProgramCacheKey()).toContain('turi-hija-head');
    });
    const bone = (name:string) => body.worldToLocal(driver.bones.get(name)!.getWorldPosition(new T.Vector3()));
    const grip = (side:'left'|'right') => wheel.worldToLocal(humanoidPalmPoint(driver.bones,side));
    const hips = bone('hips'), left = grip('left'), right = grip('right');
    expect(hips.z).toBeCloseTo(-.26, 2);
    expect(hips.y).toBeGreaterThan(kart === 'oopi' ? .65 : .55);
    expect(left.x).toBeGreaterThan(.18);
    expect(right.x).toBeCloseTo(-left.x, 4);
    // Test the actual GLB faces. A fixed palm point alone still allows
    // the thumb, pinky and ring finger bones to pass through the wheel.
    wheel.updateWorldMatrix(true,true);
    const ray=new T.Raycaster(), direction=new T.Vector3();
    for (const side of ['left','right']) {
      const at=(digit:string)=>driver.bones.get(side+'hand'+digit)!.getWorldPosition(new T.Vector3());
      for (const digit of ['thumb','index','middle','ring','pinky']) {
        for (let j=1;j<=3;j++) {
          const start=at(digit+j);
          direction.subVectors(at(digit+(j+1)),start);
          ray.far=direction.length();
          ray.set(start,direction.normalize());
          expect(ray.intersectObject(wheel,true),kart+' '+side+' '+digit+j).toHaveLength(0);
        }
      }
    }
    expect(bone('leftleg').x - bone('rightleg').x).toBeGreaterThan(.35);
    const clothes:T.MeshStandardMaterial[] = [];
    driver.root.traverse(o => {
      if(o instanceof T.Mesh && o.material.name === 'model') clothes.push(o.material);
    });
    expect(clothes[0].customProgramCacheKey()).toContain('turi-clothing-v1');
    for (let i=0; i<=45; i++) {
      const turn = Math.cos(i*Math.PI/15);
      model.position.set(17,5,-27);
      model.rotation.set(.19,turn*2.4,-.23);
      // The rendered rack can lag raw controls during a countersteer.
      wheel.rotation.z = -.86 * turn;
      driver.update({steering:turn,speed:28,acceleration:turn*25,yawRate:-2*turn,
        airborne:i<15,jumpVelocity:6-i,landingImpact:i===15?.95:0} as any,i/60,i%2===0);
      expect(hips.distanceTo(bone('hips'))).toBeLessThan(.0001);
      expect(grip('left').distanceTo(left)).toBeLessThan(.001);
      expect(grip('right').distanceTo(right)).toBeLessThan(.001);
    }
    // The acceleration pose has to clear both actual steering wheels.
    wheel.rotation.z=0;
    const pace={steering:0,speed:30,yaw:0,yawRate:0,acceleration:0};
    driver.update(pace as any,2,false);
    const relaxed=bone('head');
    // Keep all input constant and move just the rendered rack. The
    // outside arm advances and lifts, then releases on opposite lock.
    const elevated=bone('leftarm');
    wheel.rotation.z=.86;
    driver.update(pace as any,2,false);
    expect(bone('leftarm').y-elevated.y).toBeGreaterThan(.02);
    expect(bone('leftarm').z-elevated.z).toBeGreaterThan(.015);
    wheel.rotation.z=-.86;
    driver.update(pace as any,2,false);
    expect(elevated.y-bone('leftarm').y).toBeGreaterThan(.02);
    expect(grip('right').distanceTo(right)).toBeLessThan(.001);
    wheel.rotation.z=0;
    for(let i=1;i<=30;i++){
      driver.update({...pace,boosting:true} as any,2+i/60,false);
      expect(hips.distanceTo(bone('hips'))).toBeLessThan(.0001);
      expect(grip('left').distanceTo(left)).toBeLessThan(.001);
      expect(grip('right').distanceTo(right)).toBeLessThan(.001);
    }
    expect(bone('head').z-relaxed.z).toBeGreaterThan(.018);
    driver.dispose();
  }
  releaseSurface();
});
