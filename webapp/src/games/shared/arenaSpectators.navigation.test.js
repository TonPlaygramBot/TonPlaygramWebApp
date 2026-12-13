import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createArenaSpectators } from './arenaSpectators.js';

const seats = Array.from({length:240}, (_,i) => {
  const sectionAngle = Math.floor(i/30)*Math.PI/4;
  const theta = sectionAngle + ((i%6)-2.5)*.08;
  return {x:Math.sin(theta)*6,y:.72,z:-Math.cos(theta)*6,yaw:-theta,sectionAngle};
});

test('all arena fans share a bounded mesh, match the seat transform and share stand clipping',()=>{
  const crowd = createArenaSpectators(THREE,seats);
  try {
    expect(crowd.group.children).toHaveLength(1);
    const [mesh] = crowd.group.children;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.count).toBe(seats.length);
    expect(mesh.geometry.index.count/3).toBeLessThanOrEqual(620);
    expect(mesh.material.uniforms.arenaEye.value).toBe(crowd.eye);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    const {kit,complexion,haircut} = mesh.geometry.attributes;
    const jerseys = new Set(), faces = new Set();
    for(let i=0;i<seats.length;i++) {
      jerseys.add(kit.getX(i));
      faces.add(complexion.getX(i));
      mesh.getMatrixAt(i,m);
      const {x,y,z,sectionAngle} = seats[i];
      expect(p.setFromMatrixPosition(m).distanceTo({x,y,z})).toBeLessThan(1e-5);
      expect(p.set(0,0,1).transformDirection(m).dot({x,y:0,z})).toBeCloseTo(-6);
      expect(kit.getW(i)).toBeCloseTo(Math.sin(sectionAngle));
      expect(haircut.getW(i)).toBeCloseTo(-Math.cos(sectionAngle));
    }
    expect(jerseys.size).toBeGreaterThan(9);
    expect(faces.size).toBeGreaterThan(4);
    expect(new THREE.Raycaster().intersectObject(crowd.group)).toHaveLength(0);
  } finally { crowd.dispose(); }
});

test('gestures are deterministic and applause, cheering and reduced motion reuse the same buffers',()=>{
  const crowd = createArenaSpectators(THREE,seats.slice(0,12));
  const [mesh] = crowd.group.children;
  const pose = mesh.geometry.attributes.gesture.data;
  const parent = new THREE.Group();
  parent.add(crowd.group);
  const releases = [mesh,mesh.geometry,mesh.material].map(o=>vi.spyOn(o,'dispose'));
  crowd.update(0,0,true);
  const idle = pose.array.slice();
  crowd.update(2,1,false);
  const cheered = pose.array.slice(), version = pose.version;
  expect(cheered).not.toEqual(idle);
  crowd.update(2.001,1,false);
  expect(pose.version).toBe(version);
  crowd.update(3,1,true);
  expect(pose.array).toEqual(idle);
  crowd.update(6,0,true);
  expect(pose.version).toBe(version+1);
  crowd.update(2,1,false);
  expect(pose.array).toEqual(cheered);
  crowd.dispose();
  crowd.dispose();
  crowd.update(10,1,false);
  expect(pose.version).toBe(version+2);
  expect(parent.children).toHaveLength(0);
  for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
});
