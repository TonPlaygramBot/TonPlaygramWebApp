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


## API-hosted background isolation

The same staging switch skips the actual periodic refund/recovery callbacks for legacy Bowling, Kart and Blackwater reservations. It also detaches Telegram bot launch and webhook registration from this API instance. These skips are **not safe substitutes for resource isolation**: stage must use a separate disposable database and no production credentials or external workers, and no live pending reservation should depend on it for recovery. Do not configure the flag on the live environment. The normal/default instance still launches the configured bot and runs existing recovery.

## Whole catalogue track

The catalogue stays unchanged (15 current entries). Treat these as a staged smoke matrix, not as a claim that they are all account-free, installed, or playable in that environment.

| Source entry | What to prove in the actual staged build |
|---|---|
| 4 in a Row, Tennis, Table Tennis, Air Hockey | Existing AI lobby branches start a complete local round without sockets, purchase or settlement. |
| Chess, Checkers | Local AI defaults; verify opening, a game action, end/reset without invoking stake routes. |
| Ludo, Murlan, Domino, Texas Hold'em | Existing local lobby branches; verify free/local selection and no stake or settlement activity. |
| Pool, Snooker | Validate local practice versus AI separately; online tournament routes are not in the local beta. |
| Kart Racing, Tirana Streets | Actual game UI and local-mode entry; verify progression, resume and no shared wallet write. Racing and Streets share the city scene but use different game flows. |
| Snake and Ladder | Follow the catalog path to local board; verify roll, turn handoff and restart without multiplayer/wallet. |

Online, social, purchase, stakes and token-related features stay on the separate full-platform track, not removed from the catalogue or globally declared ready. Readable sign-in/account flow, messaging and device/performance QA remain separate launch responsibilities.
