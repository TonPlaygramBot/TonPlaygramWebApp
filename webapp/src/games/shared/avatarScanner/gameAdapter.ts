import {
  Box3, BufferGeometry, Color, DataTexture, Float32BufferAttribute, Group, LinearFilter,
  LinearMipmapLinearFilter, MathUtils, Matrix4, Mesh, MeshStandardMaterial, RepeatWrapping,
  SkinnedMesh, SRGBColorSpace, Uint16BufferAttribute, Vector3
} from 'three'
import { decodeNeckAtlas, neckDepthAt, neckPoint, neckWidthAt } from './neckWrap'
import { openNeckSocket, weldNeckNormals } from './neckSocket'
import { matchNeckTint } from './neckSeamColor'
import type { NeckFit } from './outline'
import type { Object3D } from 'three'
import {createFacialRig} from '../characterFace/facialRig'
import {careerTorsoReference} from './torsoFitProfile'
import {fitOwnedAvatarTorso} from './ownedTorsoFit'

export interface AvatarMount {
  readonly group: Group
  /** Actor-local named facial targets; host speech must opt in and update from its audio clock. */
  readonly facial?: ReturnType<typeof createFacialRig>
  /** Call from each game's local camera transition, including cockpit views. */
  setFirstPerson(hidden: boolean): void
  /** Call before host teardown. Geometry and textures remain owned by the caller. */
  detach(): void
}

type CollarRing = [y:number, z:number, rx:number, rz:number, frontDrop:number]
type BodyRing = [...CollarRing, neckWeight:number, headWeight:number]
type CollarBinding = { skin: SkinnedMesh; joint: number; bind: Matrix4 }

type HeadProfile = {
  bones: number
  joint: number
  pivot: [number, number, number]
  eyeHeight: number
  // Material, vertex count and index count for every part replaced together.
  parts: readonly [string, number, number][]
  collar: readonly BodyRing[]
}

// Measured in each authored bind pose. Collar rows in millimetres give height,
// centre depth, two radii and front drop. The last two values blend the
// neck and head joints, leaving the remainder on the upper chest. Turi’s
// high collar follows the head earlier than the two lower shirt openings.
// The second ring spreads the idle head turn across both adjacent strips.
// The next strip is only 9 mm high on Turi, versus 25 mm on Classic.
const profiles: Record<string, HeadProfile> = {
  turi: {
    bones: 66, joint: 5, pivot: [.00342, 1.48885, -.03815], eyeHeight: 1.59785,
    parts: [['Turi multi-view head', 130154, 288306]],
    collar: [
      [1450, -40, 66, 64, 11, 0, 0], [1474, -38, 81, 77, 14, .38, .58],
      [1483, -37, 75, 71, 13, .16, .82], [1505, -34, 61, 62, 9, .06, .94],
      [1534, -30, 55, 57, 5, 0, 1], [1560, -25, 45, 49, 0, 0, 1]
    ]
  },
  'rpm-current': {
    bones: 67, joint: 5, pivot: [0, 1.63845, .00757], eyeHeight: 1.72567,
    parts: [
      ['Wolf3D_Skin', 2162, 12282], ['Wolf3D_Eye', 120, 618], ['Wolf3D_Eye', 120, 618],
      ['Wolf3D_Teeth', 84, 300], ['Wolf3D_Beard', 143, 708], ['Wolf3D_Headwear', 1486, 7494]
    ],
    collar: [
      [1504, -31, 64, 65, 10, 0, 0], [1540, -25, 63, 64, 8, .6, 0],
      [1584, -9, 53, 57, 4, .8, .1], [1635, 6, 51, 55, 0, .1, .9], [1684, 15, 44, 51, 0, 0, 1]
    ]
  },
  classic: {
    bones: 66, joint: 5, pivot: [.00342, 1.48885, -.03815], eyeHeight: 1.59785,
    parts: [['Turi multi-view head', 45062, 211146], ['Turi fine beard strands', 12588, 25176]],
    // The broad jacket meets the neck on a diagonal, higher at the nape.
    collar: [
      [1450, -35, 62, 56, 20, 0, 0], [1472, -35, 64, 55, 23, .25, .35],
      [1497, -35, 80, 68, 34, .04, .79], [1512, -33, 68, 63, 23, .03, .94],
      [1530, -30, 55, 56, 9, 0, 1], [1560, -25, 45, 49, 0, 0, 1]
    ]
  }
}
const jointName = (node?: Object3D | null) =>
  node?.name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^mixamorig/, '')

