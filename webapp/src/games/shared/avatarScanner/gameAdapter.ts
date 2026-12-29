import {
  Box3, BufferGeometry, Color, Float32BufferAttribute, Group, MathUtils,
  Matrix4, Mesh, MeshStandardMaterial, Vector3
} from 'three'
import type { Object3D, SkinnedMesh } from 'three'

export interface AvatarMount {
  readonly group: Group
  /** Call from each game's local camera transition, including cockpit views. */
  setFirstPerson(hidden: boolean): void
  /** Call before host teardown. Geometry and textures remain owned by the caller. */
  detach(): void
}

const HEAD_MATERIAL = 'Turi multi-view head'
const jointName = (node?: Object3D | null) =>
  node?.name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^mixamorig/, '')

// Read bind-space positions directly, never computing a bounding box on shared buffers.
function headFit(skin: SkinnedMesh, avatar: Group) {
  const { bones, boneInverses } = skin.skeleton
  const bone = bones[5]
  const inv = boneInverses[5]
  if (bones.length !== 66 || boneInverses.length !== 66 || !bone?.isBone ||
      !inv || jointName(bone) !== 'head' || jointName(bone.parent) !== 'neck' ||
      bone.parent !== bones[4] || !bone.children.some(c => jointName(c) === 'headfront')) return null

  // The original head is authored in metres, facing forward. Convert into joint
  // coordinates through the bind matrices, never through the current animation.
  const toJoint = new Matrix4().multiplyMatrices(inv, skin.bindMatrix)
  if (Math.abs(toJoint.determinant() - 1) > .005 || !toJoint.elements.every(Number.isFinite)) return null
  const pivot = new Vector3().setFromMatrixPosition(toJoint.clone().invert())
  if (pivot.distanceTo(new Vector3(.00342, 1.48885, -.03815)) > .002) return null

  const pos = skin.geometry.getAttribute('position')
  const bounds = new Box3()
  const p = new Vector3()
  for (let i = 0; i < pos.count; i++) bounds.expandByPoint(p.fromBufferAttribute(pos, i))
  const target = bounds.getSize(new Vector3())
  const center = bounds.getCenter(new Vector3())
  if (!(target.x > .12 && target.x < .26 && target.y > .15 && target.y < .4 &&
        target.z > .11 && target.z < .32 && Math.abs(center.x) < .04 &&
        Math.abs(center.z) < .08 && Math.abs(center.y - 1.59) < .10)) return null

  // The avatar origin is the eye line between the ears. Preserve its proportions.
  const box = new Box3().setFromObject(avatar, true)
  const size = box.getSize(new Vector3())
  if (!(size.x > .10 && size.x < .36 && size.y > .14 && size.y < .43 &&
        size.z > .09 && size.z < .36 && box.min.y < -.05 && box.max.y > .04 &&
        Math.abs(box.getCenter(p).x) < .06 && Math.abs(p.z) < .09)) return null
  const scale = MathUtils.clamp((target.x / size.x + target.z / size.z) * .5, .90, 1.10)
  // The Hija eye / bridge region is centred at about 1.598 m in its bind pose.
  center.y = pivot.y + .109
  const fit = toJoint.multiply(new Matrix4().makeTranslation(center.x, center.y, center.z))
    .scale(new Vector3(scale, scale, scale))
  return { bone, fit, center, scale }
}

