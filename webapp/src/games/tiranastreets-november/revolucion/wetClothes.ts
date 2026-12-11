import * as THREE from 'three';
import { humanoidBones } from '../street-career/humanoidRig.mjs';

// Each seam gets a narrow sheen and an intermittent bead of water. The
// fallback heights let a character without a complete rig use the same pass.
const seams = [
  ['leftarm', .20, 1.45, .098], ['rightarm', -.20, 1.45, .098],
  ['leftforearm', .27, 1.17, .073], ['rightforearm', -.27, 1.17, .073],
  ['lefthand', .29, .92, .052], ['righthand', -.29, .92, .052],
  ['spine1', 0, 1.29, .169], ['hips', 0, .96, .148]
] as const;

export function createWetClothes() {
  const group = new THREE.Group();
  group.name = 'Rain • jacket seams and cuffs';
  group.visible = false;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const capacity = 18 * seams.length;
  // Two consecutive instances read the same joint and phase.
  const anchor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4, false, 2);
  anchor.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('anchor', anchor);
  const detail = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2 * 3), 3);
  for (let i = 0; i < capacity; i++) {
    const k = i % seams.length;
    const depth = seams[k][3];
    const tilt = k < 2 ? .32 : k < 6 ? 1.25 : -.94;
    detail.setXYZ(2 * i, depth, k % 2 ? tilt : -tilt, 0);
    detail.setXYZ(2 * i + 1, depth, k % 2 ? -1 : 1, 1);
  }
  geometry.setAttribute('detail', detail);

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { clock: { value: 0 }, still: { value: false } },
    vertexShader: `
      uniform float clock;
      uniform bool still;
      attribute vec4 anchor;
      attribute vec3 detail;
      varying vec2 uvDrop;
      varying vec2 style;
      void main() {
        float seed = anchor.w;
        float depth = detail.x;
        float phase = fract(clock * (.66 + .31 * seed) + seed);
        vec4 center = modelViewMatrix * vec4(anchor.xyz, 1.);
        // Put the bead on the visible side of the fabric, not inside the rig.
        center.z += depth;
        float opacity;
        vec2 size;
        vec2 axis;
        if (detail.z > .5) {
          float t = phase * 1.32;
          float fall = .035 + t * (.12 + 4.9 * t);
          if (still || fall > anchor.y || t > .53) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          center += modelViewMatrix * vec4(detail.y * t * .11, -fall, 0., 0.);
          axis = vec2(1., 0.);
          size = vec2(.009 + .004 * seed, .016 + t * .118);
          opacity = smoothstep(0., .06, t) * (1. - smoothstep(.36, .53, t))
                  * smoothstep(0., .1, anchor.y - fall);
        } else {
          float pulse = still ? .43 : pow(.5 + .5 * cos(phase * 6.283185), 3.);
          axis = vec2(cos(detail.y), sin(detail.y));
          center.xy += axis * (.017 * sin(phase * 6.283185));
          size = vec2(.026 + .16 * depth + .022 * pulse, .013 + .009 * pulse);
          opacity = .29 + .61 * pulse;
        }
        center.xy += axis * position.x * size.x + vec2(-axis.y, axis.x) * position.y * size.y;
        uvDrop = position.xy;
        style = vec2(opacity, detail.z);
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: `
      varying vec2 uvDrop;
      varying vec2 style;
      void main() {
        vec2 p = uvDrop;
        p.x *= 1. + style.y * .56 * p.y;
        float edge = max(0., 1. - dot(p, p));
        float glint = exp(-22. * (p.y + .14) * (p.y + .14));
        if (style.y > .5) glint = smoothstep(.1, .7, -p.y) + .33 * edge;
        vec3 tint = mix(vec3(.26, .61, .81), vec3(1.), min(1., glint));
        gl_FragColor = vec4(tint, style.x * edge * (.52 + .48 * glint));
        #include <colorspace_fragment>
      }
    `
  });
  const beads = new THREE.Mesh(geometry, material);
  beads.frustumCulled = false;
  group.add(beads);

  const rigs = new WeakMap<THREE.Group, { joints: (THREE.Bone | undefined)[], phase: number }>();
  const local = new THREE.Matrix4(), point = new THREE.Vector3();
  let serial = 0;
  function update(time: number, reduced: boolean, people: THREE.Group[]) {
    if (people.length) {
      group.updateWorldMatrix(true, false);
      local.copy(group.matrixWorld).invert();
    }
    let count = 0;
    for (const person of people) {
      if (!person.visible) continue;
      if (count === capacity) break;
      let rig = rigs.get(person);
      if (!rig) {
        const bones = humanoidBones(person);
        rig = { joints: seams.map(([name]) => bones.get(name)), phase: ++serial * .618034 };
        rigs.set(person, rig);
      }
      for (let i = 0; i < seams.length; i++) {
        const joint = rig.joints[i];
        if (joint) joint.getWorldPosition(point);
        else person.localToWorld(point.set(seams[i][1], seams[i][2], 0));
        point.applyMatrix4(local);
        anchor.setXYZW(count++, point.x, point.y, point.z, (rig.phase + i * .414214) % 1);
      }
    }
    geometry.instanceCount = 2 * count;
    group.visible = count > 0;
    if (count) anchor.needsUpdate = true;
    material.uniforms.clock.value = reduced ? 0 : time;
    material.uniforms.still.value = reduced;
  }
  return { group, update };
}
