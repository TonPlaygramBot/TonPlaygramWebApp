import * as THREE from 'three';
import { assemblyZ, createFormation, supportSlots, unitSizes } from './formation.mjs';
import { distance, type begin } from './campaign.mjs';
import { shieldReadiness } from './streetLayout.mjs';
import type { loadPolice } from './police';

type March = ReturnType<typeof begin>;
type Actor = { group: THREE.Group };
const max = Math.max(...unitSizes);

// Keep the shoulders aligned with the active gesture even when the row
// is turning. An arrest attempt keeps its own target while it has priority.
function turn(group: THREE.Group, fallback: number, duel: March['contact']['officers'][number]['duel'],
  attending: boolean, reset: boolean, dt: number) {
  const yaw = duel?.action ? -duel.facing : !attending && duel?.brain?.looking ? -duel.brain.heading : fallback;
  const delta = yaw - group.rotation.y;
  const locked = duel?.action ? THREE.MathUtils.smoothstep(duel.action.age,0,duel.action.wind) : 0;
  group.rotation.y = reset ? yaw : group.rotation.y +
    Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-(9+locked*48) * dt));
}

// The very same actors are used for the chapter preview and the march.
// Only the pose controller is reset when a chapter or attempt changes.
export function createOfficerGroup(scene: THREE.Group, police: Awaited<ReturnType<typeof loadPolice>>) {
  const row = Array.from({length: max}, (_, i) => police.officer(i));
  const support = supportSlots.map(({ unit }, i) => police.officer(max + i, unit));
  const officers = [...row, ...support];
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

  function draw(march: March, dt: number, previewRows: number, people: Actor[], floor: number, calm = false) {
    if ((march.civic || march.session) && !previewRows) {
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
    const { contact, clash } = march;
    if (preview) formation.update(previewRows, dt);
    const members = preview ? formation.members : contact.formation.members;
    const line = preview ? assemblyZ : contact.line;
    const pace = preview ? 0 : contact.pace;
    const push = clash.active ? Math.sin(Math.PI * clash.counter / .58) : 0;
    const depth = march.player.z - line;
    const surrender = preview ? 0 : contact.surrender;
    far = !preview && !surrender && !!map.image && depth > (far ? 33 : 37);
    distant.visible = far;
    distant.count = members.length;
    for (let i = 0; i < row.length; i++) {
      const { group, animate } = row[i];
      const member = members[i];
      const justShown = !group.visible || reset;
      group.visible = !far && !!member;
      if (!member) continue;
      const x = preview ? member.x : contact.officers[i].x;
      const z = preview ? line + member.z : contact.officers[i].z;
      if (far) {
        distant.setMatrixAt(i, matrix.makeTranslation(x, floor + .948, z));
        continue;
      }
      const pos = group.position.set(x, floor, z);
      group.rotation.x = preview || calm ? 0 : -contact.officers[i].lean;
      group.rotation.z = preview || calm ? 0 : contact.officers[i].tilt;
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
      const reacting = i === contact.officer || i === contact.attending;
      const alert = preview ? 0 : reacting ? 1 : Math.max(shieldReadiness(gap), clash.active ? .42 + .58 * push : 0);
      if (i === contact.officer) nearest = march.player;
      else if (i === contact.attending) nearest = contact.followers[contact.marcherIndex];
      const glance = Math.atan2(nearest.x - pos.x, nearest.z - pos.z);
      const yaw = member.yaw + THREE.MathUtils.clamp(glance, -.46, .46) * alert * (1 - surrender);
      turn(group, yaw, preview ? undefined : contact.officers[i].duel, reacting, justShown, dt);
      animate(dt, Math.max(pace, member.stride, preview ? 0 : contact.officers[i].stride), alert, surrender);
      if (!preview) row[i].arcade(contact.officers[i].duel, calm, contact, contact.officers[i].id);
    }
    for (let i = 0; i < support.length; i++) {
      const { group, animate } = support[i];
      const member = contact.support[i];
      const justShown = !group.visible || reset;
      group.visible = !preview && !march.civic && member.visible;
      if (!group.visible) continue;
      group.position.set(member.x, floor, member.z);
      group.rotation.x = calm ? 0 : -member.lean;
      group.rotation.z = calm ? 0 : member.tilt;
      const index = members.length + i;
      const attending = index === contact.attending;
      const target = attending ? contact.followers[contact.marcherIndex] : march.player;
      const yaw = Math.PI + Math.atan2(target.x - member.x, target.z - member.z) * (1 - surrender);
      turn(group, yaw, member.duel, attending || index === contact.officer, justShown, dt);
      const alert = attending || index === contact.officer ? 1 : member.advance;
      animate(dt, Math.max(pace, member.stride), alert, surrender);
      support[i].arcade(member.duel, calm, contact, member.id);
    }
    if (far) distant.instanceMatrix.needsUpdate = true;
    return Math.abs(members[0].x) + .52;
  }
  return { draw, officers };
}
