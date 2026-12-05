import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { ArrowUpRight, Download, MessageCircle, UserRound } from 'lucide-react';
import BackNavigationProvider from '../components/BackNavigationProvider.jsx';
import useTelegramAuth from '../hooks/useTelegramAuth.js';
import { SOCIAL_APP_BASE } from '../../../shared/socialApp.js';
import SocialInstallPage from './SocialInstallPage';
import { subscribeMessengerCallPush } from './messengerCallPushRelay.mjs';
import MessengerNativePushControls from './MessengerNativePushControls';
import SocialCallController from '../components/SocialCallController.jsx';
import './social-app.css';

const Messages = lazy(() => import('../pages/Social.jsx'));
const LegalPage = lazy(() => import('../pages/LegalPage.jsx'));

function SocialAccountAuth() {
  useTelegramAuth();
  return null;
}

function MessengerNativeCallEvents() {
  useEffect(() => {
    const relay = subscribeMessengerCallPush({
      enabled:import.meta.env.VITE_MESSENGER_NATIVE_PUSH_PREVIEW === 'true',
      capacitor:Capacitor, app:App, push:PushNotifications,
      dispatch:detail => window.dispatchEvent(new CustomEvent('friend-call:incoming-push', {detail}))
    });
    return () => { void relay.stop(); };
  }, []);
  return null;
}

export function SocialShell() {
  const [signedOut, setSignedOut] = useState(false);
  const location = useLocation();
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const refresh = () => setOnline(navigator.onLine);
    window.addEventListener('online', refresh); window.addEventListener('offline', refresh);
    return () => { window.removeEventListener('online', refresh); window.removeEventListener('offline', refresh); };
  }, []);
  return <div className="social-app-shell">
    {!signedOut && <><SocialAccountAuth /><SocialCallController /><MessengerNativeCallEvents /></>}
    <header className="social-app-header">
      <Link to="/hub" className="social-brand" aria-label="TonPlayGram Social hub"><img src="/social-app/icon.svg" alt="" /><span><small>TONPLAYGRAM</small><strong>Social</strong></span></Link>
      <div><Link to="/install" aria-label="Install TonPlayGram Social"><Download size={19} /><span>Get app</span></Link><a href="/" aria-label="Open main TonPlayGram app"><ArrowUpRight size={21} /></a></div>
    </header>
    {!online && <p className="social-offline" role="status">You’re offline. Reconnect to load your chats and friends.</p>}
    <div className="social-app-content">
      <Suspense fallback={<p className="social-loading" role="status">Opening Social…</p>}>
        <Routes>
          <Route path="/" element={<Navigate replace to="/hub" />} />
          <Route path="/hub" element={<div className="social-hub">{signedOut ? <p>Sign in again to view your conversations.</p> : <Messages />}</div>} />
          <Route path="/social" element={<Navigate replace to="/hub" />} />
          <Route path="/messages" element={<Navigate replace to="/hub" />} />
          <Route path="/me" element={<main className="social-account"><h1>Your TonPlayGram account</h1><p>Manage your profile and sign-in from the main app.</p><a className="social-primary" href="/account">Account settings <ArrowUpRight size={18} /></a><MessengerNativePushControls onSignedOut={() => setSignedOut(true)} /></main>} />
          <Route path="/install" element={<SocialInstallPage />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="*" element={<main className="social-account"><h1>Continue in TonPlayGram</h1><p>Games, wallet, and account settings are in the main app.</p><a className="social-primary" href={`${window.location.origin}${location.pathname}${location.search}${location.hash}`}>Open main app <ArrowUpRight size={18} /></a><Link className="social-text-link" to="/hub">Back to the social hub</Link></main>} />
        </Routes>
      </Suspense>
    </div>
    <nav className="social-bottom-nav" aria-label="Social app">
      <NavLink to="/hub"><MessageCircle /><span>Social hub</span></NavLink>
      <NavLink to="/me"><UserRound /><span>Profile</span></NavLink>
    </nav>
  </div>;
}

export default function SocialApp() {
  // The standalone app must not auto-register against the legacy game push API.
  return <BrowserRouter basename={SOCIAL_APP_BASE}><BackNavigationProvider>
    <TonConnectUIProvider manifestUrl={`${import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin}/tonconnect-manifest.json`}>
      <SocialShell />
    </TonConnectUIProvider>
  </BackNavigationProvider></BrowserRouter>;
}
