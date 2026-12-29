// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { HumanModelLoader } from '../../tiranastreets-november/HumanModelLoader'
import 'fake-indexeddb/auto'
import { AVATAR_BODIES, avatarBody } from './bodies'
import { attachAvatarHead } from './gameAdapter'
import { avatarScope, readAvatar, removeAvatarHead, saveAvatarHead } from './storage'
import { normalizePlayableHuman } from '../../tiranastreets-november/street-career/humanoidRig.mjs'

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'accountId' ? 'body-test' : 'google:body' })
  vi.stubGlobal('self', globalThis)
  // Exercise the real rig, topology, bind matrices and animations without GPU upload.
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
  vi.stubGlobal('ProgressEvent', class {})
  vi.stubGlobal('Image', class { height = 1; onload?: () => void; set src(_url: string) { queueMicrotask(() => this.onload?.()) } })
})
afterEach(() => vi.unstubAllGlobals())

test('old or invalid IDs resolve to Turi, valid IDs survive local storage', async () => {
  const scope = avatarScope('body-test')!
  const blob = new Blob([new Uint8Array(20)])
  for (const body of [undefined, 'https://example.org/any.glb', '__proto__', 'operator', 'rpm-current']) {
    await saveAvatarHead(scope, { body, blob, outfit: 'original', enabled: true })
    const expected = body === 'operator' || body === 'rpm-current' ? body : 'turi'
    expect(avatarBody(body).id).toBe(expected)
    expect((await readAvatar(scope))?.body).toBe(expected)
  }
  await removeAvatarHead(scope)
})

for (const body of AVATAR_BODIES) test(body.label + ' replaces only its own face parts and follows the joint', async () => {
  const file = readFileSync(new URL('../../../../public' + body.url, import.meta.url))
  expect(file.length).toBe(body.size)
  expect(createHash('sha256').update(file).digest('hex')).toBe(body.sha256)
  const { scene, animations } = await new HumanModelLoader().parseAsync(Uint8Array.from(file).buffer, '')
  const template = normalizePlayableHuman(scene)
  const actor = clone(template)
  const head = new T.Group()
  const mm = new T.Group()
  mm.name = 'HeadGeometry'
  mm.scale.setScalar(.001)
  const ear = new T.Mesh(new T.BoxGeometry(20, 50, 24))
  ear.geometry.setAttribute('color', new T.Float32BufferAttribute([.45,.32,.21], 3))
  ear.name = 'Ear_L'
  mm.add(ear, new T.Mesh(new T.BoxGeometry(180, 220, 202)))
  head.add(mm)
  head.rotation.y = .25
  const options = { replaceTuriHead: true, body: body.id }
  expect(attachAvatarHead(template.clone(), head, options)).toBeNull()
  expect(attachAvatarHead(actor, head, { ...options, body: body.id === 'turi' ? 'operator' : 'turi' })).toBeNull()
  const original = new Map<T.Object3D, boolean>()
  actor.traverse((mesh: T.Object3D) => original.set(mesh, mesh.visible))
  const mount = attachAvatarHead(actor, head, options)!
  expect(mount).toBeTruthy()
  expect(mount.group.getObjectByName('NeckJoin')).toBeTruthy()
  expect(mount.group.parent?.name).toMatch(/head$/i)
  expect(head.parent).toBeNull()
  expect(head.rotation.y).toBe(.25)
  expect(head.getObjectByName('NeckJoin')).toBeUndefined()
  const hidden = [...original].filter(([mesh, visible]) => visible && !mesh.visible)
  expect(hidden.length).toBe({ turi: 1, operator: 4, 'rpm-current': 6 }[body.id])
  for (const [mesh] of hidden) expect(template.getObjectByName(mesh.name)?.visible).toBe(true)
  if (body.id === 'operator') expect(actor.getObjectByName('Cube007')?.visible).toBe(true)
  const joint = mount.group.parent!
  const local = mount.group.position.clone()
  if (animations.length) {
    const mixer = new T.AnimationMixer(actor)
    mixer.clipAction(animations.find(a => a.name === 'Idle') ?? animations[0]).play()
    mixer.update(.43)
  } else joint.rotateY(.42)
  expect(mount.group.getWorldPosition(new T.Vector3()).distanceTo(joint.localToWorld(local))).toBeLessThan(.0001)
  mount.setFirstPerson(true)
  expect(mount.group.visible).toBe(false)
  mount.detach()
  for (const [mesh, visible] of original) expect(mesh.visible).toBe(visible)
}, 60000)
