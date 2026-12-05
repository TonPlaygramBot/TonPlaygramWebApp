// Start from the server's clock difference, then age the receipt only with
// a monotonic clock. Device wall-clock skew must not affect ring eligibility.
const MAX_RINGING_MS = 60_000;
const MAX_RECENT_ROOMS = 128;

export function createStandaloneRingingWindow({ now = () => performance.now() } = {}) {
  const closed = new Map();
  return {
    deadlineFor(call) {
      const receiptTime = now();
      for (const [roomId, until] of closed) if (until <= receiptTime) closed.delete(roomId);
      if (call?.state !== 'ringing' || !call.roomId || closed.has(call.roomId) ||
          !Number.isSafeInteger(call.expiresAt) || !Number.isSafeInteger(call.serverNow)) return null;
      const duration = call.expiresAt - call.serverNow;
      return duration > 0 && duration <= MAX_RINGING_MS ? receiptTime + duration : null;
    },
    remainingMs(deadline) {
      return Number.isFinite(deadline) ? Math.max(0, deadline - now()) : 0;
    },
    close(roomId) {
      if (!roomId) return;
      closed.delete(roomId);
      closed.set(roomId, now() + MAX_RINGING_MS);
      if (closed.size > MAX_RECENT_ROOMS) closed.delete(closed.keys().next().value);
    }
  };
}
