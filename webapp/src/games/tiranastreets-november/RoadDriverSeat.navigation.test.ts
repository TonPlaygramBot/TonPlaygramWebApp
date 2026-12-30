// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {Box3, Group, Mesh, MeshStandardMaterial, Scene, Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {CITY_CIVILIAN_URL, prepareCityCivilian} from './cityCivilian';
import {seatRoadDriver,tintFocusGlass} from './RoadDriverSeat';
import {CIVILIAN_VEHICLE_MODELS,COLLECTION_BY_ID} from './shared/vehicleCollection.mjs';

it('places the real civilian rig at each current GLB mount even with a moving, banked fallback body', async () => {
  const bytes=readFileSync(new URL('../../../public'+CITY_CIVILIAN_URL,import.meta.url));
  const {scene:human}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  prepareCityCivilian(human);
  const box=new Box3().setFromObject(human);
  const scale=1.78/(box.max.y-box.min.y);
  const centre=box.getCenter(new Vector3());
  human.scale.setScalar(scale);
  human.position.set(-centre.x,-box.min.y,-centre.z).multiplyScalar(scale);
  const root=new Scene(), driver=new Group(), vehicle=new Group(), body=new Group();
  driver.add(human);
  driver.scale.setScalar(.83);
  root.add(driver,vehicle);
  root.position.set(4,1,3);
  expect(seatRoadDriver(driver,vehicle,'city-ev')).toBe(false);
  vehicle.add(body);
  body.rotation.y=-Math.PI/2;
  body.position.set(.03,-.04,.02);
  const hips=driver.getObjectByName('Hips')!;
  for (const key of ['city-car','city-ev','sedan','sedan-sports']) {
    const asset=COLLECTION_BY_ID.get(CIVILIAN_VEHICLE_MODELS[key])!;
    for(const yaw of [-1.57, .42, Math.PI]) {
      vehicle.rotation.set(.02,yaw,-.065);
      vehicle.position.set(500+yaw,18,-703);
      hips.position.y+=.001;
      expect(seatRoadDriver(driver,vehicle,key)).toBe(true);
      const expected=body.localToWorld(new Vector3().fromArray(asset.driverSeat));
      expect(hips.getWorldPosition(new Vector3()).distanceTo(expected)).toBeLessThan(1e-6);
      expect(driver.quaternion.angleTo(vehicle.quaternion)).toBeLessThan(1e-6);
      for(const side of ['L','R']) {
        const point=(joint:string)=>body.worldToLocal(driver.getObjectByName(joint+side)!.getWorldPosition(new Vector3()));
        const foot=point('Foot'),hand=point('Wrist');
        expect(foot.y).toBeGreaterThan(.2);
        expect(foot.x).toBeGreaterThan(asset.driverSeat[0]+.3);
        expect(hand.x).toBeGreaterThan(asset.driverSeat[0]+.24);
        expect(hand.y).toBeGreaterThan(asset.driverSeat[1]+.2);
      }
    }
  }
});

it('keeps the Focus driver visible through the named glass without tinting paint',()=>{
  const group=new Group(), glass=new Mesh(undefined,new MeshStandardMaterial()), paint=glass.clone();
  paint.material=glass.material.clone();
  glass.name='glass';
  glass.material.name='Tinted automotive glass';
  paint.material.name='Car_Paint';
  paint.name='body';
  group.add(glass,paint);
  tintFocusGlass(group);
  expect(glass.material.transparent).toBe(true);
  expect(glass.material.depthWrite).toBe(false);
  expect(paint.material.transparent).toBe(false);
  expect(paint.material.depthWrite).toBe(true);
});
