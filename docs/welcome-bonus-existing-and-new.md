# Welcome Bonus: new and existing TonPlayGram accounts

This pull request contributes a server-only settlement module, a read-only cohort preview, and isolated test fixtures. It is not connected to signup, an HTTP endpoint, a production job, or any blockchain.

- Base: 5,000 in-app TPG once per completed eligible account, including pre-launch accounts that have not received the same campaign award.
- Extra: 5,000 in-app TPG once per inviter, after one distinct friend actually completes verified signup during the campaign. A link tap, a Telegram bot start, or a raw legacy referral count is not sufficient.
- New-account qualification ends at midnight at the start of December 22 in Tirana, per the previous campaign condition. A valid completion may settle later; settlement date does not extend eligibility.
- No Earn Tour, no repeated friend bonus, no mainnet payout.

## Rollout gates

1. Add an immutable first-completion record when account provisioning succeeds on the signed Telegram/Google account creation path. Persist its referral attribution in the same write/transaction. For Telegram, use a signed start parameter captured before completion; for browser, bind a short-lived first-party invite intent before sign-in and consume it once on first completed signup. Do not derive proof from a generated account ID, old Telegram bot starts, raw client invite codes, or existing referredBy. Persist/replay completion separately from wallet credits so failure or a lost response does not lose eligibility.
2. Dry-run the existing cohort with a fixed start and upper cursor, paging on Mongo _id. Snapshot/reconcile historical campaign receipt types, existing users with incomplete account data, test/service accounts, and legitimate legacy users without a current profile. The preview returns only aggregate counts, a financial requirement in in-app TPG, and its internal cursor. It is not proof that any production account has been credited.
3. Verify the canonical wallet path against concurrent Store, wallet and reward operations before enabling. Current legacy read/modify/save routes can overwrite atomic credits after they have committed. Do not mount this module, schedule production backfill, flip the old campaign flag, or use the legacy bulk grant route until wallet writer gates and both signup entry points pass.
4. Set and verify available budget from the full eligible cohort plus reserved new/referral exposure. Backfill in bounded batches with stable cursors and reconcile receipt totals and balances. Resume the same campaign on interruption, never generate a new receipt key. Handle campaign closures and manual corrections separately.

The integration fixture starts a local replica set on loopback, uses fictional users only, and asserts parallel idempotency, old credits, referral eligibility, preflight and budget. Run with a trusted local mongod via WELCOME_TEST_MONGOD; no production URI is accepted by the test.
