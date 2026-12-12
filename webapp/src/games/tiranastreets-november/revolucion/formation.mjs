// A single cast of animated extras. Their order stays fixed throughout the
// scene, so changing the number of rows never swaps two character models.
export const unitSizes = [15, 16, 17, 18, 20];
// One pair joins after each of the first two successful pushes. The
// simulation, cast and HUD share their order and identifiers.
export const supportUnits = /** @type {const} */ ([
  { unit: 'shqiponjat', name: 'Shqiponjat', offset: 4.2 },
  { unit: 'operacionalja', name: 'Operacionalja', offset: 1.65 }
]);
export const supportSlots = supportUnits.flatMap(team => [team, team]);
export const assemblyZ = -73.75;
export const vehicleZ = -81.5;

// Use completed story beats, so stepping in and out of a marker doesn't
// repeatedly reverse the animation. The last chant has its own closing shot.
export function chapterRows(march) {
  if (march.index === 0) return 1;
  if (march.index < march.chapter.stops.length - 1) return 2;
  // The result screen clears progress, but the closing pose should persist.
  if (march.chapter.stops[march.index].kind === 'chant' && (march.progress >= .5 || march.outcome === 'win')) return 1;
  return 3;
}

const pitch = [0, .9, .61, .48];
const rowDepth = 1.4;
const toward = (from, to, max) => from + Math.max(-max, Math.min(max, to - from));
const smooth = t => t * t * (3 - 2 * t);

export function startFormation(count) {
  const middle = (count - 1) / 2;
  const spacing = pitch[1];
  const members = Array.from({ length: count }, (_, i) => ({
    x: (i - middle) * spacing, z: 0, yaw: Math.PI, stride: 0, depth: 0
  }));

  return { spacing, members, middle };
}

// Both the live march and the independent briefing preview use this step.
// Keep the campaign state plain so snapshots and retries remain independent.
export function stepFormation(formation, rows, dt) {
  const { members, middle } = formation;
  let { spacing } = formation;
  if (!(dt > 0)) return;
  // Leave room between silhouettes while changing depth. Only narrow the
  // image once everyone has arrived. A reversal continues from the live pose.
  const changing = members.some((person, i) => person.depth !== i % rows);
  const wide = spacing === pitch[1];
  spacing = toward(spacing, changing ? pitch[1] : pitch[rows], .24 * dt);
  const t = (pitch[1] - spacing) / (pitch[1] - pitch[3]);
  const width = pitch[1] - (pitch[1] - pitch[3]) * smooth(t);
  const blend = 1 - Math.exp(-10 * dt);
  for (let i = 0; i < members.length; ++i) {
    const person = members[i];
    if (wide) person.depth = toward(person.depth, i % rows, dt * 1.08);
    const x = (i - middle) * width;
    const z = -rowDepth * (Math.floor(person.depth) + smooth(person.depth % 1));
    const dx = (x - person.x) / dt, dz = (z - person.z) / dt;
    const stride = Math.min(1, Math.hypot(dx, dz) / 2.1);
    person.stride += (stride - person.stride) * blend;
    if (person.stride < .001) person.stride = 0;
    // Slightly turn into the step, then ease back into the shared idle clip.
    const yaw = Math.PI + Math.atan(dx) * .73;
    person.yaw += (yaw - person.yaw) * blend;
    if (Math.abs(person.yaw - Math.PI) < .001) person.yaw = Math.PI;
    person.x = x;
    person.z = z;
  }
  formation.spacing = spacing;
}

export function createFormation(count) {
  const state = startFormation(count);
  return { members: state.members, update: (rows, dt) => stepFormation(state, rows, dt) };
}