// Turi's original head includes the nape. Bridge the open collar when using
// createHead() alone. Each row is height, centre depth, two radii and front
// drop in millimetres, fitted to the Hija body's sloping upper edge.
function collarFor(avatar: Group, center: Vector3, scale: number) {
  const ear = avatar.getObjectByName('Ear_L') as Mesh | undefined
  const tint = ear?.geometry?.getAttribute('color')
  if (!tint?.count || !avatar.getObjectByName('HeadGeometry') || avatar.getObjectByName('NeckJoin')) return
  // The ear's inner rim is already in linear space and shaded to 62%.
  const skin = new Color(tint.getX(0), tint.getY(0) / .91, tint.getZ(0) / .91).multiplyScalar(.78 / .62)
  const rows = [
    [1450, -40, 66, 64, 11], [1474, -38, 81, 77, 14],
    [1483, -37, 75, 71, 13], [1505, -34, 61, 62, 9],
    [1534, -30, 55, 57, 5], [1560, -25, 45, 49, 0]
  ] as const
  const pos: number[] = [], indices: number[] = [], sides = 48
  for (const [j, [y, z, rx, rz, slope]] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const t = i * Math.PI * 2 / sides
      pos.push((rx * .001 * Math.sin(t) - center.x) / scale,
        ((y - slope * Math.cos(t)) * .001 - center.y) / scale,
        ((z + rz * Math.cos(t)) * .001 - center.z) / scale)
      const a = j * sides + i, b = j * sides + (i + 1) % sides
      if (j) indices.push(a - sides, b - sides, a, b - sides, b, a)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const join = new Mesh(g, new MeshStandardMaterial({ color: skin, roughness: .91 }))
  join.name = 'NeckJoin'
  avatar.add(join)
  return () => {
    join.removeFromParent()
    g.dispose()
    join.material.dispose()
  }
}

/**
 * For an actor-private SkeletonUtils.clone of the Turi B Hija rig only.
 * The head must be a rigid, head-only Group in metres (+Y up, +Z forward).
 * Its root preview transform is ignored. Fail closed and leave the actor intact
 * for unsupported assets, regular Object3D clones or ambiguous scenes.
 */
export function attachAvatarHead(
  actorClone: Object3D,
  head: Group,
  options: { replaceTuriHead?: boolean } = {}
): AvatarMount | null {
  if (options.replaceTuriHead !== true || !head?.isGroup || !head.visible) return null
  const candidates: SkinnedMesh[] = []
  actorClone.traverse(node => {
    const skin = node as SkinnedMesh
    if (skin.isSkinnedMesh && !Array.isArray(skin.material) && skin.material?.name === HEAD_MATERIAL)
      candidates.push(skin)
  })
  const skin = candidates[0]
  if (candidates.length !== 1 || !skin?.visible || !skin.skeleton || skin.children.length ||
      skin.geometry.getAttribute('position')?.count !== 130154 ||
      skin.geometry.index?.count !== 288306) return null
  const links = skin.skeleton.bones
  // Object3D.clone() leaves the skeleton pointing at the template's bones.
  if (!links[5] || actorClone.getObjectById(links[5].id) !== links[5]) return null
  let rigid = true
  let visibleMesh = false
  head.traverse(node => { if ((node as SkinnedMesh).isSkinnedMesh) rigid = false })
  head.traverseVisible(node => {
    const m = node as Mesh
    if (m.isMesh && (Array.isArray(m.material) ? m.material.some(t => t.visible) : m.material.visible))
      visibleMesh = true
  })
  if (!rigid || !visibleMesh) return null

  const group = head.clone(true)
  group.position.set(0, 0, 0)
  group.scale.setScalar(1)
  group.quaternion.identity()
  group.updateMatrix()
  const mount = headFit(skin, group)
  if (!mount) return null

  group.name = 'TonPlayGram personal head'
  const freeCollar = collarFor(group, mount.center, mount.scale)
  group.traverse(node => {
    if ((node as Mesh).isMesh) {
      node.castShadow = skin.castShadow
      node.receiveShadow = skin.receiveShadow
    }
  })
  group.applyMatrix4(mount.fit)
  mount.bone.add(group)
  skin.visible = false
  let attached = true
  return {
    group,
    setFirstPerson(hidden: boolean) { if (attached) group.visible = !hidden },
    detach() {
      if (!attached) return
      attached = false
      group.removeFromParent()
      freeCollar?.()
      skin.visible = true
    }
  }
}
