# Messenger Android call tray cleanup in staging

Do not enable on production or use live accounts. This optional client cleanup (VITE_MESSENGER_TRAY_CLEANUP_STAGING=true) is specific to the native com.tonplaygram.messenger package and only runs while its signed Social socket can receive call events. It pairs with the stable Android notification tag supplied by the default-off staging FCM transport. This is not a background service.

Verified locally: mocked native bridge removes only the listed (tag, ID) pair on terminal server events; other calls, messages, alerts and untagged entries remain untouched. Pending bridge reads are discarded on disconnect/auth loss/unmount. Tagged outbound envelope verified against mocked HTTP v1. No Android/FCM receipt or ringtone has been tested.

## Two-device release gate (future approved staging only)

1. Sign two throwaway receiver devices into the same account and use a separate throwaway caller. On an incoming notification, record the opaque label, relative time and OS state; do not collect tokens or real user data. Leave an unrelated notification visible for each check.
2. With the standalone app connected, cancel on caller. Verify only that call notification clears. Repeat in a fresh call where the second receiver answers. The non-answering device should clear the correct card without starting media. Verify media ownership and ringtone separately.
3. Let the invitation expire without interaction. Watch the signed terminal event and correct dismissal; the periodic sweep can trail the deadline. Confirm the server no longer accepts the room when reopening a delayed alert.
4. Repeat after locking the screen, backgrounding, disabling network and reconnecting, and finally after force-stopping. These do not pass solely because the connected cases did. Record late delivery after terminal event, missed terminal events and residual ringing. This candidate cannot clear a notification that posts after its only terminal event or while no live socket is active; missed/late events require a follow-up native lifecycle or authorized reconciliation on resume.
5. Retest default-off, browser, iOS and main Android app. Results in those contexts must match the unmodified experience.

API references: [FCM Android notification tag](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages#androidnotification) and [Capacitor 6.0.5 plugin Android implementation](https://github.com/ionic-team/capacitor-plugins/blob/%40capacitor/push-notifications%406.0.5/push-notifications/android/src/main/java/com/capacitorjs/plugins/pushnotifications/PushNotificationsPlugin.java).
