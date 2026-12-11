import * as THREE from 'three';
import { assemblyZ, chapterRows, createFormation, unitSizes } from './formation.mjs';
import { distance, type begin } from './campaign.mjs';
import { shieldReadiness } from './streetLayout.mjs';
import type { loadPolice } from './police';

type March = ReturnType<typeof begin>;
type Actor = { group: THREE.Group };
const max = Math.max(...unitSizes);

// The very same actors are used for the chapter preview and the march.
// Only the pose controller is reset when a chapter or attempt changes.
export function createOfficerGroup(scene: THREE.Group, police: Awaited<ReturnType<typeof loadPolice>>) {
  const officers = Array.from({length: max}, (_, i) => police.officer(i));
  for (const officer of officers) scene.add(officer.group);

  // A single draw of the original model's portrait replaces the rigged actors
  // at a distance. Fall back to the rigs while the optional texture loads.
  const map = new THREE.TextureLoader().load('/assets/tirana-streets/revolucion/fnsh-far.png');
  map.colorSpace = THREE.SRGBColorSpace;
  const distant = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(.97, 1.94),
    new THREE.MeshBasicMaterial({ map, alphaTest: .34, toneMapped: false }), max);
  distant.frustumCulled = false;
  scene.add(distant);
  const matrix = new THREE.Matrix4();
  let formation = createFormation(unitSizes[0]);
  let last: March | undefined;
  let preview = false;
  let far = false;

  function draw(march: March, dt: number, previewRows: number, people: Actor[], floor: number) {
    if (march.civic && !previewRows) {
      distant.visible = false;
      for (const officer of officers) officer.group.visible = false;
      return 0;
    }
    const reset = last !== march || !!previewRows !== preview;
    if (reset) {
      formation = createFormation(unitSizes[march.stage]);
      preview = !!previewRows;
      last = march;
    }
    formation.update(previewRows || chapterRows(march), dt);
    const depth = march.player.z - assemblyZ;
    far = !preview && !!map.image && depth > (far ? 33 : 37);
    distant.visible = far;
    distant.count = formation.members.length;
    for (let i = 0; i < officers.length; i++) {
      const { group, animate } = officers[i];
      const member = formation.members[i];
      const justShown = !group.visible || reset;
      group.visible = !far && !!member;
      if (!member) continue;
      const z = assemblyZ + member.z;
      if (far) {
        distant.setMatrixAt(i, matrix.makeTranslation(member.x, floor + .948, z));
        continue;
      }
      const pos = group.position.set(member.x, floor, z);
      let nearest: { x: number; z: number } = march.player;
      let gap = distance(pos, nearest);
      if (!preview) {
        for (const person of people) {
          if (!person.group.visible) continue;
          const d = distance(pos, person.group.position);
          if (d < gap) {
            nearest = person.group.position;
            gap = d;
          }
        }
      }
      const alert = preview ? 0 : shieldReadiness(gap);
      const glance = Math.atan2(nearest.x - pos.x, nearest.z - pos.z);
      const yaw = member.yaw + THREE.MathUtils.clamp(glance, -.46, .46) * alert;
      group.rotation.y = justShown ? yaw : THREE.MathUtils.damp(group.rotation.y, yaw, 9, dt);
      animate(dt, member.stride, alert);
    }
    if (far) distant.instanceMatrix.needsUpdate = true;
    return Math.abs(formation.members[0].x) + .52;
  }
  return { draw, officers };
}
