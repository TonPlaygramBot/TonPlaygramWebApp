# Tirana Streets account checkout: synthetic sandbox only

This draft introduces the first-party code path for two existing permanent virtual equipment unlocks and one existing portable in-game item with canonical catalog prices. It does not expose or enable any live payment or client-side grants, alter prices, withdraw TPG, or use blockchain. One synthetic-only ammunition SKU demonstrates durable reserve credit and consumption. Its test price is not a real product price. The published Arsenal's read-only balance and street-cash ammo behavior are unchanged.

## Contract

- The sandbox routes live under the existing account Store API, at GET /api/store/tirana-streets and POST /api/store/tirana-streets/purchase. The nested /ammo endpoint supports GET reserve and POST either a synthetic pack purchase or consumption of a single unit; both mutations bind a UUID to action and SKU. They are disabled in production and require an explicit flag, Node test environment, and an explicitly named loopback Mongo test database. Do not set this test flag in a server connected to any account database.
- The server verifies signed Telegram/Google claims exactly as in the signed self-balance read. Any browser account hint can only veto a mismatch. The POST accepts exactly a catalog SKU and UUID-v4 request ID; the client cannot send price, account, balance, recipients, or ownership.
- A guarded Mongo single-document update writes the monetary debit, Store-style ledger entry, and durable gear entitlement together. Transaction IDs are derived from the request ID scoped to the signed account. Retry with the same request ID after an ambiguous response: identical purchase replays the receipt; another SKU with that request ID conflicts. No automatic refund or duplicate delivery.
- No automatic reconciliation, legacy ownership migration, or reuse of a local save as account ownership. If Store display balance and persisted spendable balance disagree, do not bill. The original common account ledger is used, not a new balance.
- Sandbox proof uses synthetic in-memory concurrency/failure tests and inspection of the Mongo adapter's operation. Real Mongo integration, real device delivery and deployment are not verified.

## Mandatory before production activation

1. Harden or migrate all legacy writers to a single authoritative ledger contract. Some existing Store/Wallet writers use read/modify/save and can race new conditional updates. No rollout is safe solely from proving this one endpoint atomic. Verify the concurrent cart, refund, balance-read, and wallet writer paths against a synthetic replica-set environment without real accounts.
2. Validate versioned paid SKU eligibility against free loadouts and historical inventory; import valid historical owned items explicitly without charging.
3. Add an authenticated purchase UI that persists a pending request ID across reconnect/reload, never generates a new retry ID for an ambiguous response, and grants only a confirmed signed receipt. Restore real authoritative entitlements on a second device before enabling the checkout.
4. Bind the demonstrated durable ammo reserve to authoritative gameplay consumption and cross-device reconnection. Applying a receipt to the client-only solo state still risks lost or duplicate delivery: route tests prove a wallet credit and signed reserve consumption, not that live game firing uses that reserve. Local street-cash ammo is unchanged. Replace bounded synthetic receipts with a production retention and audit plan before rollout.
