const MESSENGER_APP_ID = 'com.tonplaygram.messenger';
const ROOM = /^friend-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function subscribeMessengerTrayCleanup({ enabled, capacitor, app, push, socket }) {
  let stopped = false;
  let active = false;
  let generation = 0;
  const queue = new Set();
  let working = false;

  async function flush() {
    if (working || !active || stopped) return;
    working = true;
    try {
      while (active && !stopped && queue.size) {
        const batch = new Set(queue);
        queue.clear();
        const current = generation;
        const { notifications } = await push.getDeliveredNotifications();
        if (!active || stopped || current !== generation) break;
        const scoped = Array.isArray(notifications) ? notifications
          .filter((item) => Number.isInteger(item?.id) && batch.has(item.tag))
          .map(({ id, tag }) => ({ id, tag })) : [];
        if (scoped.length) await push.removeDeliveredNotifications({ notifications: scoped });
      }
    } catch {
      // Native service unavailable. Never fall back to cancelAll.
    } finally {
      working = false;
      if (active && !stopped && queue.size) void flush();
    }
  }

  const terminal = ({ roomId } = {}) => {
    if (!active || stopped || typeof roomId !== 'string' || !ROOM.test(roomId)) return;
    if (queue.size >= 64) queue.delete(queue.values().next().value);
    queue.add('tpg-messenger-call:' + roomId);
    void flush();
  };
  const authReset = () => { generation++; queue.clear(); };

  if (enabled && capacitor.isNativePlatform() && capacitor.getPlatform() === 'android') {
    void app.getInfo().then(({ id }) => {
      if (stopped || id !== MESSENGER_APP_ID) return;
      active = true;
      // These are the authenticated server events, not notification data.
      socket.on('friendCall:ended', terminal);
      socket.on('friendCall:accepted', terminal);
      socket.on('disconnect', authReset);
      socket.on('social:authentication-required', authReset);
    }).catch(() => {});
  }
  return () => {
    stopped = true;
    authReset();
    if (!active) return;
    active = false;
    socket.off('friendCall:ended', terminal);
    socket.off('friendCall:accepted', terminal);
    socket.off('disconnect', authReset);
    socket.off('social:authentication-required', authReset);
  };
}
