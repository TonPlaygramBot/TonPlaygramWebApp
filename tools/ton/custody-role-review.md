# TPG custody review: rewards and Dev
This is an offline review tool. It signs nothing, configures no production service,
and does not check if a wallet exists or is controlled by the project. The blank
example is intentionally invalid. Do not put signing keys, mnemonic phrases,
or service credentials here.

- Reserve a separate **Rewards/Airdrop** TON owner wallet. It covers Tasks/Earn
  and a future campaign. Both draw from one wallet but have separate allocations,
  per-operation and per-window limits. The sum must fit the configured maximum
  funding. The tool validates a proposal; it does not enforce spend on-chain.
- Reserve a separate **Dev** recipient wallet for the approved development/team
  allocation. It cannot reuse the Treasury, Rewards, either presale account,
  player-payout role, or a known retired address. Do not give it mint authority
  by virtue of this configuration. Set custody and release/vesting terms separately.
- Keep treasury, presale collection and presale delivery on their already separate
  roles. Use one verified TPG master; never substitute old TPC. Verify ownership of
  each newly designated public address and derive and verify its TPG Jetton wallet
  against that master before funding. Keep any TON fee reserve separately accounted.
- Before switching on transfers, require server-verified task eligibility and
  recipient ownership, exclusive reservations in the correct program budget,
  durable award/receipt deduplication, and reconciliation when final delivery is
  ambiguous. Never treat a submitted message as a completed reward or send the
  same reward again on a timeout. Existing off-chain balances aren't changed.

Run in the existing tools/ton environment:
  node --test custody-role-config.test.mjs
  node review-custody-roles.mjs /path/to/private-public-address-only-config.json

No activation is possible from the resulting review view.
