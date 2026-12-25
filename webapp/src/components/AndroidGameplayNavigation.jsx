import { Capacitor, registerPlugin } from '@capacitor/core';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const GameplayNavigation = registerPlugin('GameplayNavigation');

export default function AndroidGameplayNavigation() {
  const { pathname } = useLocation();
  const enabled = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    && Capacitor.isPluginAvailable('GameplayNavigation');

  useEffect(() => {
    if (!enabled) return;
    // The Android Activity is the final authority. Query, hash, and rerender
    // changes are not a reason to steal back a transient Android system bar.
    void GameplayNavigation.syncRoute({ pathname }).catch(() => {});
  }, [enabled, pathname]);

  useEffect(() => () => {
    if (enabled) void GameplayNavigation.syncRoute({}).catch(() => {});
  }, [enabled]);

  return null;
}
