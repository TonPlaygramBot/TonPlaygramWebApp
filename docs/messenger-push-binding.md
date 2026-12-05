# Standalone Messenger push binding (staging only)

The default is disabled. Set `MESSENGER_PUSH_BINDING_ENABLED=true` only in an isolated staging environment with a dedicated Firebase Android app. No notification sender reads these leases yet, and legacy game-app token storage is untouched.

Routes under `/api/social` require the same verified Telegram or Google credentials as Messenger. The server derives account ownership from those credentials, never from body account IDs.

- `POST /push/messenger/bind`: send `{ token, registrationId, optIn: true }` only after the user explicitly allows notifications. Generate one random UUIDv4 when opting in and keep it unchanged for retries or renewal of the same token.
- `POST /push/messenger/revoke`: send `{ token, registrationId }` using the outgoing account's verified credentials before clearing them. Retry transient errors. The account must not intentionally switch its push identity until native token invalidation is in place.
- On logout or account switch, revoke, delete the Firebase token in the native app, clear the local registration, and require a newly issued token and new opt-in before binding the new account. Do not restore a previous token from local storage. Revocation strips the vendor token immediately and keeps a tombstone for 30 days to prevent late registration restoring the old association. If the device is offline, native and backend logout reconciliation still needs to be implemented and tested.

The token digest is a unique MongoDB document ID. A later sender must select only active, unexpired leases for the verified recipient and must never mix these with legacy game tokens or put private message bodies in push payloads. The TTL index is storage cleanup, not authorization. Before production, evaluate abuse rate limits and the per-account device cap, confirm collection indexes, prove that token rotation does not reuse revoked tokens, and exercise opt-in, account switching, foreground/background and locked-screen delivery on two Android devices. This is not an APK or an enabled provider.
