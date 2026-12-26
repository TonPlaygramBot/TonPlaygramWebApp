import React from 'react';
import ReactDOM from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.jsx';
import './index.css';
import { registerTelegramServiceWorker } from './pwa/registerServiceWorker.js';
import { installExternalAssetResolver } from './pwa/externalAssets.js';
import { initializeInstallPrompt } from './pwa/installPrompt.js';
import { installGamePackFetchInterceptor } from './pwa/gamePackFetchInterceptor.js';
import { enforceRequiredGamePackRoute } from './pwa/gamePackRouteGuard.js';
import { initNativeBridge } from './utils/nativeBridge.ts';

initializeInstallPrompt();
installExternalAssetResolver();

async function bootstrap() {
  const isNative = Capacitor.isNativePlatform();

  // Serve installed game-pack files before network requests. This also works in
  // Capacitor, where a browser service worker is not always available.
  installGamePackFetchInterceptor();
  if (await enforceRequiredGamePackRoute()) return;

  if (isNative) {
    try {
      await initNativeBridge();
    } catch {
      // Optional native metadata must not prevent the local application from
      // opening. Authentication still requires a valid provider credential.
      console.warn('Native bridge unavailable during startup');
    }
  }

  // Prevent Telegram in-app browser swipe-down from closing the game
  if (window.Telegram?.WebApp?.disableVerticalSwipes) {
    window.Telegram.WebApp.disableVerticalSwipes();
  }

  if (!isNative) {
    // Register a Telegram-friendly service worker for instant updates
    void registerTelegramServiceWorker();
  }

  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrap();
