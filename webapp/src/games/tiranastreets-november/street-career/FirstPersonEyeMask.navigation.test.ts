import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {FirstPersonBody} from './FirstPersonBody';
import {createBody} from './playerCore.mjs';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

// This stationary pose never boards a car or boat. Skip indexing every road
// and the Lana channel just to place a player looking straight ahead.
vi.mock('./lanaJetSki.mjs', () => ({LANA_SKI_Y: 0}));
vi.mock('./vehicleCore.mjs', () => ({}));
vi.mock('./spatialCore.mjs', () => ({direction3: () => ({x:0,y:0,z:-1})}));

test('an incoming-round close-up does not rebuild the eye cut on every pose update', () => {
  const group = new T.Group(), head = new T.Bone();
  head.name = 'Head';
  const source = new T.BufferGeometry();
  source.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(9), 3));
  source.setAttribute('skinIndex', new T.Uint8BufferAttribute(new Uint8Array(12), 4));
  source.setAttribute('skinWeight', new T.Uint8BufferAttribute(new Uint8Array(12).fill(64), 4, true));
  const mesh = new T.SkinnedMesh(source, new T.MeshStandardMaterial());
  group.add(head, mesh);
  mesh.bind(new T.Skeleton([head]));
  const actor = {group, mixer: new T.AnimationMixer(group)} as Actor;
  const player = {x:0,z:0,speed:0,health:100,weapon:'',nextShot:0} as Player;
  const body = createBody(), rig = new FirstPersonBody(new T.Scene());
  const camera = new T.PerspectiveCamera();
  let time = 0;
  const pose = (defer:boolean) => {
    time += 1/60;
    rig.update(actor,player,body,time,1/60,undefined,true,undefined,undefined,
      false,undefined,undefined,undefined,defer);
  };

  pose(false);
  const first = mesh.geometry;
  expect(first).not.toBe(source);
  pose(true);
  rig.setEyeView(false, camera);
  for (let i=0; i<12; i++) {
    pose(true);
    expect(mesh.geometry).toBe(source);
    rig.setEyeView(false, camera);
  }
  // A blocked cut retains eye view on consecutive frames.
  pose(true);
  rig.setEyeView(true, camera);
  const resumed = mesh.geometry;
  expect(resumed).not.toBe(source);
  pose(true);
  rig.setEyeView(true, camera);
  pose(false);
  expect(mesh.geometry).toBe(resumed);
  rig.dispose();
  expect(mesh.geometry).toBe(source);
});
