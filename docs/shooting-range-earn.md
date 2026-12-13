# Shooting Range on Earn

The Earn card opens `/games/shootingrange?challenge=earn`. The old `challenge=dailyStreak` link opens the same round. Ordinary practice and online matches have no Earn payout. The human lane loads the project's Turi avatar even when the lane order changes.

Each account gets five free attempts. Opening Earn leaves the window unopened. The first accepted attempt opens a six-hour window on the server clock. Leaving and returning restores the remaining attempts. Unfinished rounds expire at the same deadline. Completing the fifth attempt credits **70 TPG** once, using the previous challenge's minimum payout. No stake, score threshold or extra claim step is required.

## Authority and recovery

The API authenticates signed Telegram or Google credentials and uses the linked player record. Status returns the current round ID, server time, expiry, limit, reward and accepted count. A save submits only the current round ID and next attempt number. A failed save blocks further attempts until retry or reload. When another tab advances the account, reopening Earn refreshes its state.

The server validates account, expiry and sequence. It does not reproduce the local 3D match or verify physical inputs. This is a fixed participation reward. The client supplies neither a score multiplier nor a credit amount. In MongoDB a conditional single-document update advances the counter and credits the balance and task ledger together. Retries of the last successful request return its state without advancing again. Never use a local countdown as authorization.

## Checks

```sh
node --experimental-test-module-mocks --test --test-concurrency=1 bot/tests/rangeChallenge.test.js bot/tests/socialAuth.test.js bot/tests/accountIdentitySecurity.test.js
npm run test:navigation --prefix webapp -- rangeChallenge --maxWorkers=1 --minWorkers=1
```

Set `RANGE_TEST_MONGOD` to a local mongod executable to include the database concurrency test. The test uses a temporary local database. Browser checks should cover an interrupted round, the reward dialog and returning to the countdown in Earn.

## Resuming on a phone

Earn refreshes when a hidden tab becomes visible or the device reconnects. The card distinguishes time remaining to finish a partial round from the cooldown after credit. On the final confirmation or expiry, the page unmounts the 3D game to release the scene while the account screen is open. A pending confirmation can complete across the deadline. The confirmation screen offers another status check after the countdown. Only the server can authorize a new round. The five-attempt limit and 70 TPG reward are unchanged.
