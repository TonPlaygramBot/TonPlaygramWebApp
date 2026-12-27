// Keep the private resume credential in this match's closure. In particular,
// never include it in the URL, a shared invite, or either player's profile.
export function connectBackgammon(socket, { mode, code, name }, receive, fail) {
  let credentials;
  let current;
  let closed = false;
  let pending = false;
  let generation = 0;

  function update(packet) {
    if (closed || packet.code !== credentials?.code || packet.revision <= (current?.revision ?? -1))
      return;
    current = packet;
    if (packet.status === 'finished' || packet.status === 'closed') cleanup();
    receive(packet);
  }

  function enter() {
    const attempt = ++generation;
    const request = credentials || { mode, code, name };
    socket.timeout(10_000).emit('backgammon:enter', request, (error, result) => {
      if (attempt !== generation || !socket.connected) return;
      if (!result?.success) {
        if (closed) return;
        cleanup();
        fail(
          error ? 'The match server did not respond.' : result?.error || 'Could not join this match.'
        );
        return;
      }
      credentials = { code: result.code, resumeToken: result.resumeToken };
      if (closed) socket.emit('backgammon:leave', { code: result.code });
    });
  }

  function disconnected() {
    generation++;
    pending = false;
    if (current) {
      current = { ...current, status: 'reconnecting' };
      receive(current);
    }
  }

  function failed() {
    cleanup();
    fail('Unable to reach the match server. Try again.');
  }

  function action(data) {
    if (closed || pending || !socket.connected || current?.status !== 'playing') return;
    const attempt = generation;
    pending = true;
    socket.timeout(10_000).emit(
      'backgammon:action',
      {
        ...data,
        code: current.code,
        revision: current.revision
      },
      (error, result) => {
        if (closed || generation !== attempt || !socket.connected) return;
        pending = false;
        if (!result?.success)
          fail(error ? 'The match server did not respond.' : result?.error || 'Action rejected.');
      }
    );
  }

  function cleanup() {
    closed = true;
    socket.off('connect', enter);
    socket.off('disconnect', disconnected);
    socket.off('backgammon:state', update);
    socket.io.off('reconnect_failed', failed);
  }

  // Ignore transient mounts (including React StrictMode's setup/cleanup).
  queueMicrotask(() => {
    if (closed) return;
    socket.on('connect', enter);
    socket.on('disconnect', disconnected);
    socket.on('backgammon:state', update);
    socket.io.on('reconnect_failed', failed);
    if (socket.connected) enter();
    else socket.connect();
  });

  return {
    roll: () => action({ type: 'roll' }),
    move: (from, to, die) => action({ type: 'move', from, to, die }),
    close() {
      if (closed) return;
      cleanup();
      if (socket.connected && credentials) socket.emit('backgammon:leave', { code: credentials.code });
    }
  };
}
