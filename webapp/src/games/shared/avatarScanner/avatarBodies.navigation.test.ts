// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { HumanModelLoader } from '../../tiranastreets-november/HumanModelLoader'
import 'fake-indexeddb/auto'
import { AVATAR_BODIES, avatarBody } from './bodies'
import { attachAvatarHead, previewNeck } from './gameAdapter'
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

function scannedHead() {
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
  return { head, mm }
}

const bands = { width: 1.13, contour: [1.09,1.12,1.15], rgb: [[164,102,88],[168,107,92],[170,115,90]], rear: true }
// Distinct chroma for each direction, brighter towards the collar.
const wrap = Array.from({ length: 12*48 }, (_,i) => [
  40+12*Math.floor(i/48), 128+80*Math.sin(i*Math.PI/24), 128+80*Math.cos(i*Math.PI/24)
]).flat()

test('preview closes the scan seam, samples from the eye line and releases its temporary neck', () => {
  const { head, mm } = scannedHead()
  expect(previewNeck(new T.Group())).toBeUndefined()
  const release = previewNeck(head)!
  const fallback = head.getObjectByName('NeckJoin') as T.Mesh
  expect(fallback.geometry.getAttribute('color')).toBeUndefined()
  expect(previewNeck(head)).toBeUndefined()
  release()
  expect(head.getObjectByName('NeckJoin')).toBeUndefined()
  mm.userData.neckFit = { ...bands, wrap, depth: 1.1 }
  const clear = previewNeck(head)!
  const neck = head.getObjectByName('NeckJoin') as T.Mesh
  const p = neck.geometry.getAttribute('position'), c = neck.geometry.getAttribute('color')
  expect(p.count).toBe(13*48)
  expect(c.count).toBe(p.count)
  expect(neck.geometry.index!.count).toBe(12*48*6)
  expect([...neck.geometry.index!.array.slice(-6)]).toEqual([575,528,623,528,576,623])
  const mid = 6*48, top = 12*48
  expect(c.getY(mid+12)).toBeGreaterThan(c.getY(mid+36))
  expect(c.getZ(mid)).toBeGreaterThan(c.getZ(mid+24))
  expect(c.getX(0)).toBeGreaterThan(c.getX(mid))
  expect(c.getX(mid)).toBeGreaterThan(c.getX(top))
  const red = new T.Color(40/255,0,0).convertSRGBToLinear().r
  expect(c.getX(top)).toBeCloseTo(red*.63,6)
  expect(c.getX(top+24)).toBeCloseTo(red*.95,6)
  expect(p.getZ(mid)).toBeCloseTo((53*1.10-17)*.001,6)
  expect(p.getZ(9*48+24)).toBeLessThan(-.075)
  const dispose = vi.spyOn(neck.geometry,'dispose')
  clear()
  expect(dispose).toHaveBeenCalledOnce()
  expect(head.getObjectByName('NeckJoin')).toBeUndefined()
})

test('corrupt or partial wrap ignores profile depth and falls back to legacy bands', () => {
  const { head, mm } = scannedHead()
  for (const data of [wrap.slice(1), new Array(wrap.length), [NaN,...wrap.slice(1)], [256,...wrap.slice(1)]]) {
    mm.userData.neckFit = { ...bands, depth: .84, wrap: data }
    const release = previewNeck(head)!
    const g = (head.getObjectByName('NeckJoin') as T.Mesh).geometry
    expect(g.getAttribute('color').count).toBe(5*48)
    expect(g.getAttribute('position').getZ(2*48)).toBeCloseTo((53*Math.sqrt(1.12)-17)*.001,6)
    release()
  }
})

