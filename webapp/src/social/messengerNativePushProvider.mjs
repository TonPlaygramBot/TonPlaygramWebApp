import { createMessengerPushLifecycle } from './messengerPushLifecycle.mjs';

const ID = 'com.tonplaygram.messenger';

export async function makeMessengerNativePushProvider({
  Capacitor, app, push, journal, apiOrigin, getCredentials, request = (...args) => fetch(...args)
}) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;
  if ((await app.getInfo()).id !== ID) return null;
  const base = new URL(apiOrigin);
  if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Messenger requires secure API');
  async function api(route, credentials, body) {
    const headers = { Accept:'application/json', 'Content-Type':'application/json' };
    if (credentials?.telegramInitData) headers['X-Telegram-Init-Data'] = credentials.telegramInitData;
    if (credentials?.googleIdToken) headers['X-Google-Id-Token'] = credentials.googleIdToken;
    if (!headers['X-Telegram-Init-Data'] && !headers['X-Google-Id-Token']) throw new Error('sign_in_required');
    const response = await request(new URL('/api/social/push/messenger/'+route, base.origin), {
      method:body ? 'POST':'GET', redirect:'error', credentials:'omit', headers,
      signal:AbortSignal.timeout(8000),
      ...(body ? {body:JSON.stringify(body)} : {})
    });
    if (!response.ok) throw new Error('messenger_push_request_failed');
    return response;
  }
  async function session() {
    const credentials = getCredentials();
    if (!credentials?.telegramInitData && !credentials?.googleIdToken) return null;
    const data = await (await api('session', credentials)).json();
    return typeof data.accountId === 'string' && data.accountId ? { accountId:data.accountId, credentials } : null;
  }
  async function nextToken() {
    if ((await push.checkPermissions()).receive !== 'granted' &&
        (await push.requestPermissions()).receive !== 'granted') return null;
    let registration, error, timer, resolve;
    const result = new Promise(done => { resolve = done; });
    try {
      registration = await push.addListener('registration', event => resolve(event?.value || null));
      error = await push.addListener('registrationError', () => resolve(null));
      timer = setTimeout(() => resolve(null), 8000);
      // Some native bridges resolve register() before the token event.
      Promise.resolve().then(() => push.register()).catch(() => resolve(null));
      return await result;
    } finally {
      clearTimeout(timer);
      await Promise.allSettled([registration?.remove(), error?.remove()]);
    }
  }
  const lifecycle = createMessengerPushLifecycle({
    journal: {
      async read(){return (await journal.read())?.record ?? null;},
      write:record=>journal.write({ record }),
      clear:()=>journal.clear()
    },
    nextToken,
    async bind({credentials,...body}){
      const result = await (await api('bind',credentials,body)).json();
      if (result.registered !== true) throw new Error('binding_not_confirmed');
    },
    async revoke({credentials,...body}){
      if ((await api('revoke',credentials,body)).status !== 204) throw new Error('revocation_not_confirmed');
    },
    unregister:()=>journal.invalidateToken(),
    clearDelivered:()=>push.removeAllDeliveredNotifications()
  });
  let signingOut = false;
  return {
    async enable(){
      if (signingOut) return {state:'sign_in_required'};
      const current = await session();
      if (signingOut) return {state:'sign_in_required'};
      return lifecycle.enable({session:current,optIn:true});
    },
    async beforeSignOut(){
      signingOut = true;
      // Expired/offline OAuth cannot be used to revoke. Still clean native
      // state and preserve an unresolved server lease rather than lying.
      const current = await session().catch(() => null);
      try {
        return await lifecycle.beforeSignOut({session:current});
      } catch {
        // A damaged/unavailable private journal must not leave the local
        // notification UI active; never represent the server lease as gone.
        await Promise.allSettled([
          Promise.resolve().then(() => journal.invalidateToken()),
          Promise.resolve().then(() => push.removeAllDeliveredNotifications())
        ]);
        return {state:'cleanup_pending'};
      }
    }
  };
}
