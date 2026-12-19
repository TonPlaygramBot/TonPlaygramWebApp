# Arena Signature commerce: staged only

This provider-free cosmetic Store section does not touch GRAM, Stars, the
presale, checkout messages, transfers, or blockchain. The account already
signed in with Telegram or Google is the owner. Midnight is included
for everyone; paid sets are never awarded offline or from local storage.
The Store offers purchase review, server receipt, then an explicit Equip
action. Purchases persist to the same User document as the canonical TPG
ledger. Furnishings are cosmetic and should not change game rules.

## Release gate

Do not turn on production sales just because the audited sets or UI are ready.
The new path atomically debits the canonical TPG balance, appends its receipt
and grants ownership. However old wallet writers still use
load–calculate–save, notably `bot/routes/store.js` (generic checkout),
`bot/routes/account.js` and `bot/routes/wallet.js`. Those concurrent
writers are outside this change and must not be allowed to overwrite
a new debit. Migrate shared writers to compatible atomic/CAS semantics and
verify parallel old/new Store purchases, transfers, claims and wallet reload
using the actual deployment's DB topology in staging. Assert consistent
persisted and ledger-derived balances, exactly one entitlement and receipt for
each accepted purchase, and no silent drift/overwrites.

The catalog and checkout fail closed unless all of these are simultaneously
true: commerce flag equals `true`, wallet cutover equals `verified`, and a
complete, operator-approved server JSON map defines a positive safe integer
price in TPG for each of the nine premium SKUs. A missing/incorrect/partial
price, either missing assertion, or the free SKU in the price map disables
sales. No amounts are included in production configuration:
`ARENA_SIGNATURE_COMMERCE_ENABLED`, `ARENA_SIGNATURE_WALLET_ATOMIC_CUTOVER`,
`ARENA_SIGNATURE_TPG_PRICES`. Do not set these production variables until
the staged concurrency checks above pass, intended prices are approved,
and the same designed assets appear both in Store and supported games.
No deployment or production wallet operation was performed.

## Game integration

Games use `getArenaSignatureSelection(accountId)`, an account-bound route without wallet or ledger fields. Store uses `getArenaSignatureInventory(accountId)`. Use a paid selection only
after successful fresh authentication. Its response is checked against the
active account ID before returning. Guests, loading errors, offline and
account changes fall back to `arena-signature-midnight`. The
`arenaSignatureSelectionChange` event is a refresh hint only, never a
license/authorization: re-fetch on receipt and when an account changes.
A confirmed equip selects one global cosmetic for supported games, without
billing again. If no Signature set has been explicitly equipped, existing
supported procedural finishes remain active. An owner may return to those
styles on this device through the Store's appearance preference. That
preference never grants a paid cosmetic, and equip clears it only on success.

The combined rollout retires only the known Poly Haven table/chair model
SKUs for the four migrated games, based on the existing model catalog's
source and asset ID. It does not erase ownership, withdraw still-rendered
colors/materials, reprice unrelated products, or alter offers in other games.
Pair the stale-basket sell-stop with all four scene replacements.

Synthetic checks: `node --test bot/tests/arenaSignatureStore.test.js`
(disposable Mongo), `npm run test:navigation --prefix webapp -- ArenaSignatureStore`
(Store panel controls with an isolated API adapter).
