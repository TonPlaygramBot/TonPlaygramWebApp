const MESSENGER_ID = 'com.tonplaygram.messenger';
// Exact opaque room format created by privateCallStore, not URLs or profile data.
const CALL_ROOM = /^friend-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Brief only: a later tap can retry if the first lookup predated auth.
const DEDUPE_MS = 3500;
const MAX_RECENT = 32;

export function subscribeMessengerCallPush({ enabled, capacitor, app, push, dispatch, clock = Date.now }) {
  let stopped = false;
  const handles = [];
  const seen = new Map();
  const relay = data => {
    if (stopped || data?.type !== 'friendCall' || typeof data.roomId !== 'string' ||
        !CALL_ROOM.test(data.roomId)) return;
    const now = clock();
    for (const [id,time] of seen) if (now-time >= DEDUPE_MS) seen.delete(id);
    if (seen.has(data.roomId)) return;
    if (seen.size >= MAX_RECENT) seen.delete(seen.keys().next().value);
    seen.set(data.roomId,now);
    // Only forward the opaque id. The existing call controller must fetch
    // authenticated details and still requires the user to choose Answer.
    dispatch({ roomId:data.roomId });
  };
  const ready = (async()=>{
    if (!enabled || !capacitor.isNativePlatform() || capacitor.getPlatform() !== 'android') return false;
    if ((await app.getInfo()).id !== MESSENGER_ID || stopped) return false;
    for (const [type, listener] of [
      ['pushNotificationActionPerformed',event=>relay(event?.notification?.data)],
      ['pushNotificationReceived',event=>relay(event?.data)]
    ]) {
      if (stopped) return false;
      const handle = await push.addListener(type,listener);
      if (stopped) { await handle.remove(); return false; }
      handles.push(handle);
    }
    return true;
  })().catch(async()=>{
    stopped = true;
    await Promise.allSettled(handles.splice(0).map(handle => handle.remove()));
    return false;
  });
  return {
    ready,
    async stop(){
      if (stopped) return;
      stopped = true;
      seen.clear();
      await Promise.allSettled(handles.splice(0).map(handle => handle.remove()));
    }
  };
}
