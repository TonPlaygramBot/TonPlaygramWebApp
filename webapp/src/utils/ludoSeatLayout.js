// Chair bearings are visual slots, not game seat IDs or board corner IDs.
const STANDARD_BEARINGS = Object.freeze([Math.PI / 2, 0, Math.PI * 1.5, Math.PI]);

export function ludoChairBearing(playerIndex, playerCount) {
  // A duel uses the same local chair and the existing far-chair slot.
  const column = playerCount === 2 && playerIndex === 1 ? 2 : playerIndex;
  return STANDARD_BEARINGS[column] ?? Math.PI / 2 - Math.PI / 8 - (playerIndex / playerCount) * Math.PI * 2;
}
