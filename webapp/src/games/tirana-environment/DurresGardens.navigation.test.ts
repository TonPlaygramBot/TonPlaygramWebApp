import {expect,it} from 'vitest';
import * as T from 'three';
import {UrbanJunctionDetails} from '../tirana-landmarks/UrbanJunctionDetails';
import {ZOGU_I_ZI} from '../tirana-landmarks/junctionLandmarks.mjs';
import {DurresGardens} from './DurresGardens';
import {JASHARI,DURRES_GARDENS} from './durresGardens.mjs';

function spray(group:T.Group) {
  const jets=group.getObjectByName('Fountain:streams-and-spray') as T.Mesh;
  const positions=jets.geometry.getAttribute('position') as T.BufferAttribute;
  return {jets,positions};
}

it('stages one Karl Topia and animates an existing buffer on the supplied clock',()=>{
  const layer=new UrbanJunctionDetails();
  layer.update({x:30,z:50},true,1);
  expect(layer.group.children[0].children).toHaveLength(0);
  layer.update(ZOGU_I_ZI,false,1);
  const {jets,positions}=spray(layer.group);
  expect(positions.array.every(Number.isFinite)).toBe(true);
  const version=positions.version, before=positions.array.slice();
  layer.update(ZOGU_I_ZI,false,1.001);
  expect(positions.version).toBe(version);
  layer.update(ZOGU_I_ZI,false,1.25);
  expect(positions.version).toBeGreaterThan(version);
  expect(positions.array.some((v,i)=>v!==before[i])).toBe(true);
  layer.update({...ZOGU_I_ZI,x:ZOGU_I_ZI.x+145},true,2);
  expect(jets.visible).toBe(false);
  expect(positions.version).toBe(version+1);
  layer.update(ZOGU_I_ZI,true,0);
  expect(jets.visible).toBe(true);
  expect(spray(layer.group).positions).toBe(positions);
  layer.dispose();
});

it('keeps water outside the memorial pad and releases all active batches once',()=>{
  const layer=new DurresGardens();
  for(const {center:[x,z]} of DURRES_GARDENS)layer.update(1,{x,z});
  layer.update(2.25,JASHARI);
  const {positions}=spray(layer.group);
  for(let t=0;t<10;t++){
    layer.update(t*.121,JASHARI);
    for(let i=0;i<positions.count;i++){
      const dx=positions.getX(i)+JASHARI.x-JASHARI.memorial[0];
      const dz=positions.getZ(i)+JASHARI.z-JASHARI.memorial[1];
      if(Math.hypot(dx,dz)<.48)throw Error('Jet over the memorial pad');
    }
  }
  let released=0;
  layer.group.traverse(o=>{
    if(o instanceof T.Mesh)o.geometry.addEventListener('dispose',()=>released++);
  });
  layer.dispose();layer.dispose();
  expect(released).toBe(6);
  expect(layer.group.children).toHaveLength(0);
});

it('excludes the mapped pond and each individual plot from the racing corridor',()=>{
  const layer=new DurresGardens(()=>true);
  for(const {center:[x,z]} of DURRES_GARDENS)layer.update(5,{x,z});
  expect(layer.group.children.flatMap(o=>o.children)).toHaveLength(0);
  layer.dispose();
});