for (const body of AVATAR_BODIES) test(body.label + ' replaces only its own face parts and follows the joint', async () => {
  const file = readFileSync(new URL('../../../../public' + body.url, import.meta.url))
  expect(file.length).toBe(body.size)
  expect(createHash('sha256').update(file).digest('hex')).toBe(body.sha256)
  const { scene, animations } = await new HumanModelLoader().parseAsync(Uint8Array.from(file).buffer, '')
  const template = normalizePlayableHuman(scene)
  const actor = clone(template)
  const { head, mm } = scannedHead()
  const options = { replaceTuriHead: true, body: body.id }
  expect(attachAvatarHead(template.clone(), head, options)).toBeNull()
  expect(attachAvatarHead(actor, head, { ...options, body: body.id === 'turi' ? 'operator' : 'turi' })).toBeNull()
  const original = new Map<T.Object3D, boolean>()
  actor.traverse((mesh: T.Object3D) => original.set(mesh, mesh.visible))
  const mount = attachAvatarHead(actor, head, options)!
  expect(mount).toBeTruthy()
  const baseNeck = mount.group.getObjectByName('NeckJoin') as T.Mesh
  const basePosition = baseNeck.geometry.getAttribute('position')
  expect(basePosition).toBeTruthy()
  expect(baseNeck.geometry.getAttribute('color')).toBeUndefined()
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
  mm.userData.neckFit = bands
  const next = attachAvatarHead(actor, head, options)!
  const neck = next.group.getObjectByName('NeckJoin') as T.Mesh
  const v = neck.geometry.getAttribute('position')
  expect(neck.geometry.getAttribute('color').count).toBe(v.count)
  expect(v.getX(12)).toBeCloseTo(basePosition.getX(12), 6)
  expect(v.getX(v.count-36)).toBeCloseTo(basePosition.getX(v.count-36), 6)
  expect(v.getX(108)).toBeGreaterThan(basePosition.getX(108))
  next.detach()
  expect(next.group.getObjectByName('NeckJoin')).toBeUndefined()
  mm.userData.neckFit = { ...bands, wrap, depth: .92, setback: 6 }
  const fitted = attachAvatarHead(actor, head, options)!
  const g = (fitted.group.getObjectByName('NeckJoin') as T.Mesh).geometry
  const p = g.getAttribute('position')
  expect(p.count).toBe((body.id === 'turi' ? 16 : 13)*48)
  expect(g.getAttribute('color').count).toBe(p.count)
  expect(p.array.slice(0,48*3)).toEqual(basePosition.array.slice(0,48*3))
  expect(p.array.slice(-48*3)).toEqual(basePosition.array.slice(-48*3))
  fitted.detach()
  expect(fitted.group.getObjectByName('NeckJoin')).toBeUndefined()
  mm.userData.neckFit = {width: NaN, rgb: [[300,0,0]], rear: true}
  const invalid = attachAvatarHead(actor, head, options)!
  const safe = invalid.group.getObjectByName('NeckJoin') as T.Mesh
  expect(safe.geometry.getAttribute('color')).toBeUndefined()
  invalid.detach()
}, 60000)

test('side measurements shift only the exposed neck, never its sockets or width',()=>{
 const {head,mm}=scannedHead()
 const sample=(setback?:number)=>{
  mm.userData.neckFit={...bands,wrap,depth:1.08,setback}
  const release=previewNeck(head)!
  const p=(head.getObjectByName('NeckJoin') as T.Mesh).geometry.getAttribute('position')
  release()
  return p
 }
 const base=sample(),shifted=sample(7)
 for(let i=0;i<base.count;i++){
  expect(shifted.getX(i)).toBe(base.getX(i))
  expect(shifted.getY(i)).toBe(base.getY(i))
  expect(Math.abs(shifted.getZ(i)-base.getZ(i))).toBeLessThan(.00701)
  if(i<48||i>=base.count-48)expect(shifted.getZ(i)).toBe(base.getZ(i))
 }
 expect(shifted.getZ(6*48+12)).toBeCloseTo(base.getZ(6*48+12)-.007,6)
 for(const invalid of [NaN,Infinity,-1,99])expect(sample(invalid).array).toEqual(base.array)
})
