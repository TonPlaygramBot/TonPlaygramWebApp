const MiB = 1024 * 1024;
const aborted = () => new DOMException('City asset loading was cancelled.', 'AbortError');

/** Share compressed bytes, never renderer-owned materials/skeletons. Separate
 * city layers often request the same vehicle or uniform at the same time.
 * A small LRU and three transfer lanes avoid duplicate downloads and bandwidth
 * contention; a cancelled layer cannot cancel another layer's active request. */
export function createCityAssetByteCache({maxBytes = 40 * MiB, maxEntries = 6, maxActive = 3,
  ttl = 90000, now = Date.now, fetcher = (...args) => fetch(...args)} = {}) {
  const ready = new Map(), pending = new Map(), queue = [];
  const rejectedParses = new Set();
  let retained = 0, active = 0;
  const drop = key => {
    const item = ready.get(key);
    if (item) {retained -= item.bytes.byteLength; clearTimeout(item.timer); ready.delete(key);}
  };
  const remember = (key, bytes, warming = false) => {
    if (bytes.byteLength > maxBytes || maxEntries < 1) return;
    drop(key);
    while (ready.size >= maxEntries || retained + bytes.byteLength > maxBytes) drop(ready.keys().next().value);
    // A cold city module can take longer than one cache window to initialise.
    // Allow one extra window for the handoff, without reserving an LRU slot.
    const lifetime = warming ? ttl * 2 : ttl;
    const timer = setTimeout(() => drop(key), lifetime); timer.unref?.();
    ready.set(key, {bytes, expires: now() + lifetime, timer, warming}); retained += bytes.byteLength;
  };
  async function download(item) {
    const response = await fetcher(item.key, {signal:item.controller.signal, cache:item.reload?'reload':'default'});
    if (!response.ok) throw Error(`City asset download failed (HTTP ${response.status}).`);
    const bytes = await response.arrayBuffer();
    if (item.controller.signal.aborted) throw aborted();
    if (bytes.byteLength < 20) throw Error('City asset is not a complete GLB model.');
    const header = new DataView(bytes);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.byteLength)
      throw Error('City asset is not a complete GLB 2.0 model.');
    remember(item.key, bytes, item.warming);
    if (item.reload) rejectedParses.delete(item.key);
    return bytes;
  }
  function armDeadline(item) {
    item.timer=setTimeout(()=>{
      if (item.controller.signal.aborted) return;
      // Fetch may turn even a custom abort reason into a generic AbortError.
      // Preserve the existing error name and distinguish transfer starvation
      // from scene disposal for consumers that can retry on fresh demand.
      item.timeout=Object.assign(aborted(),{cityAssetTimeout:true});
      item.controller.abort(item.timeout);
    },60000);
    item.timer.unref?.();
  }
  function pump() {
    while (active < Math.max(1,maxActive) && queue.length) {
      const item = queue.shift();
      if (item.controller.signal.aborted) {item.reject(aborted());continue;}
      active++;
      armDeadline(item);
      download(item).then(item.resolve,error=>item.reject(item.timeout ?? error)).finally(() => {
        clearTimeout(item.timer);active--;pump();
      });
    }
  }
  function load(url, {signal, reload = false, priority = false, warming = false, onSource} = {}) {
    if (signal?.aborted) return Promise.reject(aborted());
    const key = String(url), cached = ready.get(key);
    // Diagnostic consumers get application byte-cache state, not an HTTP
    // cache guarantee. An observer can never interrupt loading.
    const report = source => {try{onSource?.(source);}catch{}};
    const rejected = rejectedParses.has(key);
    // A speculative warm-up must not repeat a known bad core-model download.
    // The next user-started priority load can make one normal bounded reload.
    if (rejected && !priority && !reload) return Promise.reject(Error('City model needs an explicit retry.'));
    reload = reload || rejected;
    if (reload || cached?.expires <= now()) drop(key);
    else if (cached) {
      if (cached.warming && priority) remember(key, cached.bytes);
      else {ready.delete(key);ready.set(key,cached);}
      report('memory-ready');
      return Promise.resolve(cached.bytes);
    }
    let request = pending.get(key);
    // Fetch rejection may still be queued after a deadline. A fresh demand
    // must not subscribe to that transfer. The cleanup below checks identity.
    if (!request || request.controller.signal.aborted) {
      request = {key,reload,warming,controller:new AbortController(),users:0,settled:false};
      const item = request;
      item.promise = new Promise((resolve,reject) => {item.resolve=resolve;item.reject=reject;}).finally(() => {
        item.settled=true;if(pending.get(key)===item)pending.delete(key);
      });
      pending.set(key,item);queue.push(item);
      report('new-transfer');
    } else report('shared-transfer');
    // A Play request can promote an already queued warm-up. Do not interrupt
    // active transfers, and retain FIFO ordering within both priority bands.
    if(priority && request.warming){
      request.warming=false;
      // Only the first live subscriber can renew an active prefetch. A queued
      // request starts its regular deadline when it acquires a transfer lane.
      if(request.timer!==undefined){
        clearTimeout(request.timer);
        armDeadline(request);
      }
    }
    if(priority&&!request.priority){
      const position=queue.indexOf(request);
      if(position>=0){
        request.priority=true;
        queue.splice(position,1);
        const next=queue.findIndex(entry=>!entry.priority);
        queue.splice(next<0?queue.length:next,0,request);
      }
    }
    request.users++;
    const result = new Promise((resolve,reject) => {
      let finished = false;
      const finish = (callback,value) => {
        if(finished)return;finished=true;signal?.removeEventListener('abort',cancel);request.users--;
        if(!request.settled&&request.users===0){
          if(pending.get(key)===request)pending.delete(key);
          request.controller.abort();
        }
        callback(value);
      };
      const cancel = () => finish(reject,aborted());
      signal?.addEventListener('abort',cancel,{once:true});
      request.promise.then(bytes=>finish(resolve,bytes),error=>finish(reject,error));
      if(signal?.aborted)cancel();
    });
    pump();return result;
  }
  function rejectParsedBytes(url, bytes) {
    const key = String(url);
    // Never evict fresh bytes installed by a concurrent successful download.
    if (ready.get(key)?.bytes !== bytes) return false;
    drop(key);
    rejectedParses.add(key);
    while (rejectedParses.size > Math.max(1,maxEntries)) rejectedParses.delete(rejectedParses.values().next().value);
    return true;
  }
  return {load,evict:drop,rejectParsedBytes,clear(){
    rejectedParses.clear();
    for(const key of ready.keys())drop(key);
    for(const item of pending.values())item.controller.abort();
    pending.clear();pump();
  },get byteLength(){return retained;},get size(){return ready.size;},get activeCount(){return active;}};
}

export const cityAssetBytes = createCityAssetByteCache();
export function loadCityAssetBytes(url, options) {
  const key=typeof window==='undefined'?String(url):new URL(url,window.location.href).href;
  return cityAssetBytes.load(key,options);
}
