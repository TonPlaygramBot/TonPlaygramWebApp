import { roomCodePattern } from './eliminationOptions.mjs';

// One membership per mounted game. Only the server can advance the match.
// Keep the private reconnect proof out of URLs and invitations.
export function connectElimination(socket, { count, lives, code }, receive, fail) {
  let active = true,
    attempt = 0,
    key,
    seat,
    accepted = false,
    deadline;
  function clear() {
    clearTimeout(deadline);
  }
  function detach() {
    active = false;
    clear();
    socket.off('airElimState', snapshot);
    socket.off('connect', enter);
    socket.off('disconnect', disconnect);
  }
  function expire() {
    if (!active) return;
    detach();
    fail('connection_timeout');
  }
  function deliver(packet) {
    if (packet.status === 'closed' || packet.status === 'finished') detach();
    receive(packet);
  }
  function snapshot(frame) {
    if (!active || !accepted || frame?.code !== code || frame.seat !== seat) return;
    deliver(frame);
  }
  function enter() {
    const id = ++attempt;
    clear();
    deadline = setTimeout(expire, 12000);
    const join = !!code;
    socket.emit(
      join ? 'airElimJoin' : 'airElimCreate',
      join ? { code, ...(key ? { resumeKey: key } : {}) } : { count, lives },
      (result) => {
        if (!active) {
          if (result?.ok) socket.emit('airElimLeave', { code: result.code });
          return;
        }
        if (id !== attempt) return;
        clear();
        if (!result?.ok) {
          detach();
          fail(result?.error || 'connection_failed');
          return;
        }
        code = result.code;
        key = result.resumeKey || key;
        seat = result.seat;
        accepted = true;
        deliver(result);
      }
    );
  }
  function disconnect() {
    if (!active) return;
    ++attempt;
    clear();
    accepted = false;
    receive({ status: 'reconnecting', code });
    deadline = setTimeout(expire, 25000);
  }
  if (code && !roomCodePattern.test(code)) {
    fail('room_not_found');
    return;
  }
  socket.on('airElimState', snapshot);
  socket.on('connect', enter);
  socket.on('disconnect', disconnect);
  if (socket.connected) enter();
  else {
    deadline = setTimeout(expire, 12000);
    socket.connect();
  }
  return {
    ready() {
      if (active && accepted && socket.connected) socket.emit('airElimReady', { code });
    },
    move(point) {
      if (active && accepted && socket.connected)
        socket.volatile.emit('airElimMove', { code, x: point.x, z: point.z });
    },
    close() {
      if (!active) return;
      detach();
      if (accepted && socket.connected) socket.emit('airElimLeave', { code });
    }
  };
}
