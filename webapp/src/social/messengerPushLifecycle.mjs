/**
 * Standalone Android Messenger push. The future profile/login screen supplies
 * a verified current session and the app-private durable journal adapter.
 * Never save session credentials in the journal or fall back to game tokens.
 */
export function createMessengerPushLifecycle({
  journal, nextToken, bind, revoke, unregister, clearDelivered,
  makeRegistrationId = () => crypto.randomUUID()
}) {
  let queue = Promise.resolve();
  const serialize = task => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };
  const validSession = session => Boolean(
    session && typeof session.accountId === 'string' && session.accountId &&
    (session.credentials?.telegramInitData || session.credentials?.googleIdToken)
  );

  function enable({ session, optIn }) {
    return serialize(async () => {
      if (optIn !== true) return { state: 'opt_in_required' };
      if (!validSession(session)) return { state: 'sign_in_required' };
      const previous = await journal.read();
      if (previous && (previous.phase === 'revoking' || previous.accountId !== session.accountId)) {
        return { state: 'cleanup_pending' };
      }
      const lease = previous ?? {
        phase: 'binding', accountId: session.accountId, registrationId: makeRegistrationId(),
        token: await nextToken()
      };
      if (!lease.token) return { state: 'permission_or_token_unavailable' };
      // Persist before the call: a lost HTTP response may still mean the
      // server recorded a lease, and logout must be able to revoke it.
      await journal.write(lease);
      await bind({
        token: lease.token, registrationId: lease.registrationId, optIn: true,
        credentials: session.credentials
      });
      await journal.write({ ...lease, phase: 'bound' });
      return { state: 'enabled' };
    });
  }

  function beforeSignOut({ session }) {
    return serialize(async () => {
      const previous = await journal.read();
      if (previous) await journal.write({ ...previous, phase: 'revoking' });
      const matching = previous && validSession(session) && previous.accountId === session.accountId;
      const [backend, device, tray] = await Promise.allSettled([
        Promise.resolve().then(() => {
          if (!previous) return;
          if (!matching) throw new Error('outgoing_session_required');
          return revoke({
            token: previous.token, registrationId: previous.registrationId,
            credentials: session.credentials
          });
        }),
        Promise.resolve().then(() => unregister()),
        Promise.resolve().then(() => clearDelivered())
      ]);
      if ([backend, device, tray].some(result => result.status === 'rejected')) {
        // The hosting app may sign out locally, but push cannot be activated
        // for another account while the outgoing device lease is uncertain.
        return { state: 'cleanup_pending' };
      }
      await journal.clear();
      return { state: 'disabled' };
    });
  }

  return { enable, beforeSignOut };
}