// Read bind-space positions directly, never computing a bounding box on shared buffers.
function headFit(skin: SkinnedMesh, avatar: Group, profile: HeadProfile) {
  const { bones, boneInverses } = skin.skeleton
  const bone = bones[profile.joint]
  const inv = boneInverses[profile.joint]
  if (bones.length !== profile.bones || boneInverses.length !== profile.bones || !bone?.isBone ||
      !inv || jointName(bone) !== 'head' || jointName(bone.parent) !== 'neck' ||
      bone.parent !== bones[profile.joint - 1]) return null
  const chest = bones[profile.joint - 2]
  if (!chest?.isBone || bone.parent?.parent !== chest ||
      jointName(chest) !== 'spine2') return null
  for (const i of [profile.joint - 2, profile.joint - 1]) {
    const inverse = boneInverses[i]
    if (!inverse || !inverse.elements.every(Number.isFinite) || !inverse.determinant()) return null
  }
  if (profile.bones === 66 && !bone.children.some(c => jointName(c) === 'headfront')) return null

  // The original head is authored in metres, facing forward. Convert into joint
  // coordinates through the bind matrices, never through the current animation.
  const toJoint = new Matrix4().multiplyMatrices(inv, skin.bindMatrix)
  if (Math.abs(toJoint.determinant() - 1) > .005 || !toJoint.elements.every(Number.isFinite)) return null
  const pivot = new Vector3().setFromMatrixPosition(toJoint.clone().invert())
  if (pivot.distanceTo(new Vector3(...profile.pivot)) > .002) return null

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
  center.y = profile.eyeHeight
  const inBody = new Matrix4().makeTranslation(center.x, center.y, center.z).scale(new Vector3(scale, scale, scale))
  const fit = toJoint.multiply(inBody)
  // The neck vertices use the same eye-relative coordinates as the rigid head.
  // Bind through the authored mesh, also when mounting mid-animation.
  const binding = { skin, joint: profile.joint, bind: skin.bindMatrix.clone().multiply(inBody) }
  return { bone, fit, center, scale, binding }
}

