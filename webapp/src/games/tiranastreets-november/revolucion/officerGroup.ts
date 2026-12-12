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
  let line = assemblyZ;
  let pace = 0;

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
    const clash = march.clash;
    const stop = march.chapter.stops[march.index];
    // The same unit gives ground towards the next stop. Move continuously,
    // including when the player walks away and later rejoins the chant.
    const push = clash.active ? Math.sin(Math.PI * clash.counter / .58) : 0;
    const retreat = clash.active ? Math.sin(Math.PI * clash.call / .58) : 0;
    const gap = clash.active ? 4.1 + clash.ground * 3 + retreat - push * .85 : 6.4;
    const desired = preview ? assemblyZ : Math.max(assemblyZ,
      Math.min(stop.z - gap, march.player.z - 2.65) - (march.outcome === 'win' ? 4 : 0));
    if (reset) {
      line = desired;
      pace = 0;
    } else if (dt > 0) {
      const delta = THREE.MathUtils.clamp(desired - line, -dt * 5.3, dt * 3.5);
      line += delta;
      pace = THREE.MathUtils.damp(pace, Math.min(1, Math.abs(delta) / dt / 2.2), 12, dt);
    }
    const depth = march.player.z - line;
    far = !preview && !!map.image && depth > (far ? 33 : 37);
    distant.visible = far;
    distant.count = formation.members.length;
    for (let i = 0; i < officers.length; i++) {
      const { group, animate } = officers[i];
      const member = formation.members[i];
      const justShown = !group.visible || reset;
      group.visible = !far && !!member;
      if (!member) continue;
      // Keep the outer officers in the march lane as they pass the trucks.
      const flank = preview ? 0 : Math.max(0, Math.abs(member.x) - 5.35);
      const x = member.x - Math.sign(member.x) * flank * .73;
      const z = line + member.z - flank;
      if (far) {
        distant.setMatrixAt(i, matrix.makeTranslation(x, floor + .948, z));
        continue;
      }
      const pos = group.position.set(x, floor, z);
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
      const alert = preview ? 0 : Math.max(shieldReadiness(gap), clash.active ? .42 + .58 * push : 0);
      const glance = Math.atan2(nearest.x - pos.x, nearest.z - pos.z);
      const yaw = member.yaw + THREE.MathUtils.clamp(glance, -.46, .46) * alert;
      group.rotation.y = justShown ? yaw : THREE.MathUtils.damp(group.rotation.y, yaw, 9, dt);
      animate(dt, Math.max(pace, member.stride), alert);
    }
    if (far) distant.instanceMatrix.needsUpdate = true;
    return Math.abs(formation.members[0].x) + .52;
  }
  return { draw, officers };
}
