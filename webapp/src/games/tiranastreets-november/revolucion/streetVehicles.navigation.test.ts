import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { createStreetVehicle } from './streetVehicles';

const bounds = (group: T.Group) => new T.Box3().setFromObject(group, true);

describe.each(['van', 'lancia'] as const)('%s street vehicle', kind => {
  it('fits the street footprint, faces -Z and opens both front doors outwards', () => {
    const car = createStreetVehicle(kind);
    try {
      const closed = bounds(car.group);
      expect(closed.min.x).toBeCloseTo(-.98, 3);
      expect(closed.max.x).toBeCloseTo(.98, 3);
      expect(closed.min.y).toBeCloseTo(0, 3);
      expect(closed.max.y).toBeCloseTo(kind === 'van' ? 1.93 : 1.49, 2);
      expect(closed.min.z).toBeCloseTo(-2.5, 2);
      expect(closed.max.z).toBeCloseTo(2.5, 1);
      const head = car.group.getObjectByName('Headlights')!;
      const lights = new T.Box3().setFromObject(head);
      expect(lights.min.z).toBeLessThan(-2.35);
      expect(lights.max.z).toBeLessThan(-1.1); // including amber front wing markers
      const tail = car.group.getObjectByName('Brake lamps')!;
      expect(new T.Box3().setFromObject(tail).min.z).toBeGreaterThan(1.5);
      const driver = car.group.getObjectByName('Driver door')!;
      const passenger = car.group.getObjectByName('Passenger door')!;
      car.update(10, true, 1, 0, false);
      expect(driver.localToWorld(new T.Vector3(0, 0, .9)).x).toBeLessThan(-1.55);
      expect(passenger.localToWorld(new T.Vector3(0, 0, .9)).x).toBeGreaterThan(1.55);
      car.update(10, false, 0, 0, true);
      expect(bounds(car.group).equals(closed)).toBe(true);
    } finally {
      car.dispose();
    }
  });

  it('keeps a fully decorated vehicle within seven meshes and 18k triangles', () => {
    const car = createStreetVehicle(kind);
    try {
      car.update(0, true, 1, 3, false);
      let meshes = 0, triangles = 0;
      car.group.traverseVisible(part => {
        if (!(part instanceof T.Mesh)) return;
        meshes++;
        const { index, attributes } = part.geometry;
        const count = part instanceof T.InstancedMesh ? part.count : 1;
        triangles += (index?.count ?? attributes.position.count) * count / 3;
      });
      expect(meshes).toBeLessThanOrEqual(7);
      expect(triangles).toBeLessThanOrEqual(18000);
    } finally {
      car.dispose();
    }
  });

  it('rolls four wheels in a single draw, avoids redundant uploads and respects reduced motion', () => {
    const car = createStreetVehicle(kind);
    try {
      const wheels = car.group.getObjectByName('Alloy wheels') as T.InstancedMesh;
      expect(wheels.count).toBe(4);
      const initial = wheels.instanceMatrix.array.slice();
      car.update(4, false, 0, 0, false);
      expect(wheels.instanceMatrix.array).not.toEqual(initial);
      const version = wheels.instanceMatrix.version;
      car.update(4, true, .5, 0, false);
      expect(wheels.instanceMatrix.version).toBe(version);
      car.update(5, false, .5, 0, true);
      expect(wheels.instanceMatrix.array).toEqual(initial);
      car.update(6, false, .5, 0, true);
      expect(wheels.instanceMatrix.version).toBe(version + 1);
    } finally {
      car.dispose();
    }
  });

  it('shares static geometry while keeping lamps separate, releasing the last reference exactly once', () => {
    const a = createStreetVehicle(kind), b = createStreetVehicle(kind);
    const shell = (g: T.Group) => g.getObjectByName('Coachwork') as T.Mesh;
    const lamp = (g: T.Group) => (g.getObjectByName('Brake lamps') as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>).material;
    const releaseBody = vi.spyOn(shell(a.group).geometry, 'dispose');
    const releaseLamp = vi.spyOn(lamp(a.group), 'dispose');
    try {
      expect(shell(a.group).geometry).toBe(shell(b.group).geometry);
      expect(shell(a.group).material).toBe(shell(b.group).material);
      expect(lamp(a.group).color.equals(lamp(b.group).color)).toBe(true);
      a.update(2, true, .9, 3, false);
      expect(lamp(a.group).color.r).toBeGreaterThan(lamp(b.group).color.r);
      a.dispose();
      a.dispose();
      a.update(1, true, 1, 2, false);
      expect(a.group.children).toHaveLength(0);
      expect(releaseBody).not.toHaveBeenCalled();
      expect(releaseLamp).toHaveBeenCalledTimes(1);
      b.dispose();
      expect(releaseBody).toHaveBeenCalledTimes(1);
    } finally {
      a.dispose();
      b.dispose();
    }
  });
});

it('draws the three festival layers only on the saloon and resets without rebuilding', () => {
  const van = createStreetVehicle('van'), saloon = createStreetVehicle('lancia');
  try {
    const stamp = (g: T.Group) => g.getObjectByName('Festival · livery') as T.Mesh;
    van.update(1, true, 0, 3, false);
    expect(stamp(van.group)).toBeUndefined();
    expect(stamp(saloon.group)).toBeUndefined();
    saloon.update(1, false, 0, 1, false);
    const mesh = stamp(saloon.group);
    const release = vi.spyOn(mesh.geometry, 'dispose');
    for (const level of [1, 2, 3, 0, 1]) {
      saloon.update(1, false, 0, level, true);
      expect(stamp(saloon.group)).toBe(mesh);
      expect(mesh.visible).toBe(level > 0);
      expect(mesh.geometry.drawRange.count).toBe(mesh.geometry.attributes.position.count * level / 3);
    }
    saloon.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    van.dispose();
    saloon.dispose();
  }
});
