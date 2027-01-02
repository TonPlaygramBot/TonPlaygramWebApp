// @vitest-environment node
import {expect, it} from 'vitest';
import {Box3, Group, Mesh, PlaneGeometry, Vector3, PerspectiveCamera, Scene, Vector2} from 'three';
import {load} from '../../../scripts/vehicle-wheels/loadAsset.mjs';
import {collectRollingWheels, prepareModelWheels, rollWheels} from './rollingWheels';
import {ReferenceFacades} from '../tirana-city-source/ReferenceFacades';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {CivilianTrafficView} from './street-career/CivilianTrafficView';
import type {Car} from './shared/engine.mjs';
import {civilianDrawRadius} from './CivilianDrawBounds';

it('encloses the fitted Audi, including rolling, steering and shadow-casting parts', async () => {
  const template: Group = await load(new URL('../../../public/assets/tirana-streets/vehicle-collection/audi.glb', import.meta.url));
  prepareModelWheels(template, 'audi');
  template.rotation.y = -Math.PI / 2;
  template.updateMatrixWorld(true);
  const box = new Box3().setFromObject(template), center = box.getCenter(new Vector3());
  template.position.set(-center.x, -box.min.y, -center.z);
  template.traverse(node => { if (node instanceof Mesh) node.castShadow = true; });
  const group = new Group().add(template).clone(true), source = group.children[0];
  const wheels = collectRollingWheels(group);
  const actor = {group, wheels, model:'sedan-sports', civilianAppearance:{showPlates(){}, dispose(){}}};
  const radius = civilianDrawRadius(actor)!;
  expect(radius).toBeGreaterThan(2.5);
  expect(radius).toBeLessThan(3.5);
  group.position.set(-85, .03, 198);
  group.rotation.set(.12, 2.7, -.053);
  rollWheels(wheels, 21, .042);
  for (const w of wheels) if (w.steer) w.steer.rotation.y = .41;
  expect(civilianDrawRadius(actor)).toBe(radius);
  // Exercise the same eye and actual solid wall as the street view. No
  // visibility toggle may leak to the shadow pass or an adjacent view.
  const scene=new Scene(),camera=new PerspectiveCamera(70,390/844,.15,3600);
  const layer=new ReferenceFacades(WORLD,new Set(['460696070']),{
    careerDetail:true,financeFinish:true,civicWeather:{value:new Vector2()}
  });
  scene.add(group,layer.group);
  camera.position.set(-15.1,1.7,63.5);
  camera.lookAt(-27.08,5.9,81.93);
  const traffic=new CivilianTrafficView();
  function selected(car:Partial<Car>,distance=151){
    traffic.consider(actor,car as Car,distance);
    try{return traffic.select(camera,scene,layer.group)?.has(source)??false;}
    finally{traffic.clear();}
  }
  try{
    expect(selected({})).toBe(true);
    expect(group.visible).toBe(true);
    expect(traffic.select(camera,scene,layer.group)).toBeUndefined();
    for(const car of [{burning:true},{driver:'local'},{health:32},{service:'medical'},{forceVehicle:'unit'}])
      expect(selected(car)).toBe(false);
    expect(selected({},29)).toBe(false);
    camera.position.set(-84,1.7,122);
    camera.lookAt(group.position);
    expect(selected({})).toBe(false);
  }finally{layer.dispose();}
  group.scale.set(-1.4, 1, .9);
  const scaled = civilianDrawRadius(actor)!;
  expect(scaled).toBeCloseTo(radius * 1.4);
  group.updateMatrixWorld(true);
  let far = 0;
  const v = new Vector3();
  group.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      far = Math.max(far, v.distanceTo(group.position));
    }
  });
  expect(far).toBeLessThan(scaled);

  expect(civilianDrawRadius({...actor, model:'sedan'})).toBeUndefined();
  expect(civilianDrawRadius({...actor, wheels:[]})).toBeUndefined();
  expect(civilianDrawRadius({...actor, civilianAppearance:undefined})).toBeUndefined();
  source.userData.wheelRigWarning = 'changed';
  expect(civilianDrawRadius(actor)).toBeUndefined();
  delete source.userData.wheelRigWarning;

  // Lazy attachments must invalidate the root's original bounds.
  group.scale.setScalar(1);
  const plate = new Mesh(new PlaneGeometry(.5, .1));
  plate.name = 'Fictional Albanian registration';
  plate.position.z = 4;
  group.add(plate);
  expect(civilianDrawRadius(actor)).toBeGreaterThan(4);
  const panel = source.children[0].children.find(n => n instanceof Mesh) as Mesh;
  const original = panel.geometry;
  panel.geometry = original.clone();
  panel.geometry.attributes.position.needsUpdate = true;
  expect(civilianDrawRadius(actor)).toBeUndefined();
  panel.geometry = original;
  expect(civilianDrawRadius(actor)).toBeGreaterThan(4);

  // A not-yet-fitted clone must stay visible without a full vertex scan.
  const partial = group.clone(true);
  const body = partial.children[0].children[0].children.find(n =>
    n instanceof Mesh && n.geometry.attributes.position.count > 8) as Mesh;
  body.geometry = body.geometry.clone();
  body.geometry.boundingBox = null;
  expect(civilianDrawRadius({...actor, group:partial, wheels:collectRollingWheels(partial)})).toBeUndefined();
  expect(body.geometry.boundingBox).toBeNull();
}, 120000);
