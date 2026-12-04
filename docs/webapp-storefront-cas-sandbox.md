# Shared Storefront CAS candidate (synthetic only)

The Store and account routes currently have two implementations behind three client paths and share the WebApp balance. This draft adds an unmounted common operation, not a replacement route. It only evaluates synthetic positive integer catalogue prices, and will not use a non-test process or any database except a connected loopback database explicitly named `test_storefront_cas_*`. It has no application-level feature switch or public endpoint. No prices, accounts, balances, legacy inventory, or retail activation changed.

## Invariants

- The caller supplies a server-resolved account ID and server-owned catalogue. Item keys are deduplicated, canonicalized and compared to the displayed total; the supplied price cannot select the amount charged. Reconciled/derived excess balance is never treated as spendable.
- Authorized virtual delivery is calculated into detached inventories. One database operation conditionally matches the account, observed and sufficient persisted balance, original affected inventory snapshots and absence of the account-scoped receipt, then debits, appends the receipt and sets the resulting inventories. The receipt stores structured item objects as declared by the current account model. No separate acknowledgement or inventory mutation can succeed first.
- If a competing mutation changes the compared snapshot, reread and retry up to four attempts. A live request would need to keep the exact ID, canonical item list and confirmed price for an uncertain reply; the same confirmed request replays the durable purchase even after catalogue prices change. Cross-account sessions cannot reuse a receipt.
- The new code is deliberately not called by the legacy Store. Other wallet writers can still overwrite state later. Do not route production requests here, make a migration assumption about fractional balances/catalogue pricing, change wallet flags or enable the in-game checkout based on this draft.

## Reproduction

- `node --test test/sandboxStorefrontCas.test.mjs`: seven model-fixture assertions, including gate, one mutation, competing purchases, exact replay, a concurrent inventory-only change, insufficient/reconciled funds and contention bound.
- `RUN_STOREFRONT_CAS_MONGO=1 STOREFRONT_CAS_MONGOD=/absolute/path/to/mongod node --test test/sandboxStorefrontCas.integration.mjs` with bot dependencies installed. Starts one disposable local instance itself on an ephemeral loopback port with a new temporary data directory, verifies its reported PID, and shuts down/removes it. Do not reuse an existing server. The tested raw adapter passes the candidate query and update to the Native driver unchanged; tests do not prove Mongoose casting or route/auth wiring.
- Actual run: Node 24.22.3; Native driver 6.21.0; MongoDB 7.0.14. Three simultaneous identical requests produced one debit, one durable structured receipt and one grant. Each duplicate replayed rather than adding another item or charge; the existing earned item remained. No real TPG or application accounts.

## Required before a retail rollout

Wire both Store implementations to one authoritative contract only after deployed writer families are migrated, approved catalogue and pricing activation are defined, real model/replica-set acceptance completes, and the authenticated retail game actually consumes receipts and paid ammo durably. See [wallet boundary census](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/26328) and the separate Tirana-specific sandbox chain. This increment alone does not open in-game purchases.
