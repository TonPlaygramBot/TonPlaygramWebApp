async function readBounded(response, signal, BYTES) {
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw Error('Unavailable');
  }
  const declared = response.headers.get('Content-Length'),
    encoding = response.headers.get('Content-Encoding');
  if (declared !== null && (!encoding || encoding === 'identity') && Number(declared) !== BYTES) {
    await response.body.cancel().catch(() => {});
    throw Error('Unexpected character size');
  }
  const bytes = new Uint8Array(BYTES),
    reader = response.body.getReader();
  let offset = 0,
    complete = false;
  try {
    while (true) {
      if (signal.aborted) throw Error('Cancelled');
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || offset + value.byteLength > BYTES) throw Error('Unexpected character size');
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== BYTES) throw Error('Unexpected character size');
    complete = true;
    return bytes.buffer;
  } finally {
    if (!complete) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
// One source per reservation. Parsing is allowed only after a complete,
// bounded response has passed the host's pinned SHA and scene lifetime checks.
export function createSeatedOpponentLoader({
  expected,
  actorId,
  reservation,
  fetcher = (...args) => fetch(...args),
  parse,
  discard
}) {
  let closed = false,
    used = false,
    pending = false,
    controller;
  const cancel = () => {
    closed = true;
    controller?.abort();
    reservation.close();
  };
  return {
    cancel,
    pending: () => pending,
    used: () => used,
    closed: () => closed,
    async load({ manualHigh = false, solo = false, saver = true } = {}) {
      if (closed || used || pending || !manualHigh || !solo || saver || !expected) return null;
      used = true;
      const profile = reservation.request(expected.id, {
        manualHigh: true,
        solo: true,
        batterySaver: false
      });
      if (profile !== expected) {
        cancel();
        return null;
      }
      pending = true;
      controller = new AbortController();
      const signal = controller.signal;
      let model;
      const timeout = setTimeout(cancel, 20000);
      try {
        const bytes = await readBounded(
          await fetcher(profile.url, { signal, credentials: 'same-origin' }),
          signal,
          profile.bytes
        );
        // This timeout bounds the fetch. Once the exact body is in memory,
        // a busy GPU or slow image decoder must not invalidate a local model.
        // Scene disposal still cancels the lease during verification/parse.
        clearTimeout(timeout);
        if (closed || signal.aborted || !(await reservation.verifyBytes(bytes)))
          throw Error('Character verification failed');
        if (closed || signal.aborted) throw Error('Cancelled');
        model = await parse(bytes);
        if (closed || signal.aborted || !reservation.claim(model, actorId))
          throw Error('Character rig unavailable');
        return model;
      } catch {
        if (model) discard(model);
        cancel();
        return null;
      } finally {
        clearTimeout(timeout);
        pending = false;
      }
    }
  };
}
