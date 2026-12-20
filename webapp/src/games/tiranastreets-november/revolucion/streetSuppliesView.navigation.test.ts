// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { begin } from './campaign.mjs';
import { preset } from './session.mjs';
import { createSupplyView } from './streetSuppliesView';
import { supplySites } from './streetSupplies.mjs';

it('four fixed street batches follow the remaining stock and release their own GPU resources', () => {
  const scene = new T.Group(), view = createSupplyView();
  scene.add(view.group);
  const s = begin(0,false,preset('free'));
  const t = s.tour!, row = t.supplies![t.district];
  const mesh = view.group.children as T.InstancedMesh<T.BufferGeometry,T.Material>[];
  expect(mesh).toHaveLength(4);
  const resources = mesh.flatMap(m=>[m,m.material,m.geometry].map(r=>vi.spyOn(r,'dispose')));
  const matrices = mesh.map(m=>m.instanceMatrix);
  try {
    view.update(s);
    expect(view.group.visible).toBe(true);
    const visible = supplySites[t.district].filter(p=>Math.hypot(p.x,p.z)<=20);
    const expected = (kind:string) => visible.filter(p=>p.kind===kind).length;
    expect(mesh.map(m=>m.count)).toEqual([
      expected('chalk')*3+expected('ink')*4,expected('flare')*2,expected('flare')*2,expected('ink')
    ]);
    for (const m of mesh) {
      expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
    }
    const uploads = matrices.map(m=>m.version);
    view.update(s);
    expect(matrices.map(m=>m.version)).toEqual(uploads);
    row.fill(0);
    view.update(s);
    expect(view.group.visible).toBe(false);
    expect(mesh.every(m=>m.count===0)).toBe(true);
    row[0]=1;
    view.update(s);
    expect(mesh.map(m=>m.count)).toEqual([1,0,0,0]);
    expect(view.group.visible).toBe(true);
    row[0]=0;
    row[1]=1;
    view.update(s);
    expect(mesh.map(m=>m.count)).toEqual([0,1,1,0]);
    view.update(s);
    expect(view.group.visible).toBe(true);
    mesh.forEach((m,i)=>expect(m.instanceMatrix).toBe(matrices[i]));
    t.walking=true;
    view.update(s);
    expect(view.group.visible).toBe(false);
    view.update(begin(0));
    expect(view.group.visible).toBe(false);
  } finally {
    view.dispose();
  }
  expect(scene.children).toHaveLength(0);
  expect(view.group.children).toHaveLength(0);
  resources.forEach(dispose=>expect(dispose).toHaveBeenCalledOnce());
});
