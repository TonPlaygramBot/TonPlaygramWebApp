// @vitest-environment node
import {expect, it} from 'vitest';
import {Vector3} from 'three';
import {load} from '../../../scripts/vehicle-wheels/loadAsset.mjs';
import {prepareModelWheels,collectRollingWheels,rollWheels} from './rollingWheels';

it('keeps all four Focus hubs outside the rim barrels while rolling either way', async()=>{
  const root=await load(new URL('../../../public/assets/tirana-streets/vehicle-collection/ford.glb',import.meta.url));
  prepareModelWheels(root,'ford');
  const wheels=collectRollingWheels(root);
  expect(wheels).toHaveLength(4);
  const centres=wheels.map(w=>w.pivot.getWorldPosition(new Vector3()));
  for(const speed of [0, 11, -11]){
    rollWheels(wheels,speed,.031);
    root.updateMatrixWorld(true);
    for(const [i,wheel] of wheels.entries()){
      const centre=centres[i],point=new Vector3();
      expect(wheel.pivot.getWorldPosition(point).distanceTo(centre)).toBeLessThan(1e-6);
      const mesh=wheel.pivot.children.find(child=>child.name.startsWith('Wheel_'));
      if(!mesh || !('geometry' in mesh))throw Error('Missing Focus wheel');
      const positions=(mesh as import('three').Mesh).geometry.getAttribute('position');
      let count=0,offset=0;
      for(let j=0;j<positions.count;j++){
        point.fromBufferAttribute(positions,j).applyMatrix4(mesh.matrixWorld).sub(centre);
        if(Math.hypot(point.x,point.y)<.06){offset+=point.z*Math.sign(centre.z);count++;}
      }
      expect(count).toBeGreaterThan(100);
      expect(offset/count).toBeGreaterThan(.06);
    }
  }
});
