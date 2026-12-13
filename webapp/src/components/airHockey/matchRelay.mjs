// The server caches the host's latest state and relays seat 1's input. Both
// peers draw their own goal at the bottom, so only wire coordinates rotate.
const INPUT_INTERVAL_MS = 33;
const STATE_INTERVAL_MS = 50;

export function createMatchRelay({ socket, tableId, accountId, seatIndex }) {
  let sentAt = -Infinity;
  let finished = false;
  let pending = false;
  let x = 0, z = 0, sequence = 0;

  function flushGuestMove(now) {
    if (!pending || now - sentAt < INPUT_INTERVAL_MS) return;
    pending = false;
    sentAt = now;
    socket.emit('airHockeyInput', {
      tableId, accountId, input: { x: -x, z: -z, seq: ++sequence }
    });
  }

  return {
    guestMove(now, nextX, nextZ) {
      if (seatIndex !== 1 || !Number.isFinite(nextX) || !Number.isFinite(nextZ)) return;
      x = nextX;
      z = nextZ;
      pending = true;
      flushGuestMove(now);
    },
    // The next game frame also drains a trailing move if the finger has stopped.
    flushGuestMove,
    publishHost(now, gameOver, readState) {
      // The winning frame is the last frame scheduled on the host.
      if (seatIndex !== 0 || finished || (!gameOver && now - sentAt < STATE_INTERVAL_MS)) return;
      sentAt = now;
      finished = gameOver;
      socket.emit('airHockeyState', {
        tableId, accountId, state: { ...readState(), gameOver }
      });
    }
  };
}
