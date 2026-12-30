const MiB = 1024 * 1024;
const aborted = () => new DOMException('Character loading was cancelled.', 'AbortError');

/** Keep only compressed source bytes between the picker and gameplay. Every
 * renderer still parses its own skeleton, materials and GPU resources. */
export function createPlayerByteCache({maxBytes = 24 * MiB, maxEntries = 2, ttl = 120000, now = Date.now, fetcher = (...args) => fetch(...args)} = {}) {
  const ready = new Map(), pending = new Map();
  let retained = 0;
  const drop = key => {
    const item = ready.get(key);
    if (item) {retained -= item.bytes.byteLength; clearTimeout(item.timer); ready.delete(key);}
  };
  const remember = (key, bytes, warming) => {
    if (bytes.byteLength > maxBytes || maxEntries < 1) return;
    drop(key);
    while (ready.size >= maxEntries || retained + bytes.byteLength > maxBytes) drop(ready.keys().next().value);
    // Match the city byte handoff. Allow one extra window while Career
    // initialises. This still uses the same LRU slots and byte budget.
    const lifetime = warming ? ttl * 2 : ttl;
    const timer = setTimeout(() => drop(key), lifetime); timer.unref?.();
    ready.set(key, {bytes, warming, expires: now() + lifetime, timer}); retained += bytes.byteLength;
  };
  async function download(url, signal) {
    const response = await fetcher(url, {signal});
    if (!response.ok) throw Error(`Character download failed (HTTP ${response.status}).`);
    const limit = 24 * MiB;
    if (Number(response.headers.get('content-length') || 0) > limit) {
      await response.body?.cancel();
      throw Error('Character exceeds the 24 MB mobile budget.');
    }
    let bytes;
    const reader = response.body?.getReader();
    if (reader) {
      // A GLB carries its decoded length in the first 12 bytes. The HTTP
      // length can describe a compressed transfer or be absent. Copy into
      // the final buffer as we stream instead of retaining all the chunks
      // alongside a second 11+ MB allocation when Career starts.
      const header = new Uint8Array(12);
      let model, length = 0;
      try {
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          let offset = 0;
          if (!model) {
            offset = Math.min(header.length - length, value.byteLength);
            header.set(value.subarray(0, offset), length);
            length += offset;
            if (length < header.length) continue;
            const view = new DataView(header.buffer);
            const size = view.getUint32(8, true);
            if (size > limit || value.byteLength > limit) {
              await reader.cancel();
              throw Error('Character exceeds the 24 MB mobile budget.');
            }
            if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || size < 20) {
              await reader.cancel();
              throw Error('Character file is not a complete GLB 2.0 model.');
            }
            model = new Uint8Array(size);
            model.set(header);
          }
          if (length + value.byteLength - offset > model.length) {
            await reader.cancel();
            throw Error('Character file is not a complete GLB 2.0 model.');
          }
          model.set(offset ? value.subarray(offset) : value, length);
          length += value.byteLength - offset;
        }
        if (!model || length !== model.length) throw Error('Character file is not a complete GLB 2.0 model.');
        bytes = model.buffer;
      } finally {reader.releaseLock();}
    } else bytes = await response.arrayBuffer();
    if (signal.aborted) throw aborted();
    if (bytes.byteLength > limit || bytes.byteLength < 20) throw Error('Character file is unavailable or exceeds the mobile budget.');
    const header = new DataView(bytes);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.byteLength)
      throw Error('Character file is not a complete GLB 2.0 model.');
    return bytes;
  }
  function armDeadline(request) {
    request.timer = setTimeout(() => request.controller.abort(), 45000);
    request.timer.unref?.();
  }
  function load(url, {signal, reload = false, warming = false} = {}) {
    if (signal?.aborted) return Promise.reject(aborted());
    const key = String(url);
    const cached = ready.get(key);
    if (reload || cached?.expires <= now()) drop(key);
    else if (cached) {
      // A picker hit can become the prepared model. On first live use
      // restore normal expiry. Repeated reads in either phase never slide it.
      if (cached.warming !== warming) remember(key, cached.bytes, warming);
      else { ready.delete(key); ready.set(key, cached); }
      return Promise.resolve(cached.bytes);
    }
    let request = pending.get(key);
    // An abort may have fired before the download's finally callback ran.
    if (!request || request.controller.signal.aborted) {
      const controller = new AbortController();
      request = {controller, warming, users: 0, settled: false, promise: undefined};
      const current = request;
      armDeadline(current);
      request.promise = download(key, controller.signal).then(bytes => {
        if (!controller.signal.aborted) remember(key, bytes, current.warming);
        return bytes;
      }).finally(() => {
        current.settled = true; clearTimeout(current.timer);
        if (pending.get(key) === current) pending.delete(key);
      });
      pending.set(key, request);
    } else if (request.warming && !warming) {
      // A transfer started alongside the lazy module may already be near its
      // deadline. Give it the normal live budget once, never per subscriber.
      request.warming = false;
      clearTimeout(request.timer);
      armDeadline(request);
    }
    request.users++;
    return new Promise((resolve, reject) => {
      let finished = false;
      const finish = (callback, value) => {
        if (finished) return;
        finished = true; signal?.removeEventListener('abort', cancel); request.users--;
        if (!request.settled && request.users === 0) {
          if (pending.get(key) === request) pending.delete(key);
          request.controller.abort();
        }
        callback(value);
      };
      const cancel = () => finish(reject, aborted());
      signal?.addEventListener('abort', cancel, {once: true});
      request.promise.then(bytes => finish(resolve, bytes), error => finish(reject, error));
      if (signal?.aborted) cancel();
    });
  }
  return {load, evict: drop, clear() {for (const key of ready.keys()) drop(key); for (const item of pending.values()) item.controller.abort(); pending.clear();}, get byteLength() {return retained;}, get size() {return ready.size;}};
}

export const playerModelBytes = createPlayerByteCache();
export function loadPlayerModelBytes(url, options) {
  const absolute = new URL(url, window.location.href);
  return playerModelBytes.load(absolute.href, options);
}

export function discardPlayerModelBytes(url) {
  playerModelBytes.evict(new URL(url, window.location.href).href);
}
