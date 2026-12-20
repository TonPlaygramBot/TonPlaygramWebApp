// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { createAmbulance, dispatchAmbulance, stepAmbulance } from './ambulance.mjs';
import { createAmbulanceView } from './ambulanceView';

it('pools the medical van, counter-rotates the rear doors and folds the cot onto its deck',()=>{
  const view=createAmbulanceView(), a=createAmbulance();
  const s={session:{field:{press:{}},crowd:{agents:[]}},player:{x:0,z:-9}};
  function frame(t:number,calm=false) {
    stepAmbulance(s,a,t-a.age);
    view.update(a,t,calm);
  }
  try {
    view.update(a,0,false);
    expect(view.group.children).toHaveLength(0);
    dispatchAmbulance(a,-1,s.player);
    frame(1);
    const van=view.group.getObjectByName('Tirana · Ambulancë') as T.Group;
    const cot=view.group.getObjectByName('Ambulancë · barelë') as T.Mesh;
    const doors=van.children.filter(o=>o.name==='Ambulancë · rear leaf');
    expect(cot.visible).toBe(false);
    expect(doors).toHaveLength(2);
    expect(doors[0].rotation.y).toBeCloseTo(0);
    frame(2.55);
    expect(cot.visible).toBe(true);
    expect(doors[0].rotation.y).toBeCloseTo(-doors[1].rotation.y);
    expect(doors[1].rotation.y).toBeGreaterThan(1.5);
    expect(cot.position.z).toBe(s.player.z);
    frame(4.4,true);
    const local=van.worldToLocal(cot.getWorldPosition(new T.Vector3()));
    expect(local.z).toBeCloseTo(1.5);
    expect(local.y).toBeCloseTo(.84);
    expect(cot.children[0].scale.y).toBeLessThan(.1);
    frame(4.8);
    expect(doors[1].rotation.y).toBe(0);
    expect(cot.visible).toBe(false);
    frame(6.6);
    expect(view.group.visible).toBe(false);
    dispatchAmbulance(a,0,{x:1,z:-42});
    frame(.3);
    expect(view.group.getObjectByName(van.name)).toBe(van);
    const release=vi.spyOn(cot.geometry,'dispose');
    view.dispose();
    view.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(view.group.children).toHaveLength(0);
  } finally {
    view.dispose();
  }
});
