import { useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { API_BASE_URL } from '../utils/api.js';
import { socket } from '../utils/socket.js';
import { clearGoogleProfile, loadGoogleCredential } from '../utils/google.js';
import { makeMessengerNativePushProvider } from './messengerNativePushProvider.mjs';

const Journal = registerPlugin<any>('MessengerPushJournal');

export default function MessengerNativePushControls({ onSignedOut }: { onSignedOut: () => void }) {
  const [provider, setProvider] = useState<Awaited<ReturnType<typeof makeMessengerNativePushProvider>>>(null);
  const [busy, setBusy] = useState(false);
  const pendingAction = useRef(false);
  const [status, setStatus] = useState('');
  const [locallySignedOut, setLocallySignedOut] = useState(false);
  useEffect(() => {
    if (import.meta.env.VITE_MESSENGER_NATIVE_PUSH_PREVIEW !== 'true') return;
    let active = true;
    makeMessengerNativePushProvider({
      Capacitor, app:App, push:PushNotifications, journal:Journal, apiOrigin:API_BASE_URL,
      getCredentials:() => ({
        telegramInitData:(window as any).Telegram?.WebApp?.initData || '',
        googleIdToken:loadGoogleCredential()
      })
    }).then(value => { if (active) setProvider(value); }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!provider) return null;
  async function optIn() {
    if (!provider || pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    try {
      const result = await provider.enable();
      setStatus(result.state === 'enabled' ? 'Notification registration confirmed.' :
        result.state === 'cleanup_pending' ? 'Finish cleaning up the previous account before enabling notifications.' :
        'A signed session and notification permission are required.');
    } catch {
      setStatus('Couldn’t confirm notification registration. Please try again.');
    } finally { pendingAction.current = false; setBusy(false); }
  }

  async function signOut() {
    if (!provider || pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    // The provider captures the outgoing signed credentials before waiting on
    // network/native cleanup. Local conversations and calls must hide now,
    // even if the backend or Android Keystore is slow or offline.
    const cleanup = provider.beforeSignOut().catch(() => ({state:'cleanup_pending'}));
    socket.disconnect();
    clearGoogleProfile();
    try {
      for(const key of ['accountId','telegramId','telegramUsername','telegramFirstName',
        'telegramLastName','telegramUserData','walletAddress']) localStorage.removeItem(key);
    } catch {
      // The current Messenger UI and socket are signed out regardless.
    }
    onSignedOut();
    setLocallySignedOut(true);
    setStatus('Signed out. Finishing notification cleanup…');
    const result = await cleanup;
    setStatus(result.state === 'disabled' ? 'Signed out. Notifications are off.' :
      'Signed out. Previous notification cleanup is still pending.');
    pendingAction.current = false;
    setBusy(false);
  }
  return <div aria-label="Messenger account actions">
    {!locallySignedOut && <>
      <button type="button" disabled={busy} onClick={optIn}>Enable Messenger notifications</button>
      <button type="button" disabled={busy} onClick={signOut}>Sign out of Messenger</button>
    </>}
    {status && <p role="status">{status}</p>}
  </div>;
}
