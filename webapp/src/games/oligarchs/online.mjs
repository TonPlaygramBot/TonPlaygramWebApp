// Keep credentials in memory for this screen only. Reconnect sends a private
// one-use seat token, never another quick-match or create-room request.
export function connectOligarchs(socket, { mode, code, name }, receive, fail) {
  let credentials;
  let current;
  let pending = false;
  let closed = false;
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
    socket.timeout(10_000).emit('oligarchs:enter', request, (error, result) => {
      if (attempt !== generation || !socket.connected) return;
      if (!result?.success) {
        if (closed) return;
        cleanup();
        fail(error ? 'Serveri nuk u përgjigj.' : result?.error || 'Nuk u lidhe dot me tavolinën.');
        return;
      }
      credentials = { code: result.code, resumeToken: result.resumeToken };
      if (closed) socket.emit('oligarchs:leave', { code: result.code });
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
    fail('Nuk u lidhëm dot me serverin. Provo sërish.');
  }

  function command(event, status, action) {
    if (closed || pending || !socket.connected || current?.status !== status) return;
    const attempt = generation;
    pending = true;
    socket
      .timeout(10_000)
      .emit(event, { action, code: current.code, revision: current.revision }, (error, result) => {
        if (closed || generation !== attempt || !socket.connected) return;
        pending = false;
        if (!result?.success)
          fail(error ? 'Serveri nuk u përgjigj.' : result?.error || 'Veprim i palejuar.');
      });
  }

  function cleanup() {
    closed = true;
    socket.off('connect', enter);
    socket.off('disconnect', disconnected);
    socket.off('oligarchs:state', update);
    socket.io.off('reconnect_failed', failed);
  }

  // Let React StrictMode dispose its transient mount before requesting a seat.
  queueMicrotask(() => {
    if (closed) return;
    socket.on('connect', enter);
    socket.on('disconnect', disconnected);
    socket.on('oligarchs:state', update);
    socket.io.on('reconnect_failed', failed);
    if (socket.connected) enter();
    else socket.connect();
  });

  return {
    send: (action) => command('oligarchs:action', 'playing', action),
    start: () => command('oligarchs:start', 'waiting'),
    close() {
      if (closed) return;
      cleanup();
      if (socket.connected && credentials) socket.emit('oligarchs:leave', { code: credentials.code });
    }
  };
}
