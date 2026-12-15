import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {ForegroundFrame} from './ForegroundFrame';
import {FirstPersonBody} from './FirstPersonBody';
import {createBody} from './playerCore.mjs';
import {streetOpticalView} from './streetOpticalView.mjs';
import {ROYALE_LOADOUT_CHOICES} from '../battle-royale/royaleStarter.mjs';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

// Reproduce the colour-pass hook order without a GPU. Sample a local point
// shared by the hand and prop, then check that the scene has been restored.
function drawPoint(node:T.Mesh,camera:T.PerspectiveCamera) {
  const matrix=node.matrixWorld.clone();
  const args=[{} as T.WebGLRenderer, new T.Scene(), camera, node.geometry, node.material as T.Material, new T.Group()] as const;
  node.onBeforeRender(...args);
  const p=new T.Vector3().applyMatrix4(node.matrixWorld).project(camera);
  node.onAfterRender(...args);
  expect(node.matrixWorld.equals(matrix)).toBe(true);
  return p;
}

test('zoom preserves the on-screen grip and occlusion depth, isolated to the active view',()=>{
  const frame=new ForegroundFrame(), scene=new T.Scene();
  const hand=new T.Mesh(), prop=new T.Mesh(), shadow=new T.Mesh();
  shadow.name='full-body-shadow-only';
  hand.add(shadow);scene.add(hand,prop);
  const oldBefore=vi.fn(), oldAfter=vi.fn();
  hand.onBeforeRender=oldBefore;hand.onAfterRender=oldAfter;
  const camera=new T.PerspectiveCamera(57,390/844,.15,600);
  camera.position.set(274,1.6,-421);camera.rotation.set(.64,-1.28,0,'YXZ');
  camera.updateMatrixWorld(true);
  hand.position.set(.02,-.09,-.42).applyMatrix4(camera.matrixWorld);
  prop.position.copy(hand.position);scene.updateMatrixWorld(true);
  const ordinary=hand.position.clone().project(camera);
  let steady:T.Vector3|undefined;
  for (const fov of [57,36,22,14,57]) {
    camera.fov=fov;camera.updateProjectionMatrix();
    frame.update(camera,hand,prop,prop,1);
    const p=drawPoint(prop,camera);
    steady??=p;
    expect(p.distanceTo(steady)).toBeLessThan(1e-8);
    expect(drawPoint(hand,camera).distanceTo(p)).toBeLessThan(1e-8);
    expect(p.z).toBeCloseTo(ordinary.z,8);
    expect(p.y).toBeLessThan(-.1);
    expect(p.y).toBeGreaterThan(-1);
    const world=hand.position.clone().project(camera);
    expect(drawPoint(shadow,camera).distanceTo(world)).toBeLessThan(1e-8);
    expect(drawPoint(hand,camera.clone()).distanceTo(world)).toBeLessThan(1e-8);
  }
  expect(oldBefore).toHaveBeenCalledTimes(10);
  expect(oldAfter).toHaveBeenCalledTimes(10);
  frame.clear();
  expect(hand.onBeforeRender).toBe(oldBefore);
  expect(hand.onAfterRender).toBe(oldAfter);
  expect(drawPoint(hand,camera).distanceTo(ordinary)).toBeLessThan(1e-8);
});

test('Career and Royale keep every loaded starter visible through zoom and detach the pass on exit',()=>{
  const scene=new T.Scene(), group=new T.Group(), avatar=new T.Mesh();
  group.add(avatar);scene.add(group);
  const actor={group,model:'local-player'} as Actor;
  const camera=new T.PerspectiveCamera(21,360/800,.15,600);
  const base=avatar.onBeforeRender, rig=new FirstPersonBody(scene);
  const body=Object.assign(createBody(),{grounded:true,wall:1,aim:true});
  const player={x:0,z:0,speed:0,health:100,weapon:'',inventory:{scope4x:{}},nextShot:0} as Player;
  const cached=(rig as unknown as {models:Map<string,T.Group>}).models;
  let scoped=0;
  for (const royale of [false,true]) {
    for (const {id} of ROYALE_LOADOUT_CHOICES) {
      const model=new T.Group().add(new T.Mesh());
      cached.set(id,model);
      player.weapon=id;
      rig.update(actor,player,body,1,1/60,undefined,true,undefined,undefined,royale);
      const sight=streetOpticalView(player,body);
      if (sight.mode==='scope') scoped++;
      expect(sight.hideHeldProp).toBe(false);
      rig.setEyeView(true,camera);
      expect(rig.weapon.visible,id).toBe(true);
      expect(model.parent).toBe(rig.weapon);
      expect(avatar.onBeforeRender).not.toBe(base);
    }
    rig.setEyeView(false,camera);
    expect(avatar.onBeforeRender).toBe(base);
  }
  expect(scoped).toBeGreaterThan(0);
  rig.setEyeView(true,camera);
  rig.dispose();
  expect(avatar.onBeforeRender).toBe(base);
  expect(rig.weapon.parent).toBeNull();
});

