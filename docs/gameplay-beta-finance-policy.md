# Gameplay beta finance policy (review only)

The existing/default behavior is unchanged. Enable `TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD=true` **only in a dedicated isolated staging deployment**. Unset it and restart that instance to roll back. This is not an audit, global write freeze, or authorization to enable any purchase or reward.

Mounted at app root after the API limiter but before the reviewed handlers. A denial returns 403 `gameplay_beta_finance_off` and `Cache-Control: no-store`, with no call to downstream wallet, accounting, provider, or fulfillment code.

| Scope | Enabled staging guard |
|---|---|
| Storefront purchase aliases; Account Store purchase | Denied before handlers. |
| Account send, gift conversion, gift or deposit | Denied before handlers. |
| Wallet send, deposit, reset, withdrawal and external claim | Denied before handlers. |
| Wallet deposit instructions | GET and HEAD denied. |
| Account balance/info and Wallet balance/history compatibility endpoints | Denied because current handlers may save reconciliation or repairs. |
| Direct profile wallet writes and HTTP chess stake reserves, releases and settlement | Denied; matchmaking session request itself is unaffected. |
| Airdrop grants and legacy referral claims | Denied before handlers. |
| Draft Tirana Streets checkout prefix | Denied for all methods if mounted in a different build. |
| Signed read-only TPG balance under Account and Store; existing account sign-in/profile and guest gameplay | Passed through unchanged. Original authentication still applies. |

Under the same explicit opt-in flag, this staging beta is **local-only**: Engine.IO declines both websocket and polling handshakes; the Colyseus chess gateway is not started and its HTTP prefix responds unavailable. This intentionally disables online matches and socket-based social features in that isolated deployment. The existing Four in a Row AI branch navigates directly to a local board and does not start its online join or sync effect; in-browser staging play remains to be checked. See [Socket.IO handshake option](https://socket.io/docs/v4/server-options/#allowrequest).

This matrix is deliberately narrow. It does **not** cover separately hosted realtime services, bot commands/webhook, jobs, active game settlement, cross-service DB clients, mining/rewards/check-in/tasks, all admin state changes, or any other legacy money writer. It does not verify that a guest can complete an actual staged match or that main-app signed login avoids the guarded compatibility endpoints. Before a public beta, review each of those areas, explicitly gate any remaining financial actions, and run actual HTTP and gameplay staging smoke. Only serve guest/free-play modes whose settlement behavior is verified. Presale/Welcome and scoped Tirana storefront remain off unless independently cleared; this guard never activates them.