function collarFor(avatar: Group, center: Vector3, scale: number,
  rows: readonly (CollarRing | BodyRing)[], binding?: CollarBinding) {
  const ear = avatar.getObjectByName('Ear_L') as Mesh | undefined
  const tint = ear?.geometry?.getAttribute('color')
  if (!tint?.count || !avatar.getObjectByName('HeadGeometry') || avatar.getObjectByName('NeckJoin')) return
  // The ear's inner rim is already in linear space and shaded to 62%.
  const skin = new Color(tint.getX(0), tint.getY(0) / .91, tint.getZ(0) / .91).multiplyScalar(.78 / .62)
  // Old and malformed saved heads keep the original body-specific collar.
  const fit = avatar.getObjectByName('HeadGeometry')?.userData.neckFit as NeckFit | undefined
  const observed = fit && Number.isFinite(fit.width) && fit.width >= .84 && fit.width <= 1.16 &&
    Array.isArray(fit.rgb) && fit.rgb.length === 3 && fit.rgb.every(c =>
      Array.isArray(c) && c.length === 3 && c.every(v => Number.isFinite(v) && v >= 0 && v <= 255))
  const bands = observed ? fit.rgb.map(c => new Color(c[0]/255,c[1]/255,c[2]/255).convertSRGBToLinear()) : null
  const widths = observed && Array.isArray(fit.contour) && fit.contour.length === 3 &&
    fit.contour.every(v => Number.isFinite(v) && v >= .84 && v <= 1.16) ? fit.contour : null
  const pos: number[] = [], indices: number[] = [], colors: number[] = [], sides = 48
  // A scan has one sample per side, clockwise from +Z towards +X. Let
  // the indexed seam interpolate the last sector back to the first.
  const wrap = observed && Array.isArray(fit.wrap) && fit.wrap.length === 12*sides*3 &&
    fit.wrap.findIndex(v => !Number.isFinite(v) || v < 0 || v > 255) === -1 ? fit.wrap : null
  const atlas = wrap && decodeNeckAtlas(fit?.atlas)
  // Duplicate only the UV seam. The two vertices have the same position,
  // normal and joint weights but interpolate within their own sector.
  const stride = atlas ? sides + 1 : sides
  const uv: number[] = []
  const depth = wrap && typeof fit?.depth === 'number' && fit.depth >= .84 && fit.depth <= 1.16
    ? fit.depth : null
  const setback = depth && typeof fit?.setback === 'number' && fit.setback >= 0 && fit.setback <= 8
    ? fit.setback : 0
  // Keep every authored ring, especially the narrow shoulder overlap on Turi.
  // Even a crop that ends at the chin can use a continuous, estimated
  // neck. A measured wrap is only required for the photographic texture.
  const socket = openNeckSocket(avatar)
  const rings = wrap || socket ? rows.flatMap((row,j) => j === rows.length-1 ? [row] : [row,
    ...[1/3,2/3].map(t => row.map((v,k) => MathUtils.lerp(v, rows[j+1][k], t)))
  ]) : rows
  // Preserve the shoulder socket and the rims of the shirts. Turi’s
  // high collar has an extra rim. The exposed neck is in scan space.
  const low = rows[rows === profiles.turi.collar || rows === profiles.classic.collar ? 2 : 1]
  const high = rows[rows.length-1]
  // Portrait retains landmark indices through subdivision. Place the
  // contact shadow below the photographed chin and each mandibular angle.
  const face = (avatar.getObjectByName('Portrait') as Mesh | undefined)?.geometry?.getAttribute('position')
  const down = (id:number, fallback:number) => {
    const value = face && id < face.count ? -face.getY(id) : NaN
    return Number.isFinite(value) && Math.abs(value-fallback) < 24 ? value : fallback
  }
  const chin = down(152,112) - 7, leftJaw = down(172,82), rightJaw = down(397,82)
  const point = new Vector3()
  const joints: number[] = [], weights: number[] = []
  const col = new Color(), below = new Color()
  for (const [j, [y, z, rx, rz, slope, neck, head]] of rings.entries()) {
    const f = j / (rings.length-1)
    // Fix both ends inside the authored shoulder and jaw sockets.
    const lower = f < .5 ? 2 : 1
    const fraction = f < .5 ? f*2 : f*2-1
    const width = widths ? MathUtils.lerp(widths[lower],widths[lower-1],fraction) : observed ? fit.width : 1
    const taper = Math.sin(Math.PI*f)
    const radius = 1 + (width-1)*taper
    const tone = bands && bands[lower].clone().lerp(bands[lower-1],fraction)
    for (let i = 0; i < stride; i++) {
      const t = (i % sides) * Math.PI * 2 / sides
      const c = Math.cos(t)
      let localHeight = (y - slope*c - center.y*1000)/scale
      const rim = socket?.ring[i % sides]
      let progress = f
      if (rim) {
        const first = rows[0]
        const bottom = (first[0]-first[4]*c-center.y*1000)/scale
        const end = (high[0]-high[4]*c-center.y*1000)/scale
        progress = (localHeight-bottom)/(end-bottom)
        localHeight = MathUtils.lerp(bottom,rim.y,progress)
      }
      const s = Math.sin(t)
      let x = (rx * (wrap ? 1 : radius) * .001 * s - center.x) / scale
      let localZ = ((z + rz * (wrap ? 1 : Math.sqrt(radius)) * c) * .001 - center.z) / scale
      if (wrap || rim) {
        // Measure each vertex at its own height. The front and rear of
        // a sloping ring need not sample the same photographed section.
        const w = widths ? neckWidthAt(widths,localHeight) : width
        const d = depth === null ? Math.sqrt(w) : neckDepthAt(fit?.depthContour, depth, localHeight)
        neckPoint(point,s,c,localHeight,w,d,setback)
        const start = (low[0]-low[4]*c-center.y*1000)/scale
        const end = (high[0]-high[4]*c-center.y*1000)/scale
        // A raised jacket can end above -74 mm at the nape. Keep the
        // blend ordered even at the largest permitted scan scale.
        const rise = MathUtils.clamp(-74-start, 14, 48)
        const mix = !binding ? 1 : rim ? MathUtils.smoothstep(f,0,.52) :
          MathUtils.smoothstep(localHeight,start,start+rise)*MathUtils.smoothstep(end-localHeight,0,end+70)
        x = MathUtils.lerp(x,point.x*.001,mix)
        localZ = MathUtils.lerp(localZ,point.z*.001,mix)
        if (rim) {
          const weld = MathUtils.smoothstep(f,.56,1)
          x = MathUtils.lerp(x,rim.x*.001,weld)
          localZ = MathUtils.lerp(localZ,rim.z*.001,weld)
        }
      }
      if (tone) {
        let shade = .85
        if (wrap) {
          // Sample in head space, 46–153 mm below the eye line, so scan
          // landmarks stay at the same height on different rigs.
          const v = MathUtils.clamp((-46-localHeight)/107, 0, 1)
          if (atlas) {
            uv.push(i/sides + .5/atlas.width, (.5 + v*(atlas.height-1))/atlas.height)
            col.setRGB(1,1,1)
          } else {
            const row = Math.min(10, Math.floor(v*11))
            const offset = (row*sides+i)*3
            col.fromArray(wrap,offset).multiplyScalar(1/255).convertSRGBToLinear()
            below.fromArray(wrap,offset+sides*3).multiplyScalar(1/255).convertSRGBToLinear()
            col.lerp(below,v*11-row)
          }
          shade = .05 + .32*MathUtils.smoothstep(c,-.2,.86)
          // Extend the under-jaw shadow over the exposed flanks. Fade at
          // the front and nape, where the original colour bands are locked.
          if (setback) shade += .18*(1-MathUtils.smoothstep(Math.abs(c),.16,.92))
        } else {
          const visible = .5 + .5*c*(fit?.rear ? -1 : 1)
          col.copy(skin).lerp(tone,.36+.52*visible)
        }
        col.multiplyScalar((1 - shade*MathUtils.smoothstep(localHeight,-142,-79)) * (1 - .13*(1-f)**4))
        if (wrap) {
          const jaw = MathUtils.lerp(s < 0 ? leftJaw : rightJaw,chin,MathUtils.smoothstep(c,0,.85))
          const gap = -localHeight - jaw
          const shade = MathUtils.smoothstep(c,-.45,.34) * MathUtils.smoothstep(gap,-25,0)
          col.multiplyScalar(1 - .39 * shade * (1-MathUtils.smoothstep(gap,0,35)))
        }
        colors.push(col.r,col.g,col.b)
      } else if (socket) colors.push(skin.r,skin.g,skin.b)
      pos.push(x,localHeight*.001,localZ)
      if (binding) {
        const h = binding.joint
        joints.push(h - 2, h - 1, h, 0)
        if (rim && rows !== profiles['rpm-current'].collar) {
          // The high jacket leaves much less neck below the chin than
          // below the ears. Ease the turn over the height of each column
          // so an idle head turn cannot pinch the bottom strips flat.
          const u = progress + .5*progress*(1-progress)
          const across = u*(1-u)
          weights.push(1-u-.5*across, across, u-.5*across, 0)
        } else weights.push(Math.max(0, 1 - neck - head), neck, head, 0)
      }
      const a = j * stride + i, b = j * stride + (i + 1) % stride
      if (j && i < sides) indices.push(a - stride, b - stride, a, b - stride, b, a)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  if (colors.length) g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  let map: DataTexture | null = null
  if (atlas) {
    const normals = g.getAttribute('normal'), sum = new Vector3(), other = new Vector3()
    for (let a = 0; a < normals.count; a += stride) {
      sum.fromBufferAttribute(normals, a).add(other.fromBufferAttribute(normals, a+sides)).normalize()
      normals.setXYZ(a, sum.x, sum.y, sum.z)
      normals.setXYZ(a+sides, sum.x, sum.y, sum.z)
    }
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    map = new DataTexture(atlas.data, atlas.width, atlas.height)
    map.colorSpace = SRGBColorSpace
    map.wrapS = RepeatWrapping
    map.generateMipmaps = true
    map.minFilter = LinearMipmapLinearFilter
    map.magFilter = LinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
  }
  if (socket) {
    // The top collar ring follows the exact remeshed scalp jaw delta,
    // in scanner metres. Fade toward the fixed shirt/shoulder rows.
    const scalpTargets=socket.scalp.geometry.morphAttributes.position??[]
    if(scalpTargets.length){
      g.morphTargetsRelative=true
      g.morphAttributes.position=scalpTargets.map(target=>{
        const deltas=new Float32Array(pos.length)
        for(let j=0;j<rings.length;j++){
          for(let i=0;i<stride;i++){
            const source=socket.start+i%sides,d=3*(j*stride+i)
            // Ring spacing is not uniform, particularly under the chin.
            // A linear physical-height blend avoids a concentrated pinch
            // in the closely spaced shirt and jaw rows.
            const bottom=pos[3*i+1],top=pos[3*((rings.length-1)*stride+i)+1]
            const weight=top-bottom>1e-5?MathUtils.clamp((pos[d+1]-bottom)/(top-bottom),0,1):j/(rings.length-1)
            deltas[d]=target.getX(source)*.001*weight
            deltas[d+1]=target.getY(source)*.001*weight
            deltas[d+2]=target.getZ(source)*.001*weight
          }
        }
        const attribute=new Float32BufferAttribute(deltas,3);attribute.name=target.name;return attribute
      })
    }
    weldNeckNormals(socket, g, stride)
    matchNeckTint(socket.scalp, socket.start, g, map, stride, fit?.estimatedWidth&&atlas ? .030 : .016)
  }
  const material = new MeshStandardMaterial({ map, color: colors.length ? 0xffffff : skin, vertexColors: !!colors.length, roughness: .91 })
  const join = binding ? new SkinnedMesh(g, material) : new Mesh(g, material)
  if (binding && join instanceof SkinnedMesh) {
    g.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
    g.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    // Reuse only the actor's own skeleton. Never recalculate its inverses.
    join.bind(binding.skin.skeleton, binding.bind)
  }
  join.name = 'NeckJoin'
  // An unattached preview can be viewed from below. Close the cut at the
  // actual first row so the jaw view cannot see inside the hollow collar.
  // The wearable collar must remain open where it meets the body.
  const base = binding ? null : previewBase(pos, sides, skin)
  if (base) join.add(base)
  avatar.add(join)
  return () => {
    join.removeFromParent()
    socket?.dispose()
    base?.geometry.dispose()
    base?.material.dispose()
    g.dispose()
    map?.dispose()
    join.material.dispose()
  }
}

function previewBase(pos: number[], sides: number, skin: Color) {
  const rim = pos.slice(0, 3*sides)
  const center = new Vector3(), point = new Vector3()
  const triangles: number[] = []
  for (let i = 0; i < sides; i++) {
    center.add(point.fromArray(rim, 3*i))
    triangles.push(sides, (i+1)%sides, i)
  }
  center.divideScalar(sides).toArray(rim, 3*sides)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(rim, 3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const base = new Mesh(geometry, new MeshStandardMaterial({ color: skin, roughness: 1 }))
  base.name = 'InspectionBase'
  return base
}

// Show the scanned neck during inspection without baking a second neck
// into the head GLB. Each rig builds its own joint when worn.
export function previewNeck(model: Group) {
  return collarFor(model,new Vector3(),1,[
    [-153,-19,63,58,2],[-133,-18,56,54,2],[-110,-17,52,53,2],
    [-88,-16,50,53,1],[-46,-14,45,49,0]
  ])
}

/**
 * For an actor-private SkeletonUtils.clone of a supported body.
 * The head must be a rigid, head-only Group in metres (+Y up, +Z forward).
 * Its root preview transform is ignored. Fail closed and leave the actor intact
 * for unsupported assets, regular Object3D clones or ambiguous scenes.
 */
export function attachAvatarHead(
  actorClone: Object3D,
  head: Group,
  options: { replaceTuriHead?: boolean; body?: string } = {}
): AvatarMount | null {
  if (options.replaceTuriHead !== true || !head?.isGroup || !head.visible) return null
  const id = options.body ?? 'turi'
  if (!Object.prototype.hasOwnProperty.call(profiles, id)) return null
  const profile = profiles[id]
  const parts: SkinnedMesh[] = []
  actorClone.traverse(node => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material)) return
    const material = mesh.material?.name
    if (profile.parts.some(([name, vertices, indices]) =>
      material === name && mesh.geometry.getAttribute('position')?.count === vertices &&
      mesh.geometry.index?.count === indices)) parts.push(mesh)
  })
  const skin = parts.find(part => !Array.isArray(part.material) && part.material.name === profile.parts[0][0])
  if (!skin?.skeleton || parts.length !== profile.parts.length ||
      parts.some(part => !part.visible || part.children.length ||
        part.skeleton?.bones[profile.joint] !== skin.skeleton.bones[profile.joint])) return null
  // Two eyes legitimately share a material. Reject duplicated or missing parts.
  for (const [name] of profile.parts) {
    if (parts.filter(p => !Array.isArray(p.material) && p.material.name === name).length !==
        profile.parts.filter(([key]) => key === name).length) return null
  }
  // Object3D.clone() leaves the skeleton pointing at the template's bones.
  const joint = skin.skeleton.bones[profile.joint]
  if (!joint || actorClone.getObjectById(joint.id) !== joint) return null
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
  const mount = headFit(skin, group, profile)
  if (!mount) return null

  group.name = 'TonPlayGram personal head'
  const freeCollar = collarFor(group, mount.center, mount.scale, profile.collar, mount.binding)
  group.traverse(node => {
    if ((node as Mesh).isMesh) {
      node.castShadow = skin.castShadow
      node.receiveShadow = skin.receiveShadow
    }
  })
  group.applyMatrix4(mount.fit)
  mount.bone.add(group)
  for (const part of parts) part.visible = false
  // Only beginCareerAvatar can associate a private saved fit with this head.
  // Studio previews apply their own fit; unrelated games/actors have no entry.
  const bodyFit=fitOwnedAvatarTorso(actorClone,careerTorsoReference(head,id))
  let attached = true
  const rig=createFacialRig(group)
  const facial=rig.capabilities.morphs.length?rig:undefined
  return {
    group,facial,
    setFirstPerson(hidden: boolean) { if (attached) {group.visible = !hidden;if(hidden)facial?.update(0,0,false)} },
    detach() {
      if (!attached) return
      attached = false
      bodyFit.release()
      rig.dispose()
      group.removeFromParent()
      freeCollar?.()
      for (const part of parts) part.visible = true
    }
  }
}