test('the measured silhouette of a tall model stays below the marker at full magnification',()=>{
  const camera=new T.PerspectiveCamera(18,360/800,.15,600);
  const frame=new ForegroundFrame();
  const avatar=new T.Group(), prop=new T.Group(), model=new T.Group();
  const top=new T.Mesh(new T.BoxGeometry(.01,.01,.01));
  top.position.set(0,.16,0);
  model.add(top);
  frame.measure(model);
  prop.add(model);
  prop.position.set(0,-.06,-.25);
  prop.updateMatrixWorld(true);
  expect(top.getWorldPosition(new T.Vector3()).project(camera).y).toBeGreaterThan(1);
  frame.update(camera,avatar,prop,model,1);
  const displayed=drawPoint(top,camera);
  expect(displayed.y).toBeLessThan(-.2);
  expect(displayed.y).toBeGreaterThan(-.45);
  frame.clear();
  expect(drawPoint(top,camera).y).toBeGreaterThan(1);
  top.geometry.dispose();
  top.material.dispose();
});

test('the display copy follows camera changes and a pending swap unmounts the old object',()=>{
  const scene=new T.Scene(),group=new T.Group(),camera=new T.PerspectiveCamera();
  scene.add(group);
  const actor={group,model:'local-player'} as Actor;
  const body=Object.assign(createBody(),{grounded:true,wall:1,aim:true});
  const player={x:0,z:0,speed:0,health:100,weapon:'grenadeBlastAttack',inventory:{},nextShot:0} as Player;
  const rig=new FirstPersonBody(scene);
  const cache=rig as unknown as {models:Map<string,T.Group>;displayModels:Map<string,T.Group>;loading:Set<string>};
  const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  const source=new T.Group().add(mesh),copy=source.clone(true);
  const release=vi.spyOn(mesh.geometry,'dispose');
  cache.models.set(player.weapon,source);
  cache.displayModels.set(player.weapon,copy);
  const render=(first:boolean)=>{
    rig.update(actor,player,body,1,1/60,undefined,first);
    rig.setEyeView(first,camera);
  };
  render(true);
  expect(copy.parent).toBe(rig.weapon);
  expect(source.parent).toBeNull();
  render(false);
  expect(source.parent).toBe(rig.weapon);
  expect(copy.parent).toBeNull();
  render(true);
  player.weapon=ROYALE_LOADOUT_CHOICES[0].id;
  cache.loading.add(player.weapon);
  render(true);
  expect(copy.parent).toBeNull();
  expect(rig.weapon.visible).toBe(false);
  rig.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  expect(cache.displayModels.size).toBe(0);
});

test('long portrait art leaves the bottom of frame before the near plane without changing world depth',()=>{
  for(const [w,h] of [[360,800],[390,844],[430,932]]){
    const camera=new T.PerspectiveCamera(57,w/h,.15,600);
    camera.updateMatrixWorld(true);
    const frame=new ForegroundFrame(), prop=new T.Mesh(), hand=new T.Mesh();
    prop.userData.longPortraitArt=true;
    prop.position.set(0,-.04,-.151);
    hand.position.copy(prop.position);
    prop.updateMatrixWorld();hand.updateMatrixWorld();
    const ordinary=prop.position.clone().project(camera);
    frame.update(camera,hand,prop,prop,1);
    const displayed=drawPoint(prop,camera);
    expect(displayed.distanceTo(drawPoint(hand,camera))).toBeLessThan(1e-8);
    expect(displayed.z).toBeCloseTo(ordinary.z,8);
    expect(displayed.y).toBeLessThan(-1);
    prop.position.set(0,0,-.82);
    prop.updateMatrixWorld();
    expect(drawPoint(prop,camera).y).toBeCloseTo(-.065,7);
    frame.clear();
    expect(drawPoint(hand,camera).distanceTo(ordinary)).toBeLessThan(1e-8);
  }
});
