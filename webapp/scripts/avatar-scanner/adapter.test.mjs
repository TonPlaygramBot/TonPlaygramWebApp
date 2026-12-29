import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { attachAvatarHead } from '../../src/games/shared/avatarScanner/gameAdapter.ts'

// Synthetic actor, no private game assets. Reuses the recorded Hija inverse
// head bind matrix, bone count and head topology counts for the adapter checks.
function fixture() {
  const rig = new T.Group()
  const bones = Array.from({ length: 66 }, () => new T.Bone())
  const chest = bones[3], neck = bones[4], head = bones[5], front = bones[7]
  chest.name = 'mixamorigSpine2'
  neck.name = 'mixamorigNeck'
  head.name = 'mixamorigHead'
  front.name = 'headfront'
  const bind = new T.Matrix4().set(
     .99996281, .00660911, -.00556094, -.01346998,
    -.00556098, .98525459,  .17100510, -1.46035361,
     .00660915,-.17096782,  .98525470,  .29211155,
     0, 0, 0, 1
  ).invert()
  for (const bone of bones) rig.add(bone)
  chest.add(neck)
  neck.add(head)
  head.add(front)
  head.applyMatrix4(bind)
  rig.updateMatrixWorld(true)
  const positions = new T.BufferAttribute(new Float32Array(130154 * 3), 3)
  for (let i = 0; i < positions.count; i++) positions.setXYZ(i, 0, 1.60, 0)
  positions.setXYZ(0, -.090, 1.46, -.11)
  positions.setXYZ(1,  .090, 1.71,  .10)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(288306), 1))
  const skin = new T.SkinnedMesh(geometry, new T.MeshStandardMaterial({ name: 'Turi multi-view head' }))
  skin.name = 'Original'
  skin.bind(new T.Skeleton(bones))
  const torso = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
  torso.name = 'Torso'
  rig.add(skin, torso)
  const avatar = new T.Group()
  const face = new T.Mesh(new T.BoxGeometry(.18, .23, .21), new T.MeshStandardMaterial())
  face.position.y = -.015
  avatar.add(face)
  return { rig, avatar, skin }
}
const opt = { replaceTuriHead: true }
const world = object => object.getWorldPosition(new T.Vector3())

test('bind alignment survives a moving skeleton and scaled parent, with no template changes', () => {
  const {rig, avatar, skin} = fixture()
  const local = clone(rig)
  const other = clone(rig)
  const joint = local.getObjectByName('mixamorigHead')
  avatar.rotation.set(.2, .7, .1)
  avatar.scale.setScalar(4)
  avatar.position.set(4, 3, 2)
  const mount = attachAvatarHead(local, avatar, opt)
  assert.ok(mount)
  assert.equal(mount.group.parent, joint)
  assert.ok(world(mount.group).distanceTo(new T.Vector3(0, 1.59785, -.005)) < 1e-5)
  assert.ok(mount.group.getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion()) < 1e-4)
  const offset = mount.group.position.clone()
  local.scale.setScalar(2)
  local.position.set(1, 2, 3)
  joint.rotateX(.36)
  joint.rotateY(.4)
  assert.ok(world(mount.group).distanceTo(joint.localToWorld(offset.clone())) < 1e-6)
  assert.equal(avatar.parent, null)
  assert.equal(avatar.scale.x, 4)
  assert.equal(skin.visible, true)
  assert.equal(skin.geometry.boundingBox, null)
  assert.equal(skin.material.visible, true)
  assert.equal(other.getObjectByName('Original').visible, true)
  assert.equal(local.getObjectByName('Original').visible, false)
  assert.equal(local.getObjectByName('Torso').visible, true)
  assert.equal(attachAvatarHead(local, avatar, opt), null)
  mount.setFirstPerson(true)
  assert.equal(mount.group.visible, false)
  mount.setFirstPerson(false)
  assert.equal(mount.group.visible, true)
  mount.detach()
  mount.detach()
  assert.equal(mount.group.parent, null)
  assert.equal(local.getObjectByName('Original').visible, true)
})

test('refuses unsafe actors, missing opt-in and ambiguous heads without changing any visibility', () => {
  const {rig, avatar, skin} = fixture()
  assert.equal(attachAvatarHead(rig.clone(), avatar, opt), null)
  assert.equal(attachAvatarHead(clone(rig), avatar), null)
  const detached = clone(rig)
  detached.add(detached.getObjectByName('mixamorigNeck'))
  assert.equal(attachAvatarHead(detached, avatar, opt), null)
  assert.ok(detached.getObjectByName('Original').visible)
  const pair = new T.Group().add(clone(rig), clone(rig))
  assert.equal(attachAvatarHead(pair, avatar, opt), null)
  const local = clone(rig)
  const original = local.getObjectByName('Original')
  assert.equal(attachAvatarHead(local, new T.Group(), opt), null)
  avatar.children[0].scale.setScalar(7)
  assert.equal(attachAvatarHead(local, avatar, opt), null)
  avatar.children[0].scale.setScalar(1)
  original.material = new T.MeshBasicMaterial({ name: 'Head' })
  assert.equal(attachAvatarHead(local, avatar, opt), null)
  original.material = skin.material
  original.geometry = new T.BoxGeometry()
  assert.equal(attachAvatarHead(local, avatar, opt), null)
  original.geometry = skin.geometry
  original.skeleton.boneInverses = original.skeleton.boneInverses.slice()
  original.skeleton.boneInverses[5] = new T.Matrix4()
  assert.equal(attachAvatarHead(local, avatar, opt), null)
  assert.ok(original.visible && skin.visible)
})

test('attaching during an animation exactly matches the pre-animation attachment', () => {
  const {rig, avatar} = fixture()
  const a = clone(rig)
  const b = clone(rig)
  const first = attachAvatarHead(a, avatar, opt)
  for (const root of [a,b]) root.getObjectByName('mixamorigHead').rotateY(.9)
  const second = attachAvatarHead(b, avatar, opt)
  assert.ok(world(first.group).distanceTo(world(second.group)) < 1e-6)
  first.detach()
  second.detach()
})
