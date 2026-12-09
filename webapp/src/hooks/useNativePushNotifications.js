import { useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getPlayerId } from '../utils/telegram.js';
import { registerPushToken } from '../utils/api.js';

const PushReadiness = registerPlugin('PushReadiness');

export default function useNativePushNotifications() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;

    let active = true;
    const listeners = new Set();
    const removal = (handle) => {
      void Promise.resolve().then(() => handle.remove())
        .catch(() => {});
    };
    const listen = (name, callback) =>
      Promise.resolve(PushNotifications.addListener(name, (...args) => {
        if (active) return callback(...args);
      })).then((handle) => {
        if (!active) removal(handle);
        else listeners.add(handle);
      });

    const dispatchPush = (notification) => {
      const event = {
        gameInvite: 'game-invite-push',
        friendCall: 'friend-call:incoming-push',
        friendRequest: 'friend-request:push',
      }[notification?.data?.type];
      if (typeof event === 'string') window.dispatchEvent(new CustomEvent(event, { detail: notification.data }));
    };

    const registerDevice = async () => {
      const platform = Capacitor.getPlatform();
      // With no default Firebase app Android registration can throw on the
      // native bridge thread, where a JavaScript catch cannot keep the app alive.
      if (platform === 'android') {
        if (!Capacitor.isPluginAvailable('PushReadiness')) return;
        const status = await PushReadiness.status();
        if (!active || status?.ready !== true) return;
      }
      await Promise.all([
        listen('registration', ({ value }) => {
          void registerPushToken({ token: value, platform, accountId: getPlayerId() })
            .catch(() => console.warn('Unable to save push registration'));
        }),
        listen('registrationError', () => console.warn('Push registration failed')),
        listen('pushNotificationReceived', dispatchPush),
        listen('pushNotificationActionPerformed', ({ notification }) => dispatchPush(notification)),
      ]);
      if (!active) return;
      const permissions = await PushNotifications.checkPermissions();
      if (!active) return;
      if (permissions.receive !== 'granted') {
        const requested = await PushNotifications.requestPermissions();
        if (!active || requested.receive !== 'granted') return;
      }
      await PushNotifications.register();
    };

    registerDevice().catch(() => {
      if (active) console.warn('Unable to register for push');
    });

    return () => {
      active = false;
      listeners.forEach(removal);
      listeners.clear();
    };
  }, []);
}
