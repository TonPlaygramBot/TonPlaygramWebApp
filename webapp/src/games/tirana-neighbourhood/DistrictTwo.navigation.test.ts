// @vitest-environment node
import {expect,it} from 'vitest';
import {Box3,Mesh,Raycaster,Vector3} from 'three';
import {atm,gate,entrance,districtTwoSites,buildDistrictTwo} from './DistrictTwo';

it('keeps the approach open and covers the old ground-floor bars with a single backed portal',()=>{
  const group=buildDistrictTwo(districtTwoSites());
  group.updateMatrixWorld(true);
  expect(group.children).toHaveLength(2);
  expect(Math.abs(gate.x-entrance.x)).toBeLessThan(.2);
  const forward=new Vector3(0,0,-1);
  for(const x of [957.34,958,958.6]){
    const ray=new Raycaster(new Vector3(x,1.2,194),forward);
    const [hit]=ray.intersectObject(group);
    expect(hit.point.z).toBeGreaterThan(188.38);
    expect(hit.point.z).toBeLessThan(188.8);
  }
  const ray=new Raycaster(new Vector3(atm.x,1.29,195),forward);
  expect(ray.intersectObject(group)[0].point.z).toBeCloseTo(atm.z+.22,1);
  for(const obj of group.children){
    const mesh=obj as Mesh;
    expect(mesh.geometry.index).toBeTruthy();
    expect(mesh.geometry.attributes.position.count).toBeLessThan(6000);
  }
});
it('checks each footprint independently before placing anything on a race course',()=>{
  const sites=districtTwoSites(x=>x>951);
  const box=new Box3().setFromObject(buildDistrictTwo(sites));
  expect(box.max.x).toBeLessThan(939);
  expect(box.min.z).toBeGreaterThan(199);
  expect(buildDistrictTwo(districtTwoSites(()=>true)).children).toHaveLength(0);
});
