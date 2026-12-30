// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {buildCareerVan,withVanBrakes} from './CareerVan';
import {CAREER_VANS} from './shared/vehicleCollection.mjs';
import {collectRollingWheels,rollWheels} from './rollingWheels';
import {applyCivilianAppearance} from './CivilianVehicleAppearance';
import {CivilianPlateRegistry} from './shared/civilianAppearance.mjs';
import {poseVehicleDoors} from './street-career/vehicleTransfer.mjs';

for(const [key,asset] of CAREER_VANS){
  it(key+' uses a fitted road shell, four rolling tyres and hinged front doors',()=>{
    const source=buildCareerVan(key==='cargo-van');
    const bounds=new T.Box3().setFromObject(source,true);
    const size=bounds.getSize(new T.Vector3());
    expect(Math.abs(bounds.min.y)).toBeLessThan(.005);
    expect(size.x).toBeCloseTo(asset.width,1);
    expect(size.y).toBeCloseTo(asset.height,1);
    expect(size.z).toBeCloseTo(asset.length,1);
    expect(source.children[0].localToWorld(new T.Vector3().fromArray(asset.driverSeat)).toArray())
      .toEqual([expect.closeTo(.448,3),expect.closeTo(.72,3),expect.closeTo(.469,3)]);
    const wheels=collectRollingWheels(source);
    expect(wheels.length).toBe(4);
    expect(wheels.filter(w=>w.steer)).toHaveLength(2);
    rollWheels(wheels,8,1/60);
    for(const wheel of wheels){
      expect(wheel.pivot.quaternion.angleTo(wheel.rest)).toBeGreaterThan(.1);
      expect(wheel.pivot.getWorldPosition(new T.Vector3()).y).toBeCloseTo(wheel.radius);
    }
    const car={id:'test-van',model:'sedan',x:0,z:0,heading:0,speed:0,steering:0,vx:0,vz:0,driver:null};
    poseVehicleDoors(source,{car,side:0,opening:1,progress:.5});
    expect(source.getObjectByName('BodyDoorLColor1')!.rotation.y).toBeCloseTo(-.85);
    expect(source.getObjectByName('BodyDoorRColor1')!.rotation.y).toBe(0);
    let glass=0,triangles=0;
    source.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      triangles+=o.geometry.index!.count/3;
      if(o.material.name==='Van glass'){
        expect(o.material.transparent).toBe(true);
        expect(o.material.depthWrite).toBe(false);
        glass++;
      }
    });
    expect(glass).toBe(3);
    expect(triangles).toBeLessThan(25000);
  });
}

it('keeps brake state, registration and paint private while sharing geometry',()=>{
  const source=buildCareerVan(true),plates=new CivilianPlateRegistry();
  const mount=(id:string)=>{
    const car=source.clone();
    const appearance=withVanBrakes(car,applyCivilianAppearance(car,source,'cargo-van',id,'z',plates));
    const light=car.getObjectByName('Van brake lights') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
    const door=car.getObjectByName('BodyDoorRColor1') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial[]>;
    return {car,light,appearance,door};
  };
  const a=mount('traffic-11'),b=mount('traffic-12');
  expect(a.car.userData.civilianRegistration).not.toBe(b.car.userData.civilianRegistration);
  expect(a.door.geometry).toBe(b.door.geometry);
  expect(a.door.material[1]).not.toBe(b.door.material[1]);
  a.appearance.brake!(true);
  expect(a.light.material.color.getHex()).toBe(0xff3426);
  expect(b.light.material.color.getHex()).toBe(0x92121a);
  const disposed:string[]=[];
  a.light.material.addEventListener('dispose',()=>disposed.push('lamps'));
  a.door.material[1].addEventListener('dispose',()=>disposed.push('paint'));
  a.appearance.dispose();
  expect(disposed).toEqual(['lamps','paint']);
  b.appearance.dispose();
});
