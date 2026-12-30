// A street run shares Turi's bag and the session clock. Marks live in the
// current district frame. They never become encounter hits or spend stock.
/** @typedef {Exclude<import('./arcade.mjs').Kit,'staff'|'bat'> | 'laser' | 'cheer'} Motif */
/** @typedef {{x:number,y:number,z:number,kind:Motif,time:number,yaw:number}} Mark */
export const motifs = /** @type {const} */ ({
  pad:   {colour:'#72edc4', sides: 5},
  chalk: {colour:'#ffe497', sides: 8},
  ink:   {colour:'#90bcff', sides: 3},
  nova:  {colour:'#ff90c2', sides:12},
  flare: {colour:'#ff985e', sides: 6},
  bloom: {colour:'#c3a0ff', sides: 4},
  laser: {colour:'#7ff5fd', sides: 7},
  cheer: {colour:'#ff7581', sides:10}
});
export const markLifetime = 18, markInterval = 1.5;
export function startStreetKit() {
  return {
    current: /** @type {Motif} */ ('chalk'),
    marks: /** @type {Mark[]} */ ([]),
    sequence: /** @type {Motif[]} */ ([]),
    lastAt: -Infinity, rewardedAt: -Infinity
  };
}

function available(s) {
  return s.tour?.walking && s.tour.streetKit && s.tour.ride?.active < 0 &&
    !s.outcome && !s.contact.risk && s.session.camera.kind !== 'spectator';
}

function distanceLeft(s, bag) {
  // Distinct locations, even if the player doubles back along a street.
  let nearest = Infinity;
  for (const mark of bag.marks) {
    if (s.elapsed - mark.time < markLifetime)
      nearest = Math.min(nearest, Math.hypot(mark.x-s.player.x, mark.z-s.player.z));
  }
  return Math.max(0, Math.ceil(6 - nearest));
}

/** @param {ReturnType<typeof import('./campaign.mjs').begin>} s */
export function streetBag(s) {
  const bag = s.tour?.streetKit;
  if (!bag || !available(s)) return null;
  return {
    current:bag.current, ammo:{...s.duel.player.ammo}, cheer:s.cheer.taken,
    sequence:[...bag.sequence], remaining:distanceLeft(s,bag),
    delay:Math.max(0,Math.ceil(markInterval-(s.elapsed-bag.lastAt))),
    reward:s.elapsed-bag.rewardedAt < 1.8
  };
}

export function stepStreetKit(s,input,dt) {
  if (!(dt>0) || !available(s)) return;
  const t = s.tour, bag = t.streetKit;
  while (bag.marks.length && s.elapsed-bag.marks[0].time >= markLifetime) bag.marks.shift();
  const kind = input.streetItem;
  if (typeof kind === 'string' && Object.hasOwn(motifs,kind) && (kind !== 'cheer' || s.cheer.taken)) {
    bag.current = kind;
    // Carry an explicit selection across the next seamless district entry.
    if (t.kit !== kind) t.aim = null;
    t.kit = kind === 'laser' || kind === 'cheer' ? null : kind;
  }
  if (!input.mark || s.elapsed-bag.lastAt < markInterval || distanceLeft(s,bag)) return;
  bag.lastAt = s.elapsed;
  bag.marks.push({kind:bag.current, x:s.player.x, z:s.player.z, y:t.y,
    time:s.elapsed, yaw:s.session.playerYaw});
  if (!bag.sequence.includes(bag.current)) bag.sequence.push(bag.current);
  if (bag.sequence.length === 3) {
    s.boost = Math.min(15,s.boost+4);
    bag.sequence.length = 0;
    bag.rewardedAt = s.elapsed;
    s.events.push('encore');
  } else s.events.push('pickup');
}
