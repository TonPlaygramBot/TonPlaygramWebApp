// @vitest-environment node
import {expect, it} from 'vitest';
import {Group, Mesh, MeshStandardMaterial, Texture, type BufferGeometry, type Object3D} from 'three';
import {load} from '../../../scripts/vehicle-wheels/loadAsset.mjs';
import {prepareVehicleMaterials} from './vehicleMaterials';
import {prepareCareerGlazing} from './CareerGlazing';

const openSides = 'Meshesmiutulffrontglass1Mtl';

it.each([
  ['benz', ['Meshesmiutufrontglass1Mtl', 'Meshesmiutulrrearglass1Mtl',
    'Meshesmiuturearglass1Mtl', 'Meshesmiuturrrearglass1Mtl']],
  ['jaguar', ['Vitre']]
] as const)('corrects only the %s cabin panes after the road wrapper enables shadows', async (id, panes) => {
  const source: Object3D = await load(new URL(
    '../../../public/assets/tirana-streets/vehicle-collection/' + id + '.glb', import.meta.url));
  prepareVehicleMaterials(source);
  const meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  source.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = true;
      meshes.push(node);
    }
  });
  // Sedan and taxi templates can share the GLB's material objects.
  const second = source.clone();
  const before = meshes.map(({material: m}) => ({
    color: m.color.clone(), metalness: m.metalness, opacity: m.opacity, roughness: m.roughness,
    shader: m.onBeforeCompile, depthWrite: m.depthWrite
  }));
  prepareCareerGlazing(source, id);
  prepareCareerGlazing(second, id);

  const changed: string[] = [];
  for (const [i, mesh] of meshes.entries()) {
    const m = mesh.material;
    expect(m.onBeforeCompile).toBe(before[i].shader);
    expect(m.opacity).toBe(before[i].opacity);
    expect(m.roughness).toBe(before[i].roughness);
    expect(mesh.receiveShadow).toBe(true);
    expect(second.getObjectByName(mesh.name)?.castShadow).toBe(mesh.castShadow);
    expect(mesh.visible).toBe(m.name !== openSides);
    expect(second.getObjectByName(mesh.name)?.visible).toBe(mesh.visible);
    if (!mesh.castShadow) changed.push(m.name);
    if (panes.some(name => m.name === name)) {
      expect(m.metalness).toBe(0);
      expect(m.color.g).toBeLessThan(before[i].color.g);
      expect(m.depthWrite).toBe(false);
      expect(m.forceSinglePass).toBe(false);
    } else {
      expect(m.metalness).toBe(before[i].metalness);
      expect(m.color).toEqual(before[i].color);
      expect(m.depthWrite).toBe(before[i].depthWrite);
      if (m.name === openSides) {
        expect(m.opacity).toBe(0);
        expect(m.alphaTest).toBeGreaterThan(0);
        expect(m.transparent).toBe(false);
      }
    }
  }
  const expected = id === 'benz' ? [...panes, openSides] : [...panes];
  expect(changed.sort()).toEqual(expected.sort());
});

it('keeps shadows on mismatched models, textured glass, cutouts and mixed meshes', () => {
  const root = new Group();
  const glass = new MeshStandardMaterial({name: 'Vitre', transparent: true, opacity: .34, metalness: 1});
  const mapped = glass.clone(), cutout = glass.clone();
  mapped.map = new Texture();
  cutout.alphaTest = .4;
  root.add(new Mesh(undefined, mapped), new Mesh(undefined, cutout), new Mesh(undefined, [glass, mapped]));
  root.children.forEach(node => node.castShadow = true);
  prepareCareerGlazing(root, 'jaguar');
  const other = new Mesh(undefined, glass);
  other.castShadow = true;
  prepareCareerGlazing(other, 'audi');
  expect([...root.children, other].every(node => node.castShadow)).toBe(true);
  for (const m of [glass, mapped, cutout]) expect(m.metalness).toBe(1);
});

it('does not hide a child, a tinted opening or a textured replacement',()=>{
  const group=new Group();
  const mask=new MeshStandardMaterial({name:openSides,opacity:0,alphaTest:.5});
  const parent=new Mesh(undefined,mask);
  parent.add(new Mesh());
  const blank=new Mesh(undefined,mask),tinted=new Mesh(undefined,mask.clone()),mapped=new Mesh(undefined,mask.clone());
  tinted.material.opacity=.8;
  mapped.material.alphaMap=new Texture();
  group.add(parent,blank,tinted,mapped);
  prepareCareerGlazing(group,'benz');
  expect(group.children.map(o=>o.visible)).toEqual([true,false,true,true]);
  expect(mask.visible).toBe(true);
});
