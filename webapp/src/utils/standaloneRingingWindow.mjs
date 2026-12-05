// Standalone call cards are a view of the signed server room, never a new invitation.
const MAX_RINGING_MS = 60_000;
const MAX_RECENT_ROOMS = 128;

export function createStandaloneRingingWindow({ now = Date.now } = {}) {
  const closed = new Map();
  const remainingMs = (call) => {
    if (!call?.roomId || !Number.isSafeInteger(call.expiresAt)) return 0;
    const remaining = call.expiresAt - now();
    return remaining > 0 && remaining <= MAX_RINGING_MS ? remaining : 0;
  };
  return {
    remainingMs,
    canShow(call) {
      for (const [roomId, until] of closed) if (until <= now()) closed.delete(roomId);
      return call?.state === 'ringing' && remainingMs(call) > 0 && !closed.has(call.roomId);
    },
    close(roomId) {
      if (!roomId) return;
      closed.delete(roomId);
      closed.set(roomId, now() + MAX_RINGING_MS);
      if (closed.size > MAX_RECENT_ROOMS) closed.delete(closed.keys().next().value);
    }
  };
}
