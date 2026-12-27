// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { begin, step } from '../../revolucion/campaign.mjs';
import { preset } from '../../revolucion/session.mjs';
import { districts, toWorld } from '../../revolucion/cityWalk.mjs';
import { toptaniIndex } from '../../revolucion/toptani.mjs';
import { cityAssetBytes } from '../../cityAssetBytes.mjs';
import { humanoidBones } from '../humanoidRig.mjs';
import { CareerMarchView } from './CareerMarchView';

afterEach(() => {
  cityAssetBytes.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Read the production crowd and police GLBs with real bones and clips.
// Stand in only for browser image, GPU texture and canvas APIs.
function browser() {
  const media = {matches:true};
  vi.stubGlobal('window', {location: {href:'https://career.test/'}, matchMedia: () => media});
  vi.stubGlobal('Image', class { async decode() {} });
  vi.stubGlobal('Path2D', class {});
  const context = new Proxy({}, {get: () => () => ({addColorStop(){},width:140})});
  vi.stubGlobal('document', {createElement: () => ({getContext: () => context})});
  vi.stubGlobal('fetch', async (href:string) => {
    const {pathname} = new URL(href, window.location.href);
    return new Response(readFileSync(new URL('../../../../../public' + pathname, import.meta.url)));
  });
  const parse = GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockImplementation(function(this:GLTFLoader, bytes, path) {
    this.register(() => ({name:'NO_TEXTURES', loadTexture: async () => new T.Texture()}));
    return parse.call(this, bytes, path);
  });
  return media;
}

it('projects live rigs, trucks and a joined objective through all seven Career frames without taking the camera', async () => {
  const media = browser();
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(65, .55, .035, 1300);
  const player = new T.Group();
  scene.add(player);
  const view = new CareerMarchView(scene, camera);
  const root = scene.getObjectByName('Career · Revolucion')!;
  const rally = root.getObjectByName('Career · rally point')!;
  const position = new T.Vector3();
  try {
    expect(await view.ready).toBe(true);
    for (const index of districts.keys()) {
      const march = begin(0, false, {...preset('free'), district:index});
      const session = march.session!;
      step(march, {x:0,y:0}, 1/60, true);
      const center = session.target;
      Object.assign(march.player, {x:center.x, z:center.z+4});
      const eye = toWorld(index, {x:center.x, z:center.z+9, y:2.6});
      const target = toWorld(index, center);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(target.x, target.y+1, target.z);
      const oldPosition = camera.position.clone(), oldRotation = camera.quaternion.clone();
      const p = {...march.player};
      view.update(march, .033, false);
      let visible = 0;
      root.traverseVisible(o => {
        if (o instanceof T.InstancedMesh && o.morphTexture) visible += o.count;
        if (o instanceof T.SkinnedMesh && o.name === 'Marcher') visible++;
      });
      expect(visible).toBeGreaterThan(0);
      const one = session.crowd.agents.find(a => a.faction === 'marcher')!;
      Object.assign(one, {x:center.x, z:center.z-1, hidden:false, visible:true});
      for (const agent of session.crowd.agents) if (agent.faction === 'marcher' && agent !== one) Object.assign(agent, {visible:false});
      view.update(march, .033, false);
      expect(root.visible).toBe(true);
      expect(rally.visible).toBe(false);
      view.update(march, .033, true);
      expect(rally.visible).toBe(true);
      expect(rally.getWorldPosition(position).distanceTo(new T.Vector3(target.x,target.y,target.z))).toBeLessThan(.00001);
      const actors = root.children.filter(g => g.visible && !g.name.startsWith('Career · press') && g.getObjectByName('Marcher'));
      expect(actors.some(g => Math.hypot(g.position.x-one.x, g.position.z-one.z)<.001)).toBe(true);
      expect(actors.length).toBeLessThanOrEqual(8);
      expect(root.getObjectByName('Street · police barriers')?.visible ?? false).toBe(index===toptaniIndex);
      const field = session.field!;
      for (const [name, local] of [
        ['Tirana 27 · PRESS', field.press.van], ['Career · press 17', field.press.crew[0]],
        ['FNSH · Ndihma e parë', field.kart!], ['FNSH · Gaz', field.supportKarts![0]], ['FNSH · Gomë', field.supportKarts![1]]
      ] as const) {
        const unit = root.getObjectByName(name)!;
        const site = toWorld(index, local);
        expect(unit.visible, name).toBe(true);
        expect(unit.getWorldPosition(position).distanceTo(new T.Vector3(site.x, site.y, site.z))).toBeLessThan(.00001);
      }
      const white = root.getObjectByName('Tirana • water tanker')!;
      const tank = march.trucks.find(t => t.model==='white' && !t.reserveUnit);
      if (tank && white.visible) {
        const site = toWorld(index, tank);
        expect(white.getWorldPosition(position).distanceTo(new T.Vector3(site.x, site.y, site.z))).toBeLessThan(.00001);
      }
      if (index === 0) {
        const reporter = root.getObjectByName('Career · press 17')!;
        const cam = reporter.getObjectByName('Reporter camera')!;
        const bones = humanoidBones(reporter);
        const person = field.press.crew[0];
        Object.assign(person,{filming:true, slipAge:-1, stagger:0, injury:0, yaw:0, vx:0, vz:-1.5});
        view.update(march, .033, true);
        expect(cam.position.y).toBeCloseTo(1.54);
        media.matches = false;
        person.filming = false;
        const leg = bones.get('leftupleg')!;
        const start = leg.quaternion.clone();
        view.update(march, .033, true);
        expect(cam.position.y).toBeCloseTo(1.54);
        expect(leg.quaternion.angleTo(start)).toBeLessThan(.001);
        person.z -= .15;
        march.elapsed += .1;
        view.update(march, .1, true);
        expect(cam.position.y).toBeLessThan(1.4);
        expect(cam.position.y).toBeGreaterThan(1.13);
        expect(leg.quaternion.angleTo(start)).toBeGreaterThan(.01);
        for (const [side,x,z] of [['left',-.1,-.062],['right',.085,.051]] as const) {
          const target = cam.localToWorld(new T.Vector3(x,-.082,z));
          expect(bones.get(side+'hand')!.getWorldPosition(position).distanceTo(target),side).toBeLessThan(.08);
        }
        person.vz = 1.5;
        person.z += .15;
        march.elapsed += .1;
        view.update(march, .1, true);
        expect(leg.quaternion.angleTo(start)).toBeLessThan(.005);
        person.slipAge = .6;
        march.elapsed += .6;
        view.update(march, .1, true);
        expect(cam.position.y).toBeLessThan(.85);
        media.matches = true;
        view.update(march, .1, true);
        expect(cam.position.y).toBeCloseTo(1.13);
      }
      expect(camera.position).toEqual(oldPosition);
      expect(camera.quaternion.equals(oldRotation)).toBe(true);
      expect(march.player).toEqual(p);
      expect(scene.children).toEqual([player,root]);
      view.update(null, .033, false);
      expect(root.visible).toBe(false);
    }
  } finally {
    const rig = root.getObjectByName('Marcher') as T.SkinnedMesh;
    const released = vi.spyOn(rig.skeleton,'dispose');
    view.dispose();
    view.dispose();
    expect(released).toHaveBeenCalledTimes(1);
    expect(scene.children).toEqual([player]);
  }
}, 30_000);

it('can leave during asset decoding without late rigs or a second street', async () => {
  browser();
  const scene = new T.Scene();
  const view = new CareerMarchView(scene, new T.PerspectiveCamera());
  view.dispose();
  expect(await view.ready).toBe(false);
  view.update(begin(0, false, preset('free')), .016, true);
  expect(scene.children).toHaveLength(0);
}, 30_000);
