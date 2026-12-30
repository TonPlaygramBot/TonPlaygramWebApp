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
import { careerMotionClips } from '../../tiranastreets-november/street-career/careerMotionClips'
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

test('retired bodies migrate to Classic and unknown IDs fall back to Turi', async () => {
  const scope = avatarScope('body-test')!
  const blob = new Blob([new Uint8Array(20)])
  for (const body of [undefined, 'https://example.org/any.glb', '__proto__', 'operator', 'classic', 'rpm-current']) {
    await saveAvatarHead(scope, { body, blob, outfit: 'original', enabled: true })
    const expected = body === 'operator' || body === 'classic' ? 'classic' : body === 'rpm-current' ? body : 'turi'
    expect(avatarBody(body).id).toBe(expected)
    expect((await readAvatar(scope))?.body).toBe(expected)
  }
  await removeAvatarHead(scope)
})

test('a retired body in an existing profile keeps the scan and its privacy preference', async () => {
  const scope=avatarScope('body-test')!
  const blob=new Blob(['existing locally generated head'])
  // Write the old record directly so the current save path cannot migrate
  // the identifier before readAvatar sees it.
  await saveAvatarHead(scope,{body:'turi',blob,outfit:'original',enabled:true})
  await new Promise<void>((resolve,reject)=>{
    const open=indexedDB.open('tpg-private-avatar-v1',1)
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('heads','readwrite')
      tx.oncomplete=()=>{db.close();resolve()}
      tx.onabort=()=>{db.close();reject(tx.error)}
      tx.objectStore('heads').put({blob,body:'operator',outfit:'olive',enabled:false},scope)
    }
  })
  const profile=await readAvatar(scope)
  expect(profile).toMatchObject({body:'classic',outfit:'olive',enabled:false})
  expect(await profile?.blob.text()).toBe(await blob.text())
  expect(AVATAR_BODIES.some(b=>b.url.includes('operator'))).toBe(false)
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

// Intersect the posterior meridian of the generated mesh in eye space.
function napeAt(p:T.BufferAttribute | T.InterleavedBufferAttribute, y:number) {
  let i = 24
  while (i+48 < p.count && p.getY(i+48) < y) i += 48
  const t = (y - p.getY(i)) / (p.getY(i+48) - p.getY(i))
  return T.MathUtils.lerp(p.getZ(i), p.getZ(i+48), t)
}

test('scanned profiles keep a stable nape and widen into the shoulders without folding', () => {
  const {head,mm} = scannedHead()
  for (const width of [.84, 1, 1.16]) for (const setback of [0,8]) {
    mm.userData.neckFit = {...bands,width,depth:width,contour:[width,width,width],wrap,setback}
    const release = previewNeck(head)!
    const g = (head.getObjectByName('NeckJoin') as T.Mesh).geometry
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    expect(Math.abs(napeAt(p,-.070) + .076)).toBeLessThan(.002)
    expect(napeAt(p,-.145)).toBeLessThan(napeAt(p,-.110))
    expect(p.getX(12) - p.getX(6*48+12)).toBeGreaterThan(.011)
    for (let i=0; i<p.count; i++) {
      const a = i*Math.PI/24
      const outward = n.getX(i)*Math.sin(a) + n.getZ(i)*Math.cos(a)
      expect(outward).toBeGreaterThan(.45)
    }
    release()
  }
})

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
  expect(neck).not.toBeInstanceOf(T.SkinnedMesh)
  expect(neck.geometry.getAttribute('skinWeight')).toBeUndefined()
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
  const base = neck.getObjectByName('InspectionBase') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  expect(base.geometry.getAttribute('position').array.slice(0,48*3)).toEqual(p.array.slice(0,48*3))
  expect(base.geometry.index!.count).toBe(48*3)
  expect(base.geometry.getAttribute('normal').getY(48)).toBeLessThan(-.99)
  const closeGeometry = vi.spyOn(base.geometry,'dispose')
  const closeMaterial = vi.spyOn(base.material,'dispose')
  const dispose = vi.spyOn(neck.geometry,'dispose')
  clear()
  expect(dispose).toHaveBeenCalledOnce()
  expect(closeGeometry).toHaveBeenCalledOnce()
  expect(closeMaterial).toHaveBeenCalledOnce()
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

// Exercise actual deformed vertices, including an actor already in an idle
// animation when the head is attached. Compare in chest and skull space so
// the normalization wrapper and a tilted torso cannot hide a drifting seam.
function verifyNeckAnchors(actor: T.Object3D, group: T.Group, hidden: T.Object3D[]) {
  const join = group.getObjectByName('NeckJoin') as T.SkinnedMesh
  expect(join.getObjectByName('InspectionBase')).toBeUndefined()
  expect(join.isSkinnedMesh).toBe(true)
  expect(hidden.some(mesh => (mesh as T.SkinnedMesh).skeleton === join.skeleton)).toBe(true)
  const head = group.parent!, neck = head.parent!, chest = neck.parent!
  const { bones, boneInverses } = join.skeleton
  const bind = boneInverses[bones.indexOf(head as T.Bone)].clone().invert().multiply(group.matrix)
  const chestLocal = boneInverses[bones.indexOf(chest as T.Bone)].clone().multiply(bind)
  const p = join.geometry.getAttribute('position'), weights = join.geometry.getAttribute('skinWeight')
  let error = 0, neckInfluence = 0
  for (let i = 0; i < p.count; i++) {
    neckInfluence = Math.max(neckInfluence, weights.getY(i))
    error = Math.max(error, Math.abs(1 - weights.getX(i) - weights.getY(i) - weights.getZ(i)))
  }
  expect(error).toBeLessThan(1e-6)
  expect(neckInfluence).toBeGreaterThan(.2)
  const rotations = [head, neck, chest].map(node => node.quaternion.clone())
  for (const sign of [-1, 0, 1]) {
    head.quaternion.copy(rotations[0]); head.rotateY(sign*.72).rotateX(.28*sign)
    neck.quaternion.copy(rotations[1]); neck.rotateZ(.19*sign)
    chest.quaternion.copy(rotations[2]); chest.rotateX(-.14*sign)
    actor.updateMatrixWorld(true)
    const base = new T.Matrix4().multiplyMatrices(chest.matrixWorld, chestLocal)
    const vertex = new T.Vector3(), expected = new T.Vector3()
    let drift = 0
    for (let i = 0; i < 48; i++) {
      for (const index of [i, p.count - 48 + i]) {
        join.getVertexPosition(index, vertex).applyMatrix4(join.matrixWorld)
        expected.fromBufferAttribute(p, index).applyMatrix4(index < 48 ? base : group.matrixWorld)
        drift = Math.max(drift, vertex.distanceTo(expected))
      }
    }
    expect(drift).toBeLessThan(1e-6)
  }
  ;[head, neck, chest].forEach((node, i) => node.quaternion.copy(rotations[i]))
  actor.updateMatrixWorld(true)
}

// End rings can still track their bones exactly while a strip between them
// folds flat. Compare every deformed triangle with its own bind-space area.
function verifyNeckDeformation(actor: T.Object3D, join: T.SkinnedMesh, clips: T.AnimationClip[]) {
  const { index, attributes } = join.geometry
  if (!index || !index.count || !clips.length) throw new Error('Missing neck faces or motion clips')
  const rest = Array.from({length:attributes.position.count}, (_, i) =>
    new T.Vector3().fromBufferAttribute(attributes.position, i))
  const posed = rest.map(() => new T.Vector3())
  const triangle = new T.Triangle()
  const area = (points:T.Vector3[], i:number) =>
    triangle.set(points[index.getX(i)], points[index.getX(i+1)], points[index.getX(i+2)]).getArea()
  const mixer = new T.AnimationMixer(actor)
  let minRatio = Infinity
  for (const clip of clips) {
    const action = mixer.clipAction(clip).play()
    // Include the deepest collar bends measured in 120 samples of Idle.
    for (const phase of [0, 26/120, 32/120, .5, 65/120, .75]) {
      mixer.setTime(clip.duration * phase)
      actor.updateMatrixWorld(true)
      posed.forEach((v, i) => join.getVertexPosition(i, v))
      for (let i=0; i<index.count; i+=3) {
        minRatio = Math.min(minRatio, area(posed,i) / area(rest,i))
      }
    }
    action.stop()
  }
  mixer.uncacheRoot(actor)
  expect(minRatio).toBeGreaterThan(.2)
}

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
  expect(attachAvatarHead(actor, head, { ...options, body: body.id === 'turi' ? 'classic' : 'turi' })).toBeNull()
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
  expect(hidden.length).toBe({ turi: 1, classic: 2, 'rpm-current': 6 }[body.id])
  for (const [mesh] of hidden) expect(template.getObjectByName(mesh.name)?.visible).toBe(true)
  if (body.id === 'classic') expect(animations.map(a=>a.name)).toEqual(['Idle','Walk','Run'])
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
  mm.userData.neckFit = { ...bands, wrap, depth: .92, depthContour: [.88,.92,.96], setback: 6 }
  const fitted = attachAvatarHead(actor, head, options)!
  const g = (fitted.group.getObjectByName('NeckJoin') as T.Mesh).geometry
  const p = g.getAttribute('position')
  expect(p.count).toBe((body.id === 'rpm-current' ? 13 : 16)*48)
  expect(g.getAttribute('color').count).toBe(p.count)
  expect(p.array.slice(0,48*3)).toEqual(basePosition.array.slice(0,48*3))
  expect(p.array.slice(-48*3)).toEqual(basePosition.array.slice(-48*3))
  if(body.id==='classic'){
    // At 70 mm below the eyes this jacket already covers the nape.
    // Test its actual diagonal opening in the authored bind space instead.
    const skin=fitted.group.getObjectByName('NeckJoin') as T.SkinnedMesh
    const bind=skin.skeleton.boneInverses[5].clone().invert().multiply(fitted.group.matrix)
    const rim=(i:number)=>new T.Vector3().fromBufferAttribute(p,6*48+i).applyMatrix4(bind)
    for(let i=0;i<48;i++){
      const edge=rim(i)
      expect(Math.abs(edge.y+.5*edge.z-1.480)).toBeLessThan(.001)
    }
    // Measured at front, side and rear. Cover the edge by at most 10 mm.
    for(const overlap of [rim(0).z-.031,rim(12).x-.0725,-rim(24).z-.094]){
      expect(overlap).toBeGreaterThan(0)
      expect(overlap).toBeLessThan(.010)
    }
    for(let i=24;i<p.count-48;i+=48)expect(p.getY(i+48)).toBeGreaterThan(p.getY(i))
  }else expect(Math.abs(napeAt(p,-.070) + .076)).toBeLessThan(.004)
  verifyNeckAnchors(actor, fitted.group, hidden.map(([part]) => part))
  verifyNeckDeformation(actor, fitted.group.getObjectByName('NeckJoin') as T.SkinnedMesh,
    animations.length ? animations : careerMotionClips(template))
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

test('profile depth follows eye-relative height on a sloped ring and leaves both sockets fixed', () => {
  const { head, mm } = scannedHead()
  const sample = (depthContour?: number[]) => {
    mm.userData.neckFit = { ...bands, wrap, depth: 1, depthContour }
    const release = previewNeck(head)!
    const p = (head.getObjectByName('NeckJoin') as T.Mesh).geometry.getAttribute('position')
    release()
    return p
  }
  const base = sample(), fitted = sample([.9, 1, 1.1])
  expect(fitted.array.slice(0, 48*3)).toEqual(base.array.slice(0, 48*3))
  expect(fitted.array.slice(-48*3)).toEqual(base.array.slice(-48*3))
  expect(fitted.getZ(3*48)).toBeGreaterThan(base.getZ(3*48))
  expect(fitted.getZ(9*48)).toBeLessThan(base.getZ(9*48))
  // The middle ring is 112 mm below the eyes in front and 108 mm at the nape.
  const front = 6*48, rear = front + 24
  expect(fitted.getZ(front) - base.getZ(front)).toBeCloseTo(.0053*T.MathUtils.smoothstep(112,102,118), 7)
  expect(base.getZ(rear) - fitted.getZ(rear)).toBeCloseTo(.0053*T.MathUtils.smoothstep(108,102,118), 7)
  for (const bad of [[], [.9, NaN, 1.1], [.9, 1, 2]]) expect(sample(bad).array).toEqual(base.array)
})
