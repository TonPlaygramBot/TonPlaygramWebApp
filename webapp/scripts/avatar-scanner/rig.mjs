// Optional CPU integration check. Supply the project's existing local GLB.
// Only the model geometry, skeleton, animations and material names are used.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { attachAvatarHead } from '../../src/games/shared/avatarScanner/gameAdapter.ts'
import { createHead, oval } from '../../src/games/shared/avatarScanner/portrait.ts'
import topology from '../../src/games/shared/avatarScanner/topology.ts'

const path = process.argv[2]
if (!path) throw new Error('Supply the path to turi-b-hija-c99d2b79.glb')
const file = await readFile(path)
assert.equal(file.toString('ascii', 0, 4), 'glTF')
const len = file.readUInt32LE(12)
const doc = JSON.parse(file.toString('utf8', 20, 20 + len))
doc.materials = doc.materials.map(({name}) => ({name}))
delete doc.images
delete doc.textures
delete doc.samplers
const json = Buffer.from(JSON.stringify(doc))
assert.ok(json.length <= len)
file.fill(32, 20, 20 + len)
json.copy(file, 20)
const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.length)
const {scene, animations} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')
const local = clone(scene)
// The real createHead meshes with generic canonical landmarks. CPU geometry
// only, so no photo, image decoder, browser or GPU is needed for this test.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w*h*4) }),
      putImageData() {}
    })
  })
}
const skin = [182, 142, 116]
const head = createHead({
  points: topology.base.map(([x,y,z]) => new T.Vector3(x*10,(y-2.664)*10,(z+2.43)*10)),
  uv: topology.base.flatMap(([x,y]) => [x/20+.5,y/20+.5]),
  skin, rim: oval.map(() => skin), face: new T.Texture(), detail: 512
}, 'short', '#392819')
const mount = attachAvatarHead(local, head, {replaceTuriHead:true})
assert.ok(mount, 'Unsupported project rig')
const {group} = mount
assert.ok(group.getObjectByName('NeckJoin'))
assert.equal(head.getObjectByName('NeckJoin'), undefined)
assert.equal(group.getObjectByName('Portrait').geometry, head.getObjectByName('Portrait').geometry)
const origin = group.getWorldPosition(new T.Vector3())
assert.ok(Math.abs(origin.y - 1.598) < .003)
const bone = group.parent
const relative = group.position.clone()
const mixer = new T.AnimationMixer(local)
let frames = 0
for (const clip of animations) {
  mixer.stopAllAction()
  mixer.clipAction(clip).reset().play()
  for (let i=0;i<24;i++) {
    mixer.update(clip.duration/24)
    const anchor = bone.localToWorld(relative.clone())
    assert.ok(group.getWorldPosition(new T.Vector3()).distanceTo(anchor) < 1e-6)
    frames++
  }
}
assert.ok(frames > 0)
mount.detach()
assert.equal(group.parent, null)
assert.equal(group.getObjectByName('NeckJoin'), undefined)
const hidden = []
local.traverse(o => { if (o.isSkinnedMesh && !o.visible) hidden.push(o.name) })
assert.equal(hidden.length, 0)
console.log('Passed', animations.map(c => c.name), frames, 'frames, bind eye height in metres', origin.y)
