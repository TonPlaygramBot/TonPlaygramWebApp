# WebApp TPG wallet: Store release boundary

**Audited baseline:** `dd1bf620e191655a861c29de5cf03c35fdefe130` (production build `dd1bf62` when reviewed). This is a WebApp balance audit, not a TON mainnet plan. Scope is the Store request chain and the directly reviewed balance/ledger writers below, not a claim that all writers in the repository are enumerated. No runtime or production configuration change in this draft.

## Why not patch just one Store debit?

The account Store handler and two compatibility aliases all serve the same purchasing UI. They mutate balance, ledger and game inventories together from application objects loaded before the write. Changing the subtraction to a conditional database decrement in just one path would not cover the aliases, subsequent legacy balance overwrites, or concurrent entitlement mutation. It would also leave pricing, retry identity and normalization unresolved. Some balance-facing reads can persist a reconciled value. Existing other games and rewards also need to keep working; silently turning off an alias or a reward is not an acceptable migration.

## Writer ownership and migration gates

| Boundary owner | Exact baseline evidence | Required acceptance before paid Tirana |
|---|---|---|
| Store API and WebApp | `webapp/src/utils/api.js:881–899`, `bot/routes/account.js:490–585`, `bot/routes/store.js:114–201`. There are three Store routes, but only two distinct implementations. Both grant items, append a Store ledger record and persist a loaded wallet object. | One server-owned catalogue and one authenticated, idempotent purchase operation across all compatibility routes. Debit, append-only receipt and ownership commit together; duplicate/retried requests must not debit twice. Keep established consumers working and verify unchanged grants. |
| Account transfers and gifting | `bot/routes/account.js:246–374,394–486,589–714,806–840`. Separate sender/recipient/dev saves or account credit; gift conversions also touch ledger and balance. | Single transaction or an auditable equivalent for multi-account settlement, with invariant total credit/debit/fees and replay identity. Verify legacy gifts, valid delivery failures and reversals. |
| Wallet send, deposit and reset | `bot/routes/wallet.js:203–365,370–425,486–504`. Mixed atomic increments, document saves, compensation and reset. | Preserve acknowledgements and settlement history; concurrent deposit, send, refund/retry and purchase must leave an auditable result. Reconcile legacy reset semantics separately. |
| Account and profile reconciliation | `bot/routes/account.js:187–230`, `bot/routes/wallet.js:49–96`, `bot/routes/profile.js:106–160,211–264`, `bot/utils/userUtils.js:17–38`. Read routes reconcile legacy balances; the profile also has separate balance and ledger mutations. | Inventory and reconcile legacy balances without dropping funds. Separate display/reconciliation from spend authorization; avoid writing a balance from a stale read. Balance replacement and ledger append must not bypass the shared mutation contract. |
| Reward writers | `bot/routes/checkin.js:11–47`, `airdrop.js:43–134`, `referral.js:39–86`, `ads.js:38–102`, `bot/utils/miningUtils.js:13–75`. Direct rewards and mining add credits; daily ad rewards can append a pending ledger item. | Credit only an independently identified claim once, atomically with the ledger. Concurrent claim and purchase must both be reflected. Preserve pending versus spendable accounting. |
| Derived-balance contributors | `bot/routes/tasks.js:110–425`, `watch.js:21–45`, `influencer.js:99–133`, and `bot/utils/userUtils.js:17–38`. These inspected routes modify pending rewards or ledger, not necessarily `balance` directly. The legacy derived display sums the ledger. | Explicitly classify spendable and pending entries during migration; validate historical discrepancies and claims with fixture accounts. Do not use the display fallback to authorize a debit. |
| Other active writers and inventory display | Not completed by this census: inspect socket game settlement, administration jobs and other direct or indirect database writers. Tirana's retail Arsenal remains view-only on this baseline. | Complete the writer census. Confirm actual two-session in-game delivery/equip and durable paid ammo usage with fixture accounts before enabling production. |

## Review procedure

1. Use a disposable replica set and generated fixture accounts. Test supported concurrent operations, disconnect/retry and a restart across the authentic server entry points; assert end-of-run balance, ledger, stock and ownership are mutually consistent. Never point these tests at production.
2. Route shared mutation families to the same authoritative contract. For a debit, the persisted spendable-funds predicate and the update must be in the same database operation/transaction. Verify retention and replay around receipts and reversals.
3. Run each client path, including the legacy compatibility fallbacks, in a fixture environment. A single endpoint's passing atomic-debit test does not clear the other paths.
4. Then separately confirm retail inventory projection before enabling any game switch. Sandbox drafts remain disabled in production.

Static evidence: `node --test test/tpgWalletWriterBoundary.audit.mjs`. It checks named source regions and their ordered evidence, not requests or concurrency. If code changes and a row fails, review the new write contract and update the corresponding row; do not restore an unsafe implementation to make the audit pass.
