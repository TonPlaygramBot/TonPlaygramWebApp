# Tirana Streets wallet-only economy direction

Wallet means existing **in-app TonPlayGram TPG**, not TON, blockchain balances, a new game token or a conversion from a local save. This draft affects only the explicit isolated wallet build. Default app and installed clients do not change.

| Feature | Current authority | Activation gate |
|---|---|---|
| Virtual gear | Signed quote reads established server catalog and account; checkout debits existing TPG and creates one durable receipt. Local game applies confirmed ownership, not a token credit. | Complete compatible wallet writers; validate actual signed checkout in a disposable backend and two-account browser/gameplay. |
| Ammo | Live practice offers derive prices from local `ammunition.mjs` and subtract street cash in `cityLife.mjs`. Draft server synthetic reserve is not usable in gameplay and is not a launch product. | An owner-approved server SKU/price/capacity per intended weapon pack, durable account reserve and server-authoritative consumption/rollback on reconnect. No conversion of previous cash prices, grants or reserve. |
| Healing / armor refill | Local street-cash actions in `cityLife.mjs`, with UI previews in `StreetArsenal.tsx`. | Owner-approved server SKUs and receipt-delivery policy for one-use/refill items. Permanent armor carrier is existing gear, not a refill. |
| Career and city activity rewards | `campaignCore.mjs` starts local saves with 750 street cash and grants local cash for first mission completion; client `engine.mjs` also records completion credits. `cityLife.mjs` local effects modify pocket cash. | Independently verified server completion event, unique reward receipt, rate/eligibility rules, issuer/budget, and idempotent settlement. Local client progress is never uploaded as a TPG reward claim. |
| Property and city bank | Separate legacy practice systems in `PropertyBankPanel.tsx` and simulation economy, not account wallet. | Separate catalog, ownership and policy audit before cash flows can join wallet-only gameplay. |

The signed sandbox quote advertises the gates. The wallet test panel and runtime both refuse local cash purchase dispatch; users cannot accidentally buy ammo with a second currency and mistake that purchase for TPG. Offline legacy saves and gameplay mode remain unchanged, usable and not converted. The exact sandbox issued test reserve remains an internal fixture, with no UI or runtime grant to weapons. No live flag, credentials, actual payouts or user balance writes.
