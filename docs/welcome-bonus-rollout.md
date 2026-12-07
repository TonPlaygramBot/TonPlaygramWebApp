# Welcome Bonus rollout gate

This draft mounts an explicitly disabled signed claim route. It does not edit the existing public Earn preview, grant TPG to a real account, create account records or call any payment or blockchain provider.

**Capability:** when enabled and given vetted inputs, a user can receive a base reward once and an additional reward once after an eligible, attributed friend has actually joined. It uses standard WebApp TPG wallet transaction entries; all writes to the campaign cap, account balance, Wallet history and signed-claim receipt are atomic. Keep the old admin airdrop and legacy referral claim out of the launch flow.

**Before enabling:** approve explicit amounts, total budget, earning and claim windows, and whether existing accounts qualify. Check timezone and year; published preview copy is not authoritative funding approval. Reconcile legacy rewards and wallets, confirm every shared wallet writer follows consistent atomic updates, and stage an audited eligibility projection using authenticated registration and invite evidence. Do not populate the projection from `User.createdAt` or legacy `referredBy` alone. A production UI status/button must read approved terms and send an empty, authenticated claim body; it must not promise rewards or assume availability before the server enables the campaign. Review rate limiting and campaign monitoring before opening. Rollback: disable the feature flag; never delete durable receipts.

The service expects:
- A server-owned campaign row in `welcome_bonus_campaigns` with an approved, fixed ID, `state:'open'`, `termsApproved:true`, valid UTC dates `startsAt`, `endsAt`, and `claimEndsAt`, positive safe integer `joinAmount`, `inviteAmount` and `cap`, safe integer `credited`, and explicit `includeExisting`.
- `welcome_bonus_eligibility` rows keyed by SHA-256 of the JSON array `[campaignId, accountId]`. Each has canonical `accountId`, campaignId, a signed verified join time, explicit `ledgerResolved`, `joinPreviouslyCredited`, and `invitePreviouslyCredited` booleans. An extra reward additionally requires `qualifyingFriendAccountId`, a distinct active account with verified attribution back to the claimant, and a signed qualifying join inside the earning window. This draft deliberately supplies no live writer for these records.
- A transaction-capable MongoDB replica set, no mutation of active campaign configuration, and a retained `welcome_bonus_receipts` collection.

The isolated test uses the existing signed Telegram verifier, Express, Mongoose's pinned driver and a disposable loopback MongoDB 7.0.14 replica set. Synthetic credits are not launch terms. Existing `/api/account/balance`/legacy referral and other wallet writers remain outside this proof.
