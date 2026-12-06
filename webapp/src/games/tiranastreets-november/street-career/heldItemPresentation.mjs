/** Rendering-only hand contact. These points never drive simulation or camera. */
export function cosmeticSocket(socket, rotation, origin, out) {
  return out.set(socket.x, socket.y, socket.z).applyQuaternion(rotation).add(origin);
}

/** Keep the mesh seated on the avatar when IK limits the reach. An invalid rig
 * must not move the prop far from the authored pose. */
export function seatCosmeticProp(origin, socket, rotation, solvedPalm, scratch) {
  const offset = cosmeticSocket(socket, rotation, origin, scratch);
  offset.subVectors(solvedPalm, offset);
  const distance = offset.lengthSq();
  if (!Number.isFinite(distance) || distance > .28 * .28) return false;
  origin.add(offset);
  return true;
}

/** Smooth out/in envelope with zero first derivative at clip boundaries. */
export function supportHandRelease(phase) {
  if (!Number.isFinite(phase) || phase <= 0 || phase >= 1) return 0;
  return Math.sin(Math.PI * phase) ** 2;
}
